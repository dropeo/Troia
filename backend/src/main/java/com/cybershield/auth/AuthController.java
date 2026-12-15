package com.cybershield.auth;

import com.cybershield.user.UserDto;
import com.cybershield.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final UserRepository userRepository;

    public AuthController(AuthService authService, UserRepository userRepository) {
        this.authService = authService;
        this.userRepository = userRepository;
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        // Real client IP (behind Vercel/Render getRemoteAddr is the proxy, which would lock the account for everyone)
        return authService.login(request, com.cybershield.config.RateLimitFilter.clientIp(http));
    }

    /** Utilizador autenticado atual. */
    @GetMapping("/me")
    public UserDto me(Authentication authentication) {
        return userRepository.findByUsername(authentication.getName())
                .map(UserDto::from)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
}
