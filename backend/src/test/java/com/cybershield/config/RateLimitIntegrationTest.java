package com.cybershield.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.net.URI;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.rate-limit.factor=1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RateLimitIntegrationTest {

    @Autowired MockMvc mvc;

    @Test
    void eleventhLoginInAMinuteFromTheSameIpIsRejected() throws Exception {
        for (int i = 0; i < 10; i++) {
            mvc.perform(post("/api/auth/login").header("X-Forwarded-For", "203.0.113.99")
                    .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"x\",\"password\":\"y\"}"));
        }
        mvc.perform(post("/api/auth/login").header("X-Forwarded-For", "203.0.113.99")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"x\",\"password\":\"y\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
        // Another client is not affected (other username too: AuthService also locks a user after 5 failures)
        mvc.perform(post("/api/auth/login").header("X-Forwarded-For", "203.0.113.100")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"z\",\"password\":\"y\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void encodingThePathDoesNotAvoidTheLoginLimit() throws Exception {
        for (int i = 0; i < 10; i++) {
            mvc.perform(post(URI.create("/api/auth/%6Cogin")).header("X-Forwarded-For", "203.0.113.101")
                    .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"u" + i + "\",\"password\":\"y\"}"));
        }
        mvc.perform(post(URI.create("/%61pi/auth/login")).header("X-Forwarded-For", "203.0.113.101")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"u10\",\"password\":\"y\"}"))
                .andExpect(status().isTooManyRequests());
    }
}
