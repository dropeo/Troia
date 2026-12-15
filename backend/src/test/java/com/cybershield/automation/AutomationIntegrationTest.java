package com.cybershield.automation;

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
class AutomationIntegrationTest {

    @Autowired MockMvc mvc;

    private String login() throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"analyst\",\"password\":\"analyst123\"}")).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void scriptRunIsStoredOnlyWithTheKey() throws Exception {
        String run = "{\"host\":\"srv-files01\",\"script\":\"backup.sh\",\"mode\":\"incremental\",\"exitCode\":2,\"files\":12,\"bytes\":40960,\"durationSec\":1.4,\"message\":\"checksum mismatch\"}";
        mvc.perform(post("/api/automation/runs").contentType(MediaType.APPLICATION_JSON).content(run)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/automation/runs").header("X-Agent-Key", "test-agent-key").contentType(MediaType.APPLICATION_JSON).content(run))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/automation/runs").header("Authorization", login()))
                .andExpect(jsonPath("$[0].host").value("srv-files01"))
                .andExpect(jsonPath("$[0].success").value(false));
    }

    @Test
    void backupCheckIsCriticalForTheLabFailure() throws Exception {
        // Lab data has a FAILED job with its RPO breached
        mvc.perform(post("/api/automation/backup-check").header("Authorization", login()))
                .andExpect(jsonPath("$.code").value(2))
                .andExpect(jsonPath("$.status").value("CRITICAL"));
    }

    @Test
    void exerciseIsRecordedAsSimulatedWithItsMeasuredTime() throws Exception {
        mvc.perform(post("/api/dr/exercise").header("Authorization", login()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scenarioId\":\"server-unavailable\",\"durationSec\":1500,\"stepsDone\":4,\"notes\":\"DNS TTL too high\"}"))
                .andExpect(jsonPath("$.mode").value("SIMULATED"))
                .andExpect(jsonPath("$.actualRtoMs").value(1500000))
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.executedBy").value("analyst"));
        mvc.perform(post("/api/dr/exercise").header("Authorization", login()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scenarioId\":\"server-unavailable\",\"durationSec\":60,\"stepsDone\":9}"))
                .andExpect(status().isBadRequest());
    }
}
