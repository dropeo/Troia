package com.cybershield.ai;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Without AI_URL the AI pages must say DISCONNECTED / 503, never return made-up results. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiIntegrationTest {

    @Autowired MockMvc mvc;

    private String login() throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"analyst\",\"password\":\"analyst123\"}"))
                .andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void notConfiguredIsDisconnectedAnd503() throws Exception {
        String auth = login();
        mvc.perform(get("/api/ai/status").header("Authorization", auth)).andExpect(jsonPath("$.status").value("DISCONNECTED"));
        mvc.perform(post("/api/ai/classify").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"request\":\"/x\"}"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.error").value("AI service not configured"));
    }

    @Test
    void inputIsValidatedBeforeCallingTheService() throws Exception {
        mvc.perform(post("/api/ai/classify").header("Authorization", login()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"request\":\"\"}"))
                .andExpect(status().isBadRequest());
    }
}
