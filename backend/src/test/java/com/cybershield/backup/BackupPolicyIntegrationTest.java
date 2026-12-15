package com.cybershield.backup;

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
class BackupPolicyIntegrationTest {

    @Autowired MockMvc mvc;

    private String login(String user, String pwd) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + pwd + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    private static final String WEEKLY = "{\"method\":\"FULL\",\"frequency\":\"WEEKLY\",\"runAt\":\"02:00\",\"retentionPoints\":8,"
            + "\"rpoHours\":24,\"repository\":\"Repo-Primary\",\"immutableCopy\":true,\"enabled\":true,\"reason\":\"%s\"}";

    @Test
    void adminChangeIsValidatedFlaggedAndRecordedInTheChangeLog() throws Exception {
        String admin = login("admin", "admin123");
        String list = mvc.perform(get("/api/backup/policies").header("Authorization", admin))
                .andExpect(jsonPath("$.length()").value(5)).andReturn().getResponse().getContentAsString();
        String id = list.substring(list.indexOf("\"id\":") + 5, list.indexOf(','));

        // A change without a reason is refused
        mvc.perform(put("/api/backup/policies/" + id).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(WEEKLY.formatted(""))).andExpect(status().isBadRequest());
        // Weekly runs cannot meet a 24 h RPO: saved, but flagged
        mvc.perform(put("/api/backup/policies/" + id).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(WEEKLY.formatted("CAB-42 reduce load")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meetsRpo").value(false));
        mvc.perform(get("/api/changes").header("Authorization", admin))
                .andExpect(jsonPath("$[0].area").value("BACKUP_POLICY"))
                .andExpect(jsonPath("$[0].after").value("FULL WEEKLY 02:00, keep 8, RPO 24h, Repo-Primary, immutable copy"))
                .andExpect(jsonPath("$[0].reason").value("CAB-42 reduce load"));
    }

    @Test
    void analystCannotChangePolicies() throws Exception {
        mvc.perform(put("/api/backup/policies/1").header("Authorization", login("analyst", "analyst123"))
                        .contentType(MediaType.APPLICATION_JSON).content(WEEKLY.formatted("x")))
                .andExpect(status().isForbidden());
    }
}
