package com.yupi.springbootinit.utils;

import jakarta.servlet.http.HttpServletRequest;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Network helpers with spoof-proof trusted proxy client IP extraction.
 */
public class NetUtils {

    public static final String HEADER_ORIGIN_SECRET = "X-Ownai-Origin-Secret";

    private static final int MAX_IP_LENGTH = 45;

    private static final int MAX_RAW_CANDIDATE_LENGTH = 64;

    private static final Pattern IPV4_PATTERN = Pattern.compile("^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$");

    private static final Pattern IPV6_PATTERN = Pattern.compile("^[0-9a-fA-F:]+(?:\\.(?:[0-9]{1,3}\\.){3}[0-9]{1,3})?$");

    private static final Pattern PORT_PATTERN = Pattern.compile("^[0-9]{1,5}$");

    private static volatile TrustedProxyConfigState trustedProxyState = TrustedProxyConfigState.EMPTY;

    private NetUtils() {
    }

    /**
     * Configures trusted CDN / reverse-proxy CIDRs and optional origin verification secret.
     */
    public static void configureTrustedProxies(Collection<String> cidrs, String originSecret) {
        List<CidrMatcher> matchers = new ArrayList<>();
        if (cidrs != null) {
            for (String rawCidr : cidrs) {
                CidrMatcher matcher = CidrMatcher.parse(rawCidr);
                if (matcher != null) {
                    matchers.add(matcher);
                }
            }
        }
        byte[] secretBytes = null;
        if (originSecret != null) {
            String trimmed = originSecret.trim();
            if (!trimmed.isEmpty()) {
                secretBytes = trimmed.getBytes(StandardCharsets.UTF_8);
            }
        }
        trustedProxyState = new TrustedProxyConfigState(Collections.unmodifiableList(matchers), secretBytes);
    }

    /**
     * Resets trusted proxy configuration (primarily for unit tests).
     */
    public static void resetTrustedProxies() {
        trustedProxyState = TrustedProxyConfigState.EMPTY;
    }

    /**
     * Resolves a client IP without trusting spoofable forwarding headers from untrusted peers.
     *
     * <p>The production backend is bound to loopback and only Nginx can reach it.
     * Nginx sets {@code X-Real-IP} to its direct peer's remote address. Only when that
     * peer matches a configured trusted proxy CIDR or carries the configured origin secret
     * do we unwrap CDN client-IP headers ({@code ali-real-client-ip}, {@code Ali-Cdn-Real-Ip},
     * or right-to-left {@code X-Forwarded-For}).
     */
    public static String getIpAddress(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        ParsedIp remoteAddr = parseIp(request.getRemoteAddr());
        if (remoteAddr == null) {
            return "unknown";
        }
        TrustedProxyConfigState state = trustedProxyState;
        if (!remoteAddr.isLoopback() && !state.matchesCidr(remoteAddr.bytes)) {
            return remoteAddr.canonical;
        }

        ParsedIp directPeer = remoteAddr.isLoopback() ? parseIp(request.getHeader("X-Real-IP")) : null;
        if (directPeer == null) {
            directPeer = remoteAddr;
        }

        boolean trustedCdnHop = state.matchesCidr(directPeer.bytes)
                || (remoteAddr.isLoopback() && state.matchesSecret(request.getHeader(HEADER_ORIGIN_SECRET)));
        if (!trustedCdnHop) {
            return directPeer.canonical;
        }

        ParsedIp aliRealClientIp = firstValidClientIp(request.getHeader("ali-real-client-ip"), state, null);
        if (aliRealClientIp != null) {
            return aliRealClientIp.canonical;
        }

        ParsedIp aliCdnRealIp = firstValidClientIp(request.getHeader("Ali-Cdn-Real-Ip"), state, null);
        if (aliCdnRealIp != null) {
            return aliCdnRealIp.canonical;
        }

        ParsedIp forwardedIp = resolveForwardedFor(request, state, directPeer.canonical);
        if (forwardedIp != null) {
            return forwardedIp.canonical;
        }

        return directPeer.canonical;
    }

    private static ParsedIp firstValidClientIp(String headerValue, TrustedProxyConfigState state, String directPeerIp) {
        ParsedIp candidate = parseIp(headerValue);
        if (candidate == null || candidate.isLoopback() || state.matchesCidr(candidate.bytes)) {
            return null;
        }
        if (directPeerIp != null && directPeerIp.equals(candidate.canonical)) {
            return null;
        }
        return candidate;
    }

    private static ParsedIp resolveForwardedFor(
            HttpServletRequest request, TrustedProxyConfigState state, String directPeerIp) {
        List<String> rawValues = new ArrayList<>();
        Enumeration<String> headerValues = request.getHeaders("X-Forwarded-For");
        if (headerValues != null && headerValues.hasMoreElements()) {
            while (headerValues.hasMoreElements()) {
                String value = headerValues.nextElement();
                if (value != null && !value.trim().isEmpty()) {
                    rawValues.add(value);
                }
            }
        } else {
            String single = request.getHeader("X-Forwarded-For");
            if (single != null && !single.trim().isEmpty()) {
                rawValues.add(single);
            }
        }
        if (rawValues.isEmpty()) {
            return null;
        }

        List<String> tokens = new ArrayList<>();
        for (String value : rawValues) {
            String[] parts = value.split(",");
            for (String part : parts) {
                tokens.add(part);
            }
        }
        for (int i = tokens.size() - 1; i >= 0; i--) {
            ParsedIp candidate = firstValidClientIp(tokens.get(i), state, directPeerIp);
            if (candidate != null) {
                return candidate;
            }
        }
        return null;
    }

