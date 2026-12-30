package com.cybershield.user;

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
class UserAccessIntegrationTest {

    @Autowired MockMvc mvc;

    private String login(String user, String pwd) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + pwd + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int i = body.indexOf("\"token\":\"") + 9;
        return "Bearer " + body.substring(i, body.indexOf('"', i));
    }

    @Test
    void disablingAUserCutsTheirOpenSessionAndIsLogged() throws Exception {
        String admin = login("admin", "admin123");
        String created = mvc.perform(post("/api/users").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"temp.contractor\",\"password\":\"Contract0r!pass\",\"role\":\"ANALYST\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = created.substring(created.indexOf("\"id\":") + 5, created.indexOf(','));
        String contractor = login("temp.contractor", "Contract0r!pass");
        mvc.perform(get("/api/backup").header("Authorization", contractor)).andExpect(status().isOk());

        mvc.perform(put("/api/users/" + id).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ANALYST\",\"enabled\":false,\"reason\":\"contract ended\"}"))
                .andExpect(jsonPath("$.enabled").value(false));
        // The token issued before is refused straight away
        mvc.perform(get("/api/backup").header("Authorization", contractor)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/changes").header("Authorization", admin))
                .andExpect(jsonPath("$[0].target").value("temp.contractor"))
                .andExpect(jsonPath("$[0].after").value("ANALYST, disabled"))
                .andExpect(jsonPath("$[0].reason").value("contract ended"));
    }

    @Test
    void passwordLongerThanBcryptAcceptsIsRefused() throws Exception {
        mvc.perform(post("/api/users").header("Authorization", login("admin", "admin123")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"long.password\",\"password\":\"" + "a".repeat(73) + "\",\"role\":\"ANALYST\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void builtInAndOwnAccountsAreProtected() throws Exception {
        String admin = login("admin", "admin123");
        String users = mvc.perform(get("/api/users").header("Authorization", admin)).andReturn().getResponse().getContentAsString();
        int at = users.indexOf("\"username\":\"analyst\"");
        String analystId = users.substring(users.lastIndexOf("\"id\":", at) + 5, users.indexOf(',', users.lastIndexOf("\"id\":", at)));
        mvc.perform(put("/api/users/" + analystId).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ANALYST\",\"enabled\":false,\"reason\":\"x\"}"))
                .andExpect(status().isConflict());
    }
}
