package com.cybershield.dr;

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
class DrIntegrationTest {

    @Autowired MockMvc mvc;

    private String login(String user, String pwd) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + pwd + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void adminRestoreTestRestoresEveryRowWithMatchingChecksum() throws Exception {
        String admin = login("admin", "admin123");
        mvc.perform(post("/api/dr/restore-test?confirm=true").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("REAL"))
                .andExpect(jsonPath("$.rowsRestored").value(DrService.ROWS))
                .andExpect(jsonPath("$.integrityOk").value(true))
                .andExpect(jsonPath("$.executedBy").value("admin"));
        mvc.perform(get("/api/dr").header("Authorization", admin))
                .andExpect(jsonPath("$.scenarios.length()").value(5))
                .andExpect(jsonPath("$.tests[0].passed").value(true));
    }

    @Test
    void restoreNeedsConfirmationAndAdminRole() throws Exception {
        mvc.perform(post("/api/dr/restore-test").header("Authorization", login("admin", "admin123")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/dr/restore-test?confirm=true").header("Authorization", login("analyst", "analyst123")))
                .andExpect(status().isForbidden());
    }
}
