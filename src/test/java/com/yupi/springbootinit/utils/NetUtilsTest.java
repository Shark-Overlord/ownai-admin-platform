package com.yupi.springbootinit.utils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import java.util.Collections;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class NetUtilsTest {

    @AfterEach
    void tearDown() {
        NetUtils.resetTrustedProxies();
    }

    @Test
    void returnsUnknownForNullRequestOrMissingRemoteAddr() {
        assertEquals("unknown", NetUtils.getIpAddress(null));
        HttpServletRequest request = mock(HttpServletRequest.class);
        assertEquals("unknown", NetUtils.getIpAddress(request));
    }

    @Test
    void directNonLoopbackPeerIgnoresAllForwardingHeadersAndOriginSecret() {
        NetUtils.configureTrustedProxies(Collections.singletonList("163.181.145.0/24"), "secret-123");
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("203.0.113.5");
        when(request.getHeader("X-Real-IP")).thenReturn("8.8.8.8");
        when(request.getHeader("ali-real-client-ip")).thenReturn("1.1.1.1");
        when(request.getHeader("Ali-Cdn-Real-Ip")).thenReturn("1.1.1.2");
        when(request.getHeader("X-Forwarded-For")).thenReturn("9.9.9.9");
        when(request.getHeader(NetUtils.HEADER_ORIGIN_SECRET)).thenReturn("secret-123");

        assertEquals("203.0.113.5", NetUtils.getIpAddress(request));
    }

    @Test
    void loopbackNginxWithUntrustedPeerIgnoresSpoofedCdnHeaders() {
        NetUtils.configureTrustedProxies(Collections.singletonList("163.181.145.0/24"), "secret-123");
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        when(request.getHeader("X-Real-IP")).thenReturn("114.240.79.201");
        when(request.getHeader("ali-real-client-ip")).thenReturn("8.8.8.8");
        when(request.getHeader("Ali-Cdn-Real-Ip")).thenReturn("8.8.4.4");
        when(request.getHeader("X-Forwarded-For")).thenReturn("8.8.8.8, 114.240.79.201");

        assertEquals("114.240.79.201", NetUtils.getIpAddress(request));
    }

    @Test
    void loopbackNginxWithTrustedCidrUnwrapsCdnHeadersAndRightToLeftXff() {
        NetUtils.configureTrustedProxies(Collections.singletonList("163.181.145.0/24"), null);

        HttpServletRequest reqAliReal = mock(HttpServletRequest.class);
        when(reqAliReal.getRemoteAddr()).thenReturn("127.0.0.1");
        when(reqAliReal.getHeader("X-Real-IP")).thenReturn("163.181.145.141");
        when(reqAliReal.getHeader("ali-real-client-ip")).thenReturn("198.51.100.10:54321");
        when(reqAliReal.getHeader("Ali-Cdn-Real-Ip")).thenReturn("198.51.100.20");
        assertEquals("198.51.100.10", NetUtils.getIpAddress(reqAliReal));

        HttpServletRequest reqAliCdn = mock(HttpServletRequest.class);
        when(reqAliCdn.getRemoteAddr()).thenReturn("127.0.0.1");
        when(reqAliCdn.getHeader("X-Real-IP")).thenReturn("163.181.145.141");
        when(reqAliCdn.getHeader("Ali-Cdn-Real-Ip")).thenReturn("198.51.100.20");
        assertEquals("198.51.100.20", NetUtils.getIpAddress(reqAliCdn));

        HttpServletRequest reqXff = mock(HttpServletRequest.class);
        when(reqXff.getRemoteAddr()).thenReturn("127.0.0.1");
        when(reqXff.getHeader("X-Real-IP")).thenReturn("163.181.145.141");
        when(reqXff.getHeaders("X-Forwarded-For")).thenReturn(
                Collections.enumeration(Arrays.asList("1.1.1.1, 198.51.100.42", "163.181.145.138")));
        assertEquals("198.51.100.42", NetUtils.getIpAddress(reqXff));
    }

    @Test
    void loopbackNginxWithValidOriginSecretTrustsHeaderWithoutStaticCidrMatch() {
        NetUtils.configureTrustedProxies(Collections.<String>emptyList(), "esa-origin-secret-xyz");

        HttpServletRequest trusted = mock(HttpServletRequest.class);
        when(trusted.getRemoteAddr()).thenReturn("127.0.0.1");
        when(trusted.getHeader("X-Real-IP")).thenReturn("47.246.23.164");
        when(trusted.getHeader(NetUtils.HEADER_ORIGIN_SECRET)).thenReturn("esa-origin-secret-xyz");
        when(trusted.getHeader("ali-real-client-ip")).thenReturn("198.51.100.77");
        assertEquals("198.51.100.77", NetUtils.getIpAddress(trusted));

        HttpServletRequest wrongSecret = mock(HttpServletRequest.class);
        when(wrongSecret.getRemoteAddr()).thenReturn("127.0.0.1");
        when(wrongSecret.getHeader("X-Real-IP")).thenReturn("47.246.23.164");
        when(wrongSecret.getHeader(NetUtils.HEADER_ORIGIN_SECRET)).thenReturn("wrong-secret");
        when(wrongSecret.getHeader("ali-real-client-ip")).thenReturn("198.51.100.77");
        assertEquals("47.246.23.164", NetUtils.getIpAddress(wrongSecret));
    }

    @Test
    void supportsIpv6CidrsPortStrippingAndRejectsHostnamesOrCrlf() {
        NetUtils.configureTrustedProxies(Collections.singletonList("2408:4000::/32"), null);
        HttpServletRequest ipv6Req = mock(HttpServletRequest.class);
        when(ipv6Req.getRemoteAddr()).thenReturn("::1");
        when(ipv6Req.getHeader("X-Real-IP")).thenReturn("2408:4000::12");
        when(ipv6Req.getHeader("ali-real-client-ip")).thenReturn("[2001:db8::9]:12345");
        assertEquals("2001:db8:0:0:0:0:0:9", NetUtils.getIpAddress(ipv6Req));

        HttpServletRequest badHeaderReq = mock(HttpServletRequest.class);
        when(badHeaderReq.getRemoteAddr()).thenReturn("127.0.0.1");
        when(badHeaderReq.getHeader("X-Real-IP")).thenReturn("198.51.100.7:54321");
        when(badHeaderReq.getHeader("ali-real-client-ip")).thenReturn("evil.example.com\r\n");
        assertEquals("198.51.100.7", NetUtils.getIpAddress(badHeaderReq));
    }
}