    static ParsedIp parseIp(String value) {
        if (value == null) {
            return null;
        }
        String candidate = value.trim();
        if (candidate.isEmpty() || "unknown".equalsIgnoreCase(candidate)
                || candidate.length() > MAX_RAW_CANDIDATE_LENGTH) {
            return null;
        }

        if (candidate.startsWith("[")) {
            int closeIdx = candidate.indexOf(']');
            if (closeIdx <= 1) {
                return null;
            }
            String tail = candidate.substring(closeIdx + 1);
            if (!tail.isEmpty() && (!tail.startsWith(":") || !PORT_PATTERN.matcher(tail.substring(1)).matches())) {
                return null;
            }
            candidate = candidate.substring(1, closeIdx);
        } else {
            int colonIdx = candidate.indexOf(':');
            if (colonIdx > 0 && candidate.indexOf(':', colonIdx + 1) < 0) {
                String portPart = candidate.substring(colonIdx + 1);
                if (!PORT_PATTERN.matcher(portPart).matches()) {
                    return null;
                }
                candidate = candidate.substring(0, colonIdx);
            }
        }

        if (!isStrictIpLiteral(candidate)) {
            return null;
        }
        try {
            InetAddress address = InetAddress.getByName(candidate);
            byte[] bytes = address.getAddress();
            if (bytes.length != 4 && bytes.length != 16) {
                return null;
            }
            String canonical = address.getHostAddress();
            if (canonical == null || canonical.length() > MAX_IP_LENGTH) {
                return null;
            }
            return new ParsedIp(canonical, bytes, address.isLoopbackAddress());
        } catch (UnknownHostException ignored) {
            return null;
        }
    }

    private static boolean isStrictIpLiteral(String candidate) {
        if (IPV4_PATTERN.matcher(candidate).matches()) {
            String[] octets = candidate.split("\\.");
            if (octets.length != 4) {
                return false;
            }
            for (String octet : octets) {
                int val = Integer.parseInt(octet);
                if (val < 0 || val > 255) {
                    return false;
                }
            }
            return true;
        }
        return candidate.indexOf(':') >= 0 && IPV6_PATTERN.matcher(candidate).matches();
    }

    static final class ParsedIp {
        private final String canonical;
        private final byte[] bytes;
        private final boolean loopback;

        private ParsedIp(String canonical, byte[] bytes, boolean loopback) {
            this.canonical = canonical;
            this.bytes = bytes;
            this.loopback = loopback;
        }

        boolean isLoopback() {
            return loopback;
        }
    }

    private static final class TrustedProxyConfigState {
        private static final TrustedProxyConfigState EMPTY =
                new TrustedProxyConfigState(Collections.<CidrMatcher>emptyList(), null);

        private final List<CidrMatcher> cidrs;
        private final byte[] originSecretBytes;

        private TrustedProxyConfigState(List<CidrMatcher> cidrs, byte[] originSecretBytes) {
            this.cidrs = cidrs;
            this.originSecretBytes = originSecretBytes;
        }

        boolean matchesCidr(byte[] addressBytes) {
            if (addressBytes == null || cidrs.isEmpty()) {
                return false;
            }
            for (CidrMatcher cidr : cidrs) {
                if (cidr.matches(addressBytes)) {
                    return true;
                }
            }
            return false;
        }

        boolean matchesSecret(String providedSecret) {
            if (originSecretBytes == null || providedSecret == null) {
                return false;
            }
            String trimmed = providedSecret.trim();
            if (trimmed.isEmpty()) {
                return false;
            }
            return MessageDigest.isEqual(originSecretBytes, trimmed.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static final class CidrMatcher {
        private final byte[] networkBytes;
        private final int prefixLength;

        private CidrMatcher(byte[] networkBytes, int prefixLength) {
            this.networkBytes = networkBytes;
            this.prefixLength = prefixLength;
        }

        static CidrMatcher parse(String rawCidr) {
            if (rawCidr == null) {
                return null;
            }
            String trimmed = rawCidr.trim();
            if (trimmed.isEmpty()) {
                return null;
            }
            int slashIdx = trimmed.indexOf('/');
            String ipPart = slashIdx >= 0 ? trimmed.substring(0, slashIdx) : trimmed;
            ParsedIp parsed = parseIp(ipPart);
            if (parsed == null) {
                return null;
            }
            int maxBits = parsed.bytes.length * 8;
            int prefix;
            if (slashIdx >= 0) {
                String prefixStr = trimmed.substring(slashIdx + 1).trim();
                try {
                    prefix = Integer.parseInt(prefixStr);
                } catch (NumberFormatException ignored) {
                    return null;
                }
                if (prefix < 0 || prefix > maxBits) {
                    return null;
                }
            } else {
                prefix = maxBits;
            }
            return new CidrMatcher(parsed.bytes, prefix);
        }

        boolean matches(byte[] candidateBytes) {
            if (candidateBytes == null || candidateBytes.length != networkBytes.length) {
                return false;
            }
            int fullBytes = prefixLength / 8;
            for (int i = 0; i < fullBytes; i++) {
                if (candidateBytes[i] != networkBytes[i]) {
                    return false;
                }
            }
            int remainingBits = prefixLength % 8;
            if (remainingBits == 0) {
                return true;
            }
            int mask = 0xFF << (8 - remainingBits);
            return (candidateBytes[fullBytes] & mask) == (networkBytes[fullBytes] & mask);
        }
    }
}
