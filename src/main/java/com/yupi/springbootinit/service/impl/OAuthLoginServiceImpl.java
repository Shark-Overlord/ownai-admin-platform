package com.yupi.springbootinit.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.vo.LoginUserVO;
import com.yupi.springbootinit.model.vo.user.OAuthClientConfigVO;
import com.yupi.springbootinit.service.OAuthLoginService;
import com.yupi.springbootinit.service.UserService;
import jakarta.annotation.Resource;
import java.io.IOException;
import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Handles Google ID-Token verification and GitHub Authorization Code exchange.
 */
@Service
@Slf4j
public class OAuthLoginServiceImpl implements OAuthLoginService {

    private static final long JWKS_CACHE_TTL_MILLIS = 6L * 60 * 60 * 1000L;

    private static final long JWKS_MIN_REFRESH_INTERVAL_MILLIS = 30_000L;

    private static final long GOOGLE_EXP_SKEW_SECONDS = 30L;

    private static final Duration HTTP_CONNECT_TIMEOUT = Duration.ofSeconds(6);

    private static final Duration HTTP_REQUEST_TIMEOUT = Duration.ofSeconds(8);

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(HTTP_CONNECT_TIMEOUT)
            .build();

    private final ObjectMapper objectMapper = new ObjectMapper();

    private final Object jwksLock = new Object();

    private volatile Map<String, RSAPublicKey> jwksCache = Collections.emptyMap();

    private volatile long jwksLastFetchedAtMillis = 0L;

    @Resource
    private UserService userService;

    @Value("${ownai.oauth.google.enabled:false}")
    private boolean googleEnabled;

    @Value("${ownai.oauth.google.client-id:}")
    private String googleClientId;

    @Value("${ownai.oauth.google.jwks-url:https://www.googleapis.com/oauth2/v3/certs}")
    private String googleJwksUrl;

    @Value("${ownai.oauth.github.enabled:false}")
    private boolean githubEnabled;

    @Value("${ownai.oauth.github.client-id:}")
    private String githubClientId;

    @Value("${ownai.oauth.github.client-secret:}")
    private String githubClientSecret;

    @Value("${ownai.oauth.github.token-url:https://github.com/login/oauth/access_token}")
    private String githubTokenUrl;

    @Value("${ownai.oauth.github.user-url:https://api.github.com/user}")
    private String githubUserUrl;

    @Value("${ownai.oauth.github.emails-url:https://api.github.com/user/emails}")
    private String githubEmailsUrl;

    @Override
    public OAuthClientConfigVO getOAuthClientConfig() {
        OAuthClientConfigVO vo = new OAuthClientConfigVO();
        boolean googleReady = isGoogleReady();
        boolean githubReady = isGithubReady();
        vo.setGoogleEnabled(googleReady);
        vo.setGoogleClientId(googleReady ? googleClientId.trim() : "");
        vo.setGithubEnabled(githubReady);
        vo.setGithubClientId(githubReady ? githubClientId.trim() : "");
        return vo;
    }

