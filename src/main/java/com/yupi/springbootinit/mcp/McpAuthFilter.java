package com.yupi.springbootinit.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.service.UserMcpKeyService;
import com.yupi.springbootinit.utils.NetUtils;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.ServletOutputStream;
import jakarta.servlet.WriteListener;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.util.StreamUtils;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * MCP 端点鉴权、协议握手状态守卫与舱壁流控过滤器。
 * 拦截 /sse、/mcp/message 及 /mcp/free/* 路径：
 * 1. 提取并校验 Authorization / X-MCP-Key 凭证，通过 Reactor Hook 跨线程透传 User 上下文；
 * 2. 区分 MCP 协议控制帧（SSE 建连、initialize、notifications/*、tools/list、ping）与实际 tools/call，
 *    仅对真实业务请求计入多级流控配额，彻底消除并发沙箱评测握手误触发 429；
 * 3. 防御 mcp-0.10.0 SDK 在未收到 notifications/initialized 时调用 exchangeSink.asMono().block()
 *    永久挂死 Tomcat 工作线程的缺陷（未握手拦截 + 漏发 initialized 自动补齐 + Semaphore 舱壁隔离）；
 * 4. 为 SSE AsyncContext 设置有限生命周期上限，消除 Duration.ZERO 导致的僵尸会话与 CLOSE-WAIT 泄漏；
 * 5. 防御 mcp-0.10.0 SDK 在收到 id=null 的 JSONRPCResponse 时触发 NullPointerException 的已知缺陷。
 */
@Slf4j
public class McpAuthFilter extends OncePerRequestFilter {

    private static final int MAX_INSPECTABLE_BODY_BYTES = 131_072;
    private static final int DEFAULT_MAX_CONCURRENT_MESSAGES = 32;
    private static final long BULKHEAD_ACQUIRE_TIMEOUT_MS = 3_000L;
    private static final long SSE_MAX_LIFETIME_MS = TimeUnit.MINUTES.toMillis(30);
    private static final long SESSION_STATE_TTL_MS = TimeUnit.MINUTES.toMillis(45);
    private static final long CLEANUP_INTERVAL_MS = TimeUnit.MINUTES.toMillis(5);
    private static final int MAX_TRACKED_SESSIONS = 4_096;
    private static final byte[] SYNTHETIC_INITIALIZED_BODY =
            "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}".getBytes(StandardCharsets.UTF_8);

    private static final Set<String> PROTOCOL_CONTROL_METHODS = Set.of(
            "initialize",
            "notifications/initialized",
            "notifications/cancelled",
            "notifications/roots/list_changed",
            "ping",
            "tools/list",
            "prompts/list",
            "resources/list",
            "resources/templates/list"
    );

    private final UserMcpKeyService userMcpKeyService;
    private final McpRateLimiter mcpRateLimiter;
    private final boolean allowAnonymousPreview;
    private final Semaphore messageConcurrencyLimiter;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ConcurrentHashMap<String, SessionStateEntry> sessionStates = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupAt = new AtomicLong(System.currentTimeMillis());

    public McpAuthFilter(UserMcpKeyService userMcpKeyService, McpRateLimiter mcpRateLimiter) {
        this(userMcpKeyService, mcpRateLimiter, true, DEFAULT_MAX_CONCURRENT_MESSAGES);
    }

    public McpAuthFilter(UserMcpKeyService userMcpKeyService, McpRateLimiter mcpRateLimiter, boolean allowAnonymousPreview) {
        this(userMcpKeyService, mcpRateLimiter, allowAnonymousPreview, DEFAULT_MAX_CONCURRENT_MESSAGES);
    }

