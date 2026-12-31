package com.cybershield.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

/**
 * Fixed-window rate limit per client IP, applied before authentication.
 * Protects the login against password guessing and the free-tier API and AI service against overload.
 * Over the limit: HTTP 429 with Retry-After, and the request never reaches the controllers.
 * shortcut: in-memory, so limits are per instance; use Redis (or a gateway) if the API ever runs on several instances.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RateLimitFilter extends OncePerRequestFilter {

    private record Rule(String method, String prefix, int perMinute) { }

    // First matching rule wins, so the specific ones come before the general /api/ rule
    private static final Rule[] RULES = {
        new Rule("POST", "/api/auth/login", 10),
        new Rule("POST", "/api/ai/report", 3),
        new Rule("POST", "/api/ai/classify", 30),
        new Rule("POST", "/api/dr/restore-test", 5),
        new Rule("POST", "/api/simulator/", 20),
        new Rule(null, "/api/", 300),
    };

    private record Window(long minute, AtomicInteger count) { }
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    /** Multiplies every limit; the test profile raises it so the other tests can log in freely. */
    private final int factor;

    public RateLimitFilter(@Value("${app.rate-limit.factor:1}") int factor) { this.factor = factor; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        Rule rule = match(req);
        if (rule != null) {
            long minute = System.currentTimeMillis() / 60_000;
            if (windows.size() > 10_000) windows.values().removeIf(w -> w.minute() < minute); // bound memory
            String key = rule.prefix() + "|" + clientIp(req);
            Window w = windows.compute(key, (k, old) -> old == null || old.minute() != minute ? new Window(minute, new AtomicInteger()) : old);
            if (w.count().incrementAndGet() > rule.perMinute() * factor) {
                long retry = 60 - (System.currentTimeMillis() / 1000) % 60;
                res.setStatus(429);
                res.setHeader("Retry-After", String.valueOf(retry));
                res.setContentType("application/json");
                res.getWriter().write("{\"error\":\"Too many requests, try again in " + retry + " s\"}");
                return;
            }
        }
        chain.doFilter(req, res);
    }

    private static Rule match(HttpServletRequest req) {
        // Decoded, as the controllers see it: getRequestURI() is raw, so /api/auth/%6Cogin would skip the login limit
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(req);
        for (Rule r : RULES) {
            if ((r.method() == null || r.method().equals(req.getMethod())) && path.startsWith(r.prefix())) return r;
        }
        return null;
    }

    // Behind Vercel and Render the client address is the first X-Forwarded-For entry.
    // shortcut: a client can forge that header to get a fresh bucket; trust only the proxy's entry if this becomes a real target.
    // Anything that is not shaped like an address is ignored: it is kept in memory as a key, so it must stay short.
    private static final Pattern ADDRESS = Pattern.compile("[0-9A-Fa-f:.]{2,45}");

    public static String clientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        String first = xff == null ? "" : xff.split(",", 2)[0].trim();
        return ADDRESS.matcher(first).matches() ? first : req.getRemoteAddr();
    }
}
