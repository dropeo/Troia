package com.cybershield.backup;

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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VeeamAgentIntegrationTest {

    @Autowired MockMvc mvc;

    private static final String RUN = "{\"host\":\"pc-lab01\",\"job\":\"Teste-Troia\",\"result\":\"SUCCESS\","
            + "\"finishedAt\":\"2026-12-15T19:11:13Z\",\"durationSec\":84,\"details\":\"Backup has been created.\",\"eventId\":9}";

    private String login() throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"analyst\",\"password\":\"analyst123\"}")).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void runIsStoredOnceAndOnlyWithTheKey() throws Exception {
        mvc.perform(post("/api/backup/agent-runs").contentType(MediaType.APPLICATION_JSON).content(RUN)).andExpect(status().isUnauthorized());
        for (int i = 0; i < 2; i++) {   // the reporter resends the event log: the same event must not be stored twice
            mvc.perform(post("/api/backup/agent-runs").header("X-Agent-Key", "test-agent-key").contentType(MediaType.APPLICATION_JSON).content(RUN))
                    .andExpect(status().isNoContent());
        }
        mvc.perform(get("/api/backup/agent-runs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/backup/agent-runs").header("Authorization", login()))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].job").value("Teste-Troia"))
                .andExpect(jsonPath("$[0].result").value("SUCCESS"));
    }

    @Test
    void unknownResultIsRejected() throws Exception {
        mvc.perform(post("/api/backup/agent-runs").header("X-Agent-Key", "test-agent-key").contentType(MediaType.APPLICATION_JSON)
                .content(RUN.replace("SUCCESS", "OK"))).andExpect(status().isBadRequest());
    }
}