    @Override
    public LoginUserVO loginWithGoogle(String idToken) {
        if (!isGoogleReady()) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Google sign-in is not configured");
        }
        String rawToken = StringUtils.trimToNull(idToken);
        if (rawToken == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Missing Google ID token");
        }
        String[] parts = rawToken.split("\\.");
        if (parts.length != 3) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid Google ID token format");
        }

        JsonNode header = parseJwtPart(parts[0], "header");
        if (!"RS256".equals(header.path("alg").asText())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Unsupported Google token algorithm");
        }
        String kid = StringUtils.trimToNull(header.path("kid").asText());
        if (kid == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Missing Google key ID");
        }

        RSAPublicKey publicKey = resolveGooglePublicKey(kid);
        if (publicKey == null) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Google signing key unavailable");
        }

        verifyRsaSha256Signature(parts[0] + "." + parts[1], parts[2], publicKey);

        JsonNode payload = parseJwtPart(parts[1], "payload");
        String issuer = payload.path("iss").asText("");
        if (!"https://accounts.google.com".equals(issuer) && !"accounts.google.com".equals(issuer)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid Google token issuer");
        }
        if (!matchesAudience(payload.get("aud"), googleClientId.trim())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Google token audience mismatch");
        }
        long exp = payload.path("exp").asLong(0L);
        long nowSeconds = System.currentTimeMillis() / 1000L;
        if (exp <= nowSeconds - GOOGLE_EXP_SKEW_SECONDS) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Google login expired, please try again");
        }

        String sub = StringUtils.trimToNull(payload.path("sub").asText());
        if (sub == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Missing Google subject identifier");
        }
        String email = payload.path("email_verified").asBoolean(false)
                ? StringUtils.trimToNull(payload.path("email").asText())
                : null;
        String name = StringUtils.trimToNull(payload.path("name").asText());
        String picture = StringUtils.trimToNull(payload.path("picture").asText());

        return userService.upsertOAuthUser("google", sub, email, name, picture);
    }

    @Override
    public LoginUserVO loginWithGithub(String code, String redirectUri) {
        if (!isGithubReady()) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "GitHub sign-in is not configured");
        }
        String safeCode = StringUtils.trimToNull(code);
        if (safeCode == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Missing GitHub authorization code");
        }
        String safeRedirectUri = normalizeAllowedRedirectUri(redirectUri);

        String accessToken = exchangeGithubAccessToken(safeCode, safeRedirectUri);
        JsonNode profile = fetchGithubJson(githubUserUrl, accessToken);
        String githubId = profile.path("id").asText("").trim();
        if (githubId.isEmpty() || "0".equals(githubId)) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Failed to read GitHub user ID");
        }
        String login = StringUtils.trimToNull(profile.path("login").asText());
        String displayName = StringUtils.trimToNull(profile.path("name").asText());
        if (displayName == null) {
            displayName = login;
        }
        String avatarUrl = StringUtils.trimToNull(profile.path("avatar_url").asText());
        String verifiedEmail = fetchGithubVerifiedPrimaryEmail(accessToken);

        return userService.upsertOAuthUser("github", githubId, verifiedEmail, displayName, avatarUrl);
    }

    private boolean isGoogleReady() {
        return googleEnabled && StringUtils.isNotBlank(googleClientId);
    }

    private boolean isGithubReady() {
        return githubEnabled
                && StringUtils.isNotBlank(githubClientId)
                && StringUtils.isNotBlank(githubClientSecret);
    }

    private JsonNode parseJwtPart(String base64UrlPart, String label) {
        try {
            byte[] decoded = Base64.getUrlDecoder().decode(base64UrlPart);
            return objectMapper.readTree(decoded);
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid Google token " + label);
        }
    }

    private void verifyRsaSha256Signature(String signedData, String signatureBase64Url, RSAPublicKey publicKey) {
        try {
            byte[] sigBytes = Base64.getUrlDecoder().decode(signatureBase64Url);
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initVerify(publicKey);
            signature.update(signedData.getBytes(StandardCharsets.US_ASCII));
            if (!signature.verify(sigBytes)) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid Google token signature");
            }
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Google token signature verification failed");
        }
    }

    private boolean matchesAudience(JsonNode audNode, String expectedClientId) {
        if (audNode == null || audNode.isNull()) {
            return false;
        }
        if (audNode.isTextual()) {
            return expectedClientId.equals(audNode.asText());
        }
        if (audNode.isArray()) {
            for (JsonNode item : audNode) {
                if (item.isTextual() && expectedClientId.equals(item.asText())) {
                    return true;
                }
            }
        }
        return false;
    }

    private RSAPublicKey resolveGooglePublicKey(String kid) {
        long now = System.currentTimeMillis();
        Map<String, RSAPublicKey> cached = jwksCache;
        RSAPublicKey key = cached.get(kid);
        if (key != null && (now - jwksLastFetchedAtMillis) < JWKS_CACHE_TTL_MILLIS) {
            return key;
        }
        synchronized (jwksLock) {
            now = System.currentTimeMillis();
            key = jwksCache.get(kid);
            boolean expired = (now - jwksLastFetchedAtMillis) >= JWKS_CACHE_TTL_MILLIS;
            boolean throttleWindowPassed = (now - jwksLastFetchedAtMillis) >= JWKS_MIN_REFRESH_INTERVAL_MILLIS;
            if (key != null && !expired) {
                return key;
            }
            if (!expired && key == null && !throttleWindowPassed && !jwksCache.isEmpty()) {
                return null;
            }
            Map<String, RSAPublicKey> refreshed = fetchGoogleJwks();
            if (!refreshed.isEmpty()) {
                jwksCache = Collections.unmodifiableMap(refreshed);
                jwksLastFetchedAtMillis = System.currentTimeMillis();
            }
            return jwksCache.get(kid);
        }
    }

    private Map<String, RSAPublicKey> fetchGoogleJwks() {
        String jwksEndpoint = StringUtils.trimToNull(googleJwksUrl);
        if (jwksEndpoint == null) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Google JWKS URL is not configured");
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(jwksEndpoint))
                    .timeout(HTTP_REQUEST_TIMEOUT)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> response = sendWithRetry(request);
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "Failed to fetch Google signing keys");
            }
            JsonNode root = objectMapper.readTree(response.body());
            JsonNode keysNode = root.path("keys");
            if (!keysNode.isArray()) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "Invalid Google JWKS payload");
            }
            Map<String, RSAPublicKey> result = new HashMap<>();
            KeyFactory keyFactory = KeyFactory.getInstance("RSA");
            for (JsonNode entry : keysNode) {
                if (!"RSA".equals(entry.path("kty").asText())) {
                    continue;
                }
                String entryKid = StringUtils.trimToNull(entry.path("kid").asText());
                String n = StringUtils.trimToNull(entry.path("n").asText());
                String e = StringUtils.trimToNull(entry.path("e").asText());
                if (entryKid == null || n == null || e == null) {
                    continue;
                }
                BigInteger modulus = new BigInteger(1, Base64.getUrlDecoder().decode(n));
                BigInteger exponent = new BigInteger(1, Base64.getUrlDecoder().decode(e));
                RSAPublicKeySpec spec = new RSAPublicKeySpec(modulus, exponent);
                result.put(entryKid, (RSAPublicKey) keyFactory.generatePublic(spec));
            }
            return result;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Failed to load Google JWKS from {}: {}", jwksEndpoint, e.getMessage());
            if (!jwksCache.isEmpty()) {
                return jwksCache;
            }
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Google verification service temporarily unavailable");
        }
    }

    private String normalizeAllowedRedirectUri(String redirectUri) {
        String trimmed = StringUtils.trimToNull(redirectUri);
        if (trimmed == null) {
            return null;
        }
        boolean allowedOrigin = trimmed.startsWith("https://ownai.icu/")
                || trimmed.startsWith("http://localhost:")
                || trimmed.startsWith("http://127.0.0.1:");
        if (!allowedOrigin || trimmed.contains("\r") || trimmed.contains("\n")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid GitHub redirect URI");
        }
        return trimmed;
    }

    private String exchangeGithubAccessToken(String code, String redirectUri) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("client_id", githubClientId.trim());
        body.put("client_secret", githubClientSecret.trim());
        body.put("code", code);
        if (redirectUri != null) {
            body.put("redirect_uri", redirectUri);
        }
        try {
            String jsonBody = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(githubTokenUrl.trim()))
                    .timeout(HTTP_REQUEST_TIMEOUT)
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> response = sendWithRetry(request);
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("GitHub token exchange failed: status={}", response.statusCode());
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "GitHub authentication failed");
            }
            JsonNode root = objectMapper.readTree(response.body());
            String accessToken = StringUtils.trimToNull(root.path("access_token").asText());
            if (accessToken == null) {
                String errorDesc = root.path("error_description").asText(root.path("error").asText("GitHub authorization expired"));
                throw new BusinessException(ErrorCode.PARAMS_ERROR, errorDesc);
            }
            return accessToken;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.warn("GitHub token exchange error: {}", e.getMessage());
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "GitHub authentication failed");
        }
    }

    private JsonNode fetchGithubJson(String url, String accessToken) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url.trim()))
                    .timeout(HTTP_REQUEST_TIMEOUT)
                    .header("Authorization", "Bearer " + accessToken)
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "OwnAI")
                    .GET()
                    .build();
            HttpResponse<String> response = sendWithRetry(request);
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("GitHub API call {} failed with status={}", url, response.statusCode());
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "Failed to fetch GitHub profile");
            }
            return objectMapper.readTree(response.body());
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.warn("GitHub API call {} error: {}", url, e.getMessage());
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Failed to fetch GitHub profile");
        }
    }

    private String fetchGithubVerifiedPrimaryEmail(String accessToken) {
        try {
            JsonNode emails = fetchGithubJson(githubEmailsUrl, accessToken);
            if (!emails.isArray()) {
                return null;
            }
            String verifiedFallback = null;
            String noreplyFallback = null;
            for (JsonNode entry : emails) {
                if (!entry.path("verified").asBoolean(false)) {
                    continue;
                }
                String email = StringUtils.trimToNull(entry.path("email").asText());
                if (email == null) {
                    continue;
                }
                if (entry.path("primary").asBoolean(false)) {
                    return email;
                }
                if (!email.toLowerCase().endsWith("@users.noreply.github.com")) {
                    if (verifiedFallback == null) {
                        verifiedFallback = email;
                    }
                } else if (noreplyFallback == null) {
                    noreplyFallback = email;
                }
            }
            return verifiedFallback != null ? verifiedFallback : noreplyFallback;
        } catch (Exception e) {
            log.info("Skipped GitHub verified emails lookup: {}", e.getMessage());
            return null;
        }
    }

    private HttpResponse<String> sendWithRetry(HttpRequest request) throws IOException, InterruptedException {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (IOException firstFailure) {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        }
    }
}
