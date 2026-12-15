package com.cybershield.agent;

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
class AgentIntegrationTest {

    @Autowired MockMvc mvc;

    private static final String REPORT = "{\"hostname\":\"ws-test\",\"os\":\"Windows 11\",\"ip\":\"10.0.0.5\",\"cpuPct\":12.5,"
            + "\"memPct\":61,\"diskPct\":95.2,\"uptimeHours\":30,\"services\":[{\"name\":\"Spooler\",\"running\":false},{\"name\":\"EventLog\",\"running\":true}]}";

    private String login() throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"analyst\",\"password\":\"analyst123\"}")).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void reportNeedsTheAgentKey() throws Exception {
        mvc.perform(post("/api/agents/report").contentType(MediaType.APPLICATION_JSON).content(REPORT))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/agents/report").header("X-Agent-Key", "wrong").contentType(MediaType.APPLICATION_JSON).content(REPORT))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void reportedHostAppearsWithItsProblems() throws Exception {
        mvc.perform(post("/api/agents/report").header("X-Agent-Key", "test-agent-key").contentType(MediaType.APPLICATION_JSON).content(REPORT))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/infra").header("Authorization", login()))
                .andExpect(jsonPath("$.agents[0].metrics.name").value("ws-test"))
                .andExpect(jsonPath("$.agents[0].stale").value(false))
                .andExpect(jsonPath("$.problems[0].name").value("Disk space is critically low (used > 90%)"))
                .andExpect(jsonPath("$.problems[1].name").value("Service Spooler is not running"));
    }

    @Test
    void invalidHostnameIsRejected() throws Exception {
        mvc.perform(post("/api/agents/report").header("X-Agent-Key", "test-agent-key").contentType(MediaType.APPLICATION_JSON)
                        .content(REPORT.replace("ws-test", "<script>")))
                .andExpect(status().isBadRequest());
    }
}
