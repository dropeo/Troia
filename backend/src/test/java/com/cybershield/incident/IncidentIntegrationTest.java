package com.cybershield.incident;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class IncidentIntegrationTest {

    @Autowired MockMvc mvc;

    private String login(String user, String pwd) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + pwd + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    private static String json(String text) { return "{\"text\":\"" + text + "\"}"; }

    @Test
    void incidentGoesFromOpenThroughEscalationToResolvedWithFullTimeline() throws Exception {
        String analyst = login("analyst", "analyst123");
        String body = mvc.perform(post("/api/incidents").header("Authorization", analyst).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"fs01 disk C: 93%\",\"source\":\"INFRA\",\"sourceRef\":\"test-fs01-disk\",\"priority\":\"P2\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.level").value(1))
                .andExpect(jsonPath("$.assignee").value("analyst"))
                .andReturn().getResponse().getContentAsString();
        String id = body.substring(body.indexOf("\"id\":") + 5, body.indexOf(','));

        // Same problem cannot be opened twice while it is being handled
        mvc.perform(post("/api/incidents").header("Authorization", analyst).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"again\",\"source\":\"INFRA\",\"sourceRef\":\"test-fs01-disk\",\"priority\":\"P2\"}"))
                .andExpect(status().isConflict());

        mvc.perform(post("/api/incidents/" + id + "/ack").header("Authorization", analyst))
                .andExpect(jsonPath("$.status").value("ACKNOWLEDGED"));
        mvc.perform(post("/api/incidents/" + id + "/escalate").header("Authorization", analyst)
                        .contentType(MediaType.APPLICATION_JSON).content(json("needs storage team")))
                .andExpect(jsonPath("$.level").value(2))
                .andExpect(jsonPath("$.assignee").value("admin"));
        mvc.perform(post("/api/incidents/" + id + "/resolve").header("Authorization", analyst)
                        .contentType(MediaType.APPLICATION_JSON).content(json("old logs archived, 61% used")))
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        mvc.perform(get("/api/incidents/" + id).header("Authorization", analyst))
                .andExpect(jsonPath("$.timeline.length()").value(4))
                .andExpect(jsonPath("$.timeline[2].kind").value("ESCALATED"));
        // A resolved incident cannot be escalated again
        mvc.perform(post("/api/incidents/" + id + "/escalate").header("Authorization", analyst)
                        .contentType(MediaType.APPLICATION_JSON).content(json("x")))
                .andExpect(status().isConflict());
    }

    @Test
    void onlyAdminChangesTheOnCallRotaAndTheChangeIsLogged() throws Exception {
        String req = "{\"username\":\"admin\",\"reason\":\"analyst on holiday\"}";
        mvc.perform(put("/api/incidents/on-call/1").header("Authorization", login("analyst", "analyst123"))
                        .contentType(MediaType.APPLICATION_JSON).content(req))
                .andExpect(status().isForbidden());
        String admin = login("admin", "admin123");
        mvc.perform(put("/api/incidents/on-call/1").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(req))
                .andExpect(jsonPath("$.username").value("admin"));
        mvc.perform(get("/api/changes").header("Authorization", admin))
                .andExpect(jsonPath("$[0].area").value("ON_CALL"))
                .andExpect(jsonPath("$[0].before").value("analyst"))
                .andExpect(jsonPath("$[0].reason").value("analyst on holiday"));
        // put it back for the other tests sharing the context
        mvc.perform(put("/api/incidents/on-call/1").header("Authorization", admin)
                .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"analyst\",\"reason\":\"back\"}"));
    }
}
