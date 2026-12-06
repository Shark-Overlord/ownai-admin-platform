package com.yupi.springbootinit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;

import com.sun.net.httpserver.HttpServer;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.LoginUserVO;
import com.yupi.springbootinit.model.vo.user.OAuthClientConfigVO;
import com.yupi.springbootinit.service.impl.OAuthLoginServiceImpl;
import com.yupi.springbootinit.service.impl.UserServiceImpl;
import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

class OAuthLoginServiceTest {

    private HttpServer mockServer;

    @AfterEach
    void tearDown() {
        if (mockServer != null) {
            mockServer.stop(0);
            mockServer = null;
        }
    }

    @Test
    void oauthConfigReflectsEnabledAndRequiredSecrets() {
        OAuthLoginServiceImpl service = new OAuthLoginServiceImpl();
        ReflectionTestUtils.setField(service, "googleEnabled", true);
        ReflectionTestUtils.setField(service, "googleClientId", "google-client-123");
        ReflectionTestUtils.setField(service, "githubEnabled", true);
        ReflectionTestUtils.setField(service, "githubClientId", "gh-id-1");
        ReflectionTestUtils.setField(service, "githubClientSecret", "");

        OAuthClientConfigVO config = service.getOAuthClientConfig();
        assertTrue(config.isGoogleEnabled());
        assertEquals("google-client-123", config.getGoogleClientId());
        assertFalse(config.isGithubEnabled());
        assertEquals("", config.getGithubClientId());
    }

    @Test
    void googleIdTokenVerifiesSignatureIssuerAudienceExpiryAndLinksExistingUser() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair kp = kpg.generateKeyPair();
        RSAPublicKey pub = (RSAPublicKey) kp.getPublic();
        String kid = "test-kid-1";

        String jwksJson = "{\"keys\":[{\"kty\":\"RSA\",\"alg\":\"RS256\",\"use\":\"sig\",\"kid\":\"" + kid
                + "\",\"n\":\"" + toBase64UrlUnsigned(pub.getModulus())
                + "\",\"e\":\"" + toBase64UrlUnsigned(pub.getPublicExponent()) + "\"}]}";

        mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/jwks", exchange -> {
            byte[] bytes = jwksJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.start();
        String jwksUrl = "http://127.0.0.1:" + mockServer.getAddress().getPort() + "/jwks";

        UserService userService = mock(UserService.class);
        LoginUserVO expectedVo = new LoginUserVO();
        expectedVo.setId(42L);
        expectedVo.setToken("jwt-token-42");
        doReturn(expectedVo).when(userService).upsertOAuthUser(
                "google", "google-sub-999", "alice@example.com", "Alice", "https://img.example.com/a.png");

        OAuthLoginServiceImpl service = new OAuthLoginServiceImpl();
        ReflectionTestUtils.setField(service, "userService", userService);
        ReflectionTestUtils.setField(service, "googleEnabled", true);
        ReflectionTestUtils.setField(service, "googleClientId", "client-abc.apps.googleusercontent.com");
        ReflectionTestUtils.setField(service, "googleJwksUrl", jwksUrl);

        long futureExp = (System.currentTimeMillis() / 1000L) + 600L;
        String validToken = signRs256Jwt(
                kid,
                "{\"iss\":\"https://accounts.google.com\",\"aud\":\"client-abc.apps.googleusercontent.com\","
                        + "\"sub\":\"google-sub-999\",\"email\":\"alice@example.com\",\"email_verified\":true,"
                        + "\"name\":\"Alice\",\"picture\":\"https://img.example.com/a.png\",\"exp\":" + futureExp + "}",
                kp.getPrivate());

        LoginUserVO loginResult = service.loginWithGoogle(validToken);
        assertEquals(42L, loginResult.getId());
        verify(userService).upsertOAuthUser(
                "google", "google-sub-999", "alice@example.com", "Alice", "https://img.example.com/a.png");

        String tamperedToken = validToken.substring(0, validToken.length() - 2) + "xx";
        assertThrows(BusinessException.class, () -> service.loginWithGoogle(tamperedToken));

        String wrongAudToken = signRs256Jwt(
                kid,
                "{\"iss\":\"https://accounts.google.com\",\"aud\":\"other-client\",\"sub\":\"s\",\"exp\":" + futureExp + "}",
                kp.getPrivate());
        assertThrows(BusinessException.class, () -> service.loginWithGoogle(wrongAudToken));