    public McpAuthFilter(UserMcpKeyService userMcpKeyService,
                         McpRateLimiter mcpRateLimiter,
                         boolean allowAnonymousPreview,
                         int maxConcurrentMessages) {
        McpUserContext.installReactorHook();
        this.userMcpKeyService = userMcpKeyService;
        this.mcpRateLimiter = mcpRateLimiter;
        this.allowAnonymousPreview = allowAnonymousPreview;
        this.messageConcurrencyLimiter = new Semaphore(Math.max(1, maxConcurrentMessages));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();

        // 仅拦截 MCP 端点
        if (!isMcpEndpoint(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = NetUtils.getIpAddress(request);
        String rawCredential = extractRawCredential(request);
        boolean isFreeDedicatedEndpoint = isFreeMcpEndpoint(path);
        boolean isMessagePost = isJsonRpcMessagePost(request, path);

        // 预先包装同步 JSON-RPC 消息请求，用于识别协议握手方法、会话状态守卫与拦截 SDK id=null NPE
        HttpServletRequest effectiveRequest = request;
        JsonRpcFrameInfo frameInfo = JsonRpcFrameInfo.NONE;
        if (isMessagePost) {
            CachedBodyHttpServletRequest cachedRequest = new CachedBodyHttpServletRequest(request);
            effectiveRequest = cachedRequest;
            frameInfo = inspectJsonRpcFrame(cachedRequest.getCachedBody());
        }

        boolean shouldCountRateLimit = shouldApplyRateLimit(request, path, frameInfo);

        // 1. 未携带凭证（或访问免登录灵感库专属端点且未传 Key）
        if (StringUtils.isBlank(rawCredential)) {
            if (!allowAnonymousPreview && !isFreeDedicatedEndpoint) {
                sendError(response, HttpServletResponse.SC_UNAUTHORIZED,
                        "Missing MCP API Key. Provide via 'Authorization: Bearer omk_xxx' or 'X-MCP-Key' header.");
                return;
            }
            if (frameInfo.dropSilentlyForNullIdResponse()) {
                sendAcceptedEmpty(response);
                return;
            }
            if (mcpRateLimiter != null && shouldCountRateLimit) {
                McpRateLimiter.RateLimitResult anonLimit = mcpRateLimiter.checkAnonymousIpLimit(clientIp);
                if (!anonLimit.allowed()) {
                    sendRateLimitError(response, anonLimit);
                    return;
                }
            }
            McpUserContext.clear();
            try {
                dispatchMcpChainWithGuards(effectiveRequest, response, filterChain, path, isMessagePost, frameInfo);
            } finally {
                McpUserContext.clear();
            }
            return;
        }

        // 2. 携带了凭证：严格校验格式与会员有效性
        if (!rawCredential.startsWith("omk_")) {
            sendError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid MCP API Key format. Expected key starting with 'omk_'. Generate one at https://ownai.icu/mcp/auth?client=WorkBuddy");
            return;
        }

        User user = userMcpKeyService.validateKey(rawCredential, clientIp);
        if (user == null) {
            sendError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid or expired MCP API Key, or membership has expired.");
            return;
        }

        if (frameInfo.dropSilentlyForNullIdResponse()) {
            sendAcceptedEmpty(response);
            return;
        }

        // 3. 多级流控校验（仅统计真实业务调用，握手与 tools/list 豁免）
        if (mcpRateLimiter != null && shouldCountRateLimit) {
            McpRateLimiter.RateLimitResult rateLimitResult = mcpRateLimiter.checkLimit(user.getId());
            if (!rateLimitResult.allowed()) {
                sendRateLimitError(response, rateLimitResult);
                return;
            }
        }

        McpUserContext.set(user);
        try {
            dispatchMcpChainWithGuards(effectiveRequest, response, filterChain, path, isMessagePost, frameInfo);
        } finally {
            McpUserContext.clear();
        }
    }

    /**
     * 统一执行舱壁隔离、MCP 会话握手状态机守卫与 SSE 异步连接生命周期收敛。
     */
    private void dispatchMcpChainWithGuards(HttpServletRequest request,
                                            HttpServletResponse response,
                                            FilterChain filterChain,
                                            String path,
                                            boolean isMessagePost,
                                            JsonRpcFrameInfo frameInfo) throws IOException, ServletException {
        applyNoBufferHeaders(response);

        if (!isMessagePost) {
            invokeChainSafely(request, response, filterChain);
            // 为 SSE AsyncContext 设置有限超时，防止 SDK 默认 Duration.ZERO 导致僵尸会话与 CLOSE-WAIT 堆积
            if ("GET".equalsIgnoreCase(request.getMethod()) && path != null && path.endsWith("/sse") && request.isAsyncStarted()) {
                try {
                    request.getAsyncContext().setTimeout(SSE_MAX_LIFETIME_MS);
                } catch (Exception ignored) {
                    // AsyncContext 可能在极短时间内已完成
                }
            }
            return;
        }

        evictExpiredSessionStatesIfNeeded();

        String sessionId = StringUtils.trimToNull(request.getParameter("sessionId"));
        String method = frameInfo.method();

        // 在抢占信号量前快速拦截从未执行过 initialize 的未知/探测 sessionId，避免无意义消耗并发槽位或挂死在 Mono.block()
        if (sessionId != null && method != null
                && !"initialize".equals(method)
                && !"notifications/initialized".equals(method)) {
            SessionStateEntry existing = sessionStates.get(sessionId);
            if (existing == null) {
                log.debug("Rejected uninitialized MCP request on sessionId={}, method={}", sessionId, method);
                sendJsonRpcError(response, HttpServletResponse.SC_BAD_REQUEST, frameInfo.idNode(), -32002,
                        "MCP session is not initialized. Send 'initialize' and 'notifications/initialized' first.");
                return;
            }
        }

        boolean acquired = false;
        try {
            acquired = messageConcurrencyLimiter.tryAcquire(BULKHEAD_ACQUIRE_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (!acquired) {
            log.warn("MCP concurrency bulkhead full, rejecting request on path={}", path);
            sendJsonRpcError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE, frameInfo.idNode(), -32000,
                    "MCP server busy, please retry shortly.");
            return;
        }

        try {
            if (sessionId != null && method != null) {
                long now = System.currentTimeMillis();
                if ("initialize".equals(method)) {
                    sessionStates.put(sessionId, new SessionStateEntry(HandshakePhase.INITIALIZING, now));
                    invokeChainSafely(request, response, filterChain);
                    if (response.getStatus() >= HttpServletResponse.SC_BAD_REQUEST) {
                        sessionStates.remove(sessionId);
                    }
                    return;
                }

                if ("notifications/initialized".equals(method)) {
                    SessionStateEntry current = sessionStates.get(sessionId);
                    if (current != null && current.phase == HandshakePhase.INITIALIZED) {
                        // 此前已自动补齐过 initialized，幂等返回 200
                        response.setStatus(HttpServletResponse.SC_OK);
                        return;
                    }
                    invokeChainSafely(request, response, filterChain);
                    if (response.getStatus() < HttpServletResponse.SC_BAD_REQUEST) {
                        sessionStates.put(sessionId, new SessionStateEntry(HandshakePhase.INITIALIZED, System.currentTimeMillis()));
                    } else if (response.getStatus() == HttpServletResponse.SC_NOT_FOUND) {
                        sessionStates.remove(sessionId);
                    }
                    return;
                }

                // 其他业务/控制请求（如 tools/list、tools/call、ping）：必须确保底层 exchangeSink 已就绪
                if (!ensureSessionInitializedOrAutoComplete(request, response, filterChain, sessionId, frameInfo)) {
                    return;
                }
            }

            invokeChainSafely(request, response, filterChain);
            if (sessionId != null && response.getStatus() == HttpServletResponse.SC_NOT_FOUND) {
                sessionStates.remove(sessionId);
            }
        } finally {
            messageConcurrencyLimiter.release();
        }
    }

    /**
     * 确保已发送过 initialize 的会话完成 notifications/initialized 握手：
     * - 兼容并发乱序（tools/list 比 notifications/initialized 早到几十毫秒）；
     * - 兼容部分不规范 MCP 客户端发完 initialize 直接发 tools/list 漏发 notifications/initialized 的行为，自动注入补齐。
     */
    private boolean ensureSessionInitializedOrAutoComplete(HttpServletRequest request,
                                                           HttpServletResponse response,
                                                           FilterChain filterChain,
                                                           String sessionId,
                                                           JsonRpcFrameInfo frameInfo) throws IOException, ServletException {
        SessionStateEntry entry = sessionStates.get(sessionId);
        if (entry == null) {
            sendJsonRpcError(response, HttpServletResponse.SC_BAD_REQUEST, frameInfo.idNode(), -32002,
                    "MCP session is not initialized. Send 'initialize' and 'notifications/initialized' first.");
            return false;
        }
        if (entry.phase == HandshakePhase.INITIALIZED) {
            entry.touch();
            return true;
        }

        // 等待最多 150ms 观察并发的 notifications/initialized 是否随后到达
        for (int i = 0; i < 6; i++) {
            if (entry.phase == HandshakePhase.INITIALIZED) {
                entry.touch();
                return true;
            }
            try {
                Thread.sleep(25L);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                sendJsonRpcError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE, frameInfo.idNode(), -32000,
                        "MCP request interrupted.");
                return false;
            }
        }

        if (entry.phase == HandshakePhase.INITIALIZED) {
            entry.touch();
            return true;
        }

        // 客户端漏发 notifications/initialized：由单个线程幂等合成注入一次，解锁 SDK 内部 exchangeSink
        if (entry.autoCompleting.compareAndSet(false, true)) {
            CachedBodyHttpServletRequest synthInitReq = new CachedBodyHttpServletRequest(request, SYNTHETIC_INITIALIZED_BODY);
            SilentHttpServletResponse synthInitResp = new SilentHttpServletResponse(response);
            invokeChainSafely(synthInitReq, synthInitResp, filterChain);
            int synthStatus = synthInitResp.getCapturedStatus();
            if (synthStatus < HttpServletResponse.SC_BAD_REQUEST) {
                entry.phase = HandshakePhase.INITIALIZED;
                entry.touch();
                log.info("Auto-completed missing notifications/initialized for MCP sessionId={}", sessionId);
                return true;
            }
            sessionStates.remove(sessionId);
            sendJsonRpcError(response, synthStatus, frameInfo.idNode(), -32002,
                    "MCP session expired or invalid during handshake.");
            return false;
        }

        // 另一并发线程正在执行自动补齐，最多等待 300ms
        for (int i = 0; i < 12; i++) {
            if (entry.phase == HandshakePhase.INITIALIZED) {
                entry.touch();
                return true;
            }
            try {
                Thread.sleep(25L);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }

        if (entry.phase == HandshakePhase.INITIALIZED) {
            entry.touch();
            return true;
        }

        sendJsonRpcError(response, HttpServletResponse.SC_CONFLICT, frameInfo.idNode(), -32002,
                "MCP session initialization is still in progress, please retry.");
        return false;
    }

    private void evictExpiredSessionStatesIfNeeded() {
        long now = System.currentTimeMillis();
        long prev = lastCleanupAt.get();
        if (sessionStates.size() <= MAX_TRACKED_SESSIONS && now - prev < CLEANUP_INTERVAL_MS) {
            return;
        }
        if (!lastCleanupAt.compareAndSet(prev, now)) {
            return;
        }
        for (Map.Entry<String, SessionStateEntry> item : sessionStates.entrySet()) {
            if (now - item.getValue().lastAccessMillis > SESSION_STATE_TTL_MS) {
                sessionStates.remove(item.getKey(), item.getValue());
            }
        }
    }

    private void invokeChainSafely(HttpServletRequest request,
                                   HttpServletResponse response,
                                   FilterChain filterChain) throws IOException, ServletException {
        try {
            filterChain.doFilter(request, response);
        } catch (NullPointerException npe) {
            // 防御 mcp-spring-webmvc-0.10.0 handleMessage(line 329) new McpError(null) 二次空指针崩溃
            log.warn("Intercepted MCP transport NullPointerException on path={}: {}",
                    request.getRequestURI(), npe.getMessage());
            if (!response.isCommitted()) {
                sendError(response, HttpServletResponse.SC_BAD_REQUEST,
                        "Malformed or out-of-order MCP JSON-RPC message.");
            }
        }
    }

    private void applyNoBufferHeaders(HttpServletResponse response) {
        response.setHeader("X-Accel-Buffering", "no");
        response.setHeader("Cache-Control", "no-cache, no-transform");
    }

    private boolean isMcpEndpoint(String path) {
        if (path == null) {
            return false;
        }
        // 排除 Web 端的 Key 管理和 OAuth 授权 REST 接口（走 JWT / OAuth2 自身鉴权）
        if (path.contains("/mcp/oauth") || path.contains("/mcp/key")) {
            return false;
        }
        return "/sse".equals(path)
                || "/api/sse".equals(path)
                || path.endsWith("/sse")
                || path.contains("/mcp/message")
                || path.contains("/mcp/free/")
                || "/mcp".equals(path)
                || "/api/mcp".equals(path);
    }

    private boolean isFreeMcpEndpoint(String path) {
        return path != null && path.contains("/mcp/free/");
    }

    private boolean isJsonRpcMessagePost(HttpServletRequest request, String path) {
        if (path == null || !"POST".equalsIgnoreCase(request.getMethod())) {
            return false;
        }
        int contentLength = request.getContentLength();
        if (contentLength > MAX_INSPECTABLE_BODY_BYTES) {
            return false;
        }
        return path.contains("/message");
    }

    private boolean shouldApplyRateLimit(HttpServletRequest request, String path, JsonRpcFrameInfo frameInfo) {
        // SSE 长连接握手本身不消耗调用配额
        if ("GET".equalsIgnoreCase(request.getMethod()) && path != null && path.endsWith("/sse")) {
            return false;
        }
        // MCP 协议初始化与能力发现帧不消耗调用配额
        if (frameInfo.method() != null && PROTOCOL_CONTROL_METHODS.contains(frameInfo.method())) {
            return false;
        }
        return true;
    }

    private JsonRpcFrameInfo inspectJsonRpcFrame(byte[] bodyBytes) {
        if (bodyBytes == null || bodyBytes.length == 0) {
            return JsonRpcFrameInfo.NONE;
        }
        String text = new String(bodyBytes, StandardCharsets.UTF_8).trim();
        if (text.isEmpty()) {
            return JsonRpcFrameInfo.NONE;
        }
        if ("null".equals(text)) {
            return new JsonRpcFrameInfo(null, null, true);
        }
        try {
            JsonNode root = objectMapper.readTree(text);
            if (root == null || root.isNull()) {
                return new JsonRpcFrameInfo(null, null, true);
            }
            if (root.isObject()) {
                String method = root.hasNonNull("method") ? root.get("method").asText() : null;
                JsonNode idNode = root.get("id");
                boolean isResponseWithoutMethod = method == null && (root.has("result") || root.has("error"));
                boolean hasNullId = !root.hasNonNull("id");
                if (isResponseWithoutMethod && hasNullId) {
                    return new JsonRpcFrameInfo(null, idNode, true);
                }
                return new JsonRpcFrameInfo(method, idNode, false);
            }
        } catch (Exception ignored) {
            // 非标准 JSON 交由下游 MCP Transport 返回标准 400 Invalid message format
        }
        return JsonRpcFrameInfo.NONE;
    }

    private String extractRawCredential(HttpServletRequest request) {
        String mcpKey = request.getHeader("X-MCP-Key");
        if (StringUtils.isNotBlank(mcpKey)) {
            return mcpKey.trim();
        }
        String auth = request.getHeader("Authorization");
        if (StringUtils.isNotBlank(auth)) {
            String trimmed = auth.trim();
            if (trimmed.regionMatches(true, 0, "Bearer ", 0, 7)) {
                return trimmed.substring(7).trim();
            }
            return trimmed;
        }
        return null;
    }

    private void sendAcceptedEmpty(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_OK);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{}");
        response.getWriter().flush();
    }

    private void sendError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        ObjectNode node = objectMapper.createObjectNode();
        node.put("error", message);
        response.getWriter().write(objectMapper.writeValueAsString(node));
        response.getWriter().flush();
    }

    private void sendJsonRpcError(HttpServletResponse response,
                                  int httpStatus,
                                  JsonNode idNode,
                                  int jsonRpcCode,
                                  String message) throws IOException {
        response.setStatus(httpStatus);
        response.setContentType("application/json;charset=UTF-8");
        ObjectNode root = objectMapper.createObjectNode();
        root.put("jsonrpc", "2.0");
        if (idNode != null && !idNode.isNull()) {
            root.set("id", idNode);
        } else {
            root.putNull("id");
        }
        ObjectNode err = root.putObject("error");
        err.put("code", jsonRpcCode);
        err.put("message", message);
        response.getWriter().write(objectMapper.writeValueAsString(root));
        response.getWriter().flush();
    }

    private void sendRateLimitError(HttpServletResponse response, McpRateLimiter.RateLimitResult result) throws IOException {
        response.setStatus(429);
        response.setHeader("Retry-After", String.valueOf(result.retryAfterSeconds()));
        response.setContentType("application/json;charset=UTF-8");
        ObjectNode node = objectMapper.createObjectNode();
        node.put("code", 42900);
        node.put("message", result.message());
        node.put("error", result.message());
        response.getWriter().write(objectMapper.writeValueAsString(node));
        response.getWriter().flush();
    }

    private enum HandshakePhase {
        INITIALIZING,
        INITIALIZED
    }

    private static final class SessionStateEntry {
        volatile HandshakePhase phase;
        volatile long lastAccessMillis;
        final AtomicBoolean autoCompleting = new AtomicBoolean(false);

        SessionStateEntry(HandshakePhase phase, long now) {
            this.phase = phase;
            this.lastAccessMillis = now;
        }

        void touch() {
            this.lastAccessMillis = System.currentTimeMillis();
        }
    }

    private record JsonRpcFrameInfo(String method, JsonNode idNode, boolean dropSilentlyForNullIdResponse) {
        static final JsonRpcFrameInfo NONE = new JsonRpcFrameInfo(null, null, false);
    }

    private static final class CachedBodyHttpServletRequest extends HttpServletRequestWrapper {
        private final byte[] cachedBody;

        CachedBodyHttpServletRequest(HttpServletRequest request) throws IOException {
            super(request);
            byte[] bytes = StreamUtils.copyToByteArray(request.getInputStream());
            this.cachedBody = bytes != null ? bytes : new byte[0];
        }

        CachedBodyHttpServletRequest(HttpServletRequest request, byte[] overrideBody) {
            super(request);
            this.cachedBody = overrideBody != null ? overrideBody : new byte[0];
        }

        byte[] getCachedBody() {
            return this.cachedBody;
        }

        @Override
        public int getContentLength() {
            return this.cachedBody.length;
        }

        @Override
        public long getContentLengthLong() {
            return this.cachedBody.length;
        }

        @Override
        public String getHeader(String name) {
            if ("Content-Length".equalsIgnoreCase(name)) {
                return String.valueOf(this.cachedBody.length);
            }
            return super.getHeader(name);
        }

        @Override
        public java.util.Enumeration<String> getHeaders(String name) {
            if ("Content-Length".equalsIgnoreCase(name)) {
                return java.util.Collections.enumeration(
                        java.util.Collections.singletonList(String.valueOf(this.cachedBody.length)));
            }
            return super.getHeaders(name);
        }

        @Override
        public int getIntHeader(String name) {
            if ("Content-Length".equalsIgnoreCase(name)) {
                return this.cachedBody.length;
            }
            return super.getIntHeader(name);
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream bais = new ByteArrayInputStream(this.cachedBody);
            return new ServletInputStream() {
                @Override
                public boolean isFinished() {
                    return bais.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    // Synchronous cached buffer
                }

                @Override
                public int read() {
                    return bais.read();
                }

                @Override
                public int read(byte[] b, int off, int len) {
                    return bais.read(b, off, len);
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }
    }

    /**
     * 内部自动补齐 notifications/initialized 时使用的静默响应包装器，避免污染或提前提交真实客户端响应。
     */
    private static final class SilentHttpServletResponse extends HttpServletResponseWrapper {
        private int status = HttpServletResponse.SC_OK;
        private final ByteArrayOutputStream sink = new ByteArrayOutputStream(128);
        private PrintWriter writer;

        SilentHttpServletResponse(HttpServletResponse response) {
            super(response);
        }

        int getCapturedStatus() {
            return this.status;
        }

        @Override
        public void setStatus(int sc) {
            this.status = sc;
        }

        @Override
        public void sendError(int sc) {
            this.status = sc;
        }

        @Override
        public void sendError(int sc, String msg) {
            this.status = sc;
        }

        @Override
        public int getStatus() {
            return this.status;
        }

        @Override
        public void setHeader(String name, String value) {
            // Do not mutate underlying response
        }

        @Override
        public void addHeader(String name, String value) {
            // Do not mutate underlying response
        }

        @Override
        public void setContentType(String type) {
            // Do not mutate underlying response
        }

        @Override
        public void setContentLength(int len) {
            // Do not mutate underlying response
        }

        @Override
        public void setContentLengthLong(long len) {
            // Do not mutate underlying response
        }

        @Override
        public ServletOutputStream getOutputStream() {
            return new ServletOutputStream() {
                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setWriteListener(WriteListener writeListener) {
                }

                @Override
                public void write(int b) {
                    sink.write(b);
                }

                @Override
                public void write(byte[] b, int off, int len) {
                    sink.write(b, off, len);
                }
            };
        }

        @Override
        public PrintWriter getWriter() {
            if (this.writer == null) {
                this.writer = new PrintWriter(new OutputStreamWriter(this.sink, StandardCharsets.UTF_8), true);
            }
            return this.writer;
        }

        @Override
        public void flushBuffer() {
            if (this.writer != null) {
                this.writer.flush();
            }
        }

        @Override
        public void reset() {
            this.sink.reset();
            this.status = HttpServletResponse.SC_OK;
        }

        @Override
        public void resetBuffer() {
            this.sink.reset();
        }

        @Override
        public boolean isCommitted() {
            return false;
        }
    }
}
