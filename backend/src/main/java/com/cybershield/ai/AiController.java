package com.cybershield.ai;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Threat classification and LLM incident reports, for any signed-in user. Inputs are validated here first. */
@RestController
@RequestMapping("/api/ai")
public class AiController {

    public record ClassifyRequest(@NotBlank @Size(max = 2000) String request) { }
    public record ReportRequest(@NotBlank @Size(max = 200) String title, @NotBlank @Size(max = 6000) String context) { }

    private final AiClient ai;

    public AiController(AiClient ai) { this.ai = ai; }

    @GetMapping("/status")
    public JsonNode status() {
        if (!ai.configured()) return com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode().put("status", "DISCONNECTED");
        JsonNode h = ai.get("/health");
        return com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode()
                .put("status", "CONNECTED").put("llm", h.path("llm").asText()).put("model", h.path("model").asText(null));
    }

    @GetMapping("/metrics")
    public JsonNode metrics() { return ai.get("/metrics"); }

    @PostMapping("/classify")
    public JsonNode classify(@Valid @RequestBody ClassifyRequest body) { return ai.post("/classify", Map.of("request", body.request())); }

    @PostMapping("/report")
    public JsonNode report(@Valid @RequestBody ReportRequest body) {
        return ai.post("/report", Map.of("title", body.title(), "context", body.context()));
    }
}