        long pastExp = (System.currentTimeMillis() / 1000L) - 600L;
        String expiredToken = signRs256Jwt(
                kid,
                "{\"iss\":\"https://accounts.google.com\",\"aud\":\"client-abc.apps.googleusercontent.com\","
                        + "\"sub\":\"s\",\"exp\":" + pastExp + "}",
                kp.getPrivate());
        assertThrows(BusinessException.class, () -> service.loginWithGoogle(expiredToken));
    }

    @Test
    void githubOAuthExchangesCodeAndResolvesVerifiedPrimaryEmail() throws Exception {
        mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/token", exchange -> {
            byte[] bytes = "{\"access_token\":\"gho_secret_token\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.createContext("/user", exchange -> {
            byte[] bytes = ("{\"id\":987654,\"login\":\"octodev\",\"name\":\"Octo Dev\","
                    + "\"avatar_url\":\"https://avatars.githubusercontent.com/u/987654\"}")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.createContext("/emails", exchange -> {
            byte[] bytes = ("[{\"email\":\"unverified@example.com\",\"primary\":false,\"verified\":false},"
                    + "{\"email\":\"dev@ownai.icu\",\"primary\":true,\"verified\":true}]")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        mockServer.start();
        String baseUrl = "http://127.0.0.1:" + mockServer.getAddress().getPort();

        UserService userService = mock(UserService.class);
        LoginUserVO expectedVo = new LoginUserVO();
        expectedVo.setId(77L);
        doReturn(expectedVo).when(userService).upsertOAuthUser(
                "github", "987654", "dev@ownai.icu", "Octo Dev", "https://avatars.githubusercontent.com/u/987654");

        OAuthLoginServiceImpl service = new OAuthLoginServiceImpl();
        ReflectionTestUtils.setField(service, "userService", userService);
        ReflectionTestUtils.setField(service, "githubEnabled", true);
        ReflectionTestUtils.setField(service, "githubClientId", "gh-client");
        ReflectionTestUtils.setField(service, "githubClientSecret", "gh-secret");
        ReflectionTestUtils.setField(service, "githubTokenUrl", baseUrl + "/token");
        ReflectionTestUtils.setField(service, "githubUserUrl", baseUrl + "/user");
        ReflectionTestUtils.setField(service, "githubEmailsUrl", baseUrl + "/emails");

        LoginUserVO vo = service.loginWithGithub("code-123", "https://ownai.icu/auth/callback/github");
        assertEquals(77L, vo.getId());
        verify(userService).upsertOAuthUser(
                "github", "987654", "dev@ownai.icu", "Octo Dev", "https://avatars.githubusercontent.com/u/987654");

        assertThrows(BusinessException.class,
                () -> service.loginWithGithub("code-123", "https://evil.example/callback"));
    }

    @Test
    void passwordlessEmailLoginAutoCreatesOtpUserWithUnusablePasswordHash() {
        UserServiceImpl userService = spy(new UserServiceImpl());
        doReturn(null).when(userService).getOne(any());
        doReturn(0L).when(userService).count(any());
        AtomicReference<User> savedRef = new AtomicReference<>();
        doAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(501L);
            savedRef.set(user);
            return true;
        }).when(userService).save(any(User.class));

        LoginUserVO vo = userService.userLoginOrRegisterByEmail("User+Tag@Example.com");
        assertEquals(501L, vo.getId());
        assertNotNull(vo.getToken());

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userService).save(captor.capture());
        User created = captor.getValue();
        assertEquals("user+tag@example.com", created.getUserAccount());
        assertEquals("user+tag@example.com", created.getUserEmail());
        assertEquals("user+tag", created.getUserName());
        assertTrue(created.getUserPassword().startsWith("!otp!"));
        assertNull(created.getGoogleSub());
        assertNull(created.getGithubId());
    }

    private static String toBase64UrlUnsigned(BigInteger value) {
        byte[] bytes = value.toByteArray();
        if (bytes.length > 1 && bytes[0] == 0) {
            byte[] trimmed = new byte[bytes.length - 1];
            System.arraycopy(bytes, 1, trimmed, 0, trimmed.length);
            bytes = trimmed;
        }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String signRs256Jwt(String kid, String payloadJson, PrivateKey privateKey) throws Exception {
        String headerJson = "{\"alg\":\"RS256\",\"kid\":\"" + kid + "\",\"typ\":\"JWT\"}";
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String signingInput = encoder.encodeToString(headerJson.getBytes(StandardCharsets.UTF_8))
                + "."
                + encoder.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(privateKey);
        signature.update(signingInput.getBytes(StandardCharsets.US_ASCII));
        return signingInput + "." + encoder.encodeToString(signature.sign());
    }
}
