package com.cybershield.user;

import com.cybershield.audit.ChangeLogService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

/**
 * Access management. Every creation or change of role/status goes to the change log.
 * Role and status are re-read on every request (JwtAuthFilter), so a change applies at once, even to open sessions.
 */
@Service
public class UserService {

    /** Demo accounts used to sign in to the public demo: nobody can lock them out. */
    static final Set<String> BUILT_IN = Set.of("admin", "analyst");
    static final int MAX_USERS = 50;
    /** bcrypt only uses 72 bytes, and Spring refuses to hash more. */
    static final int MAX_PASSWORD_BYTES = 72;

    private final UserRepository repository;
    private final PasswordEncoder encoder;
    private final ChangeLogService changes;

    public UserService(UserRepository repository, PasswordEncoder encoder, ChangeLogService changes) {
        this.repository = repository;
        this.encoder = encoder;
        this.changes = changes;
    }

    @Transactional
    public UserDto create(CreateUserRequest req, String actor) {
        if (req.password().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is too long (maximum 72 bytes)");
        }
        if (repository.existsByUsername(req.username())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Username já existe");
        }
        if (repository.count() >= MAX_USERS) throw new ResponseStatusException(HttpStatus.CONFLICT, "User limit reached");
        User saved = repository.save(new User(req.username(), encoder.encode(req.password()), req.role()));
        changes.record(actor, "USER", saved.getUsername(), "CREATE", null, describe(saved), "Account created");
        return UserDto.from(saved);
    }

    @Transactional
    public UserDto update(Long id, UpdateUserRequest req, String actor) {
        User u = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        // Nobody removes their own admin access by mistake, and the demo accounts always work
        if (u.getUsername().equals(actor)) throw new ResponseStatusException(HttpStatus.CONFLICT, "You cannot change your own access");
        if (BUILT_IN.contains(u.getUsername())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Built-in demo accounts cannot be changed");
        String before = describe(u);
        u.setRole(req.role());
        u.setEnabled(req.enabled());
        String after = describe(u);
        if (before.equals(after)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nothing changed");
        changes.record(actor, "USER", u.getUsername(), "UPDATE", before, after, req.reason());
        return UserDto.from(u);
    }

    public List<UserDto> findAll() {
        return repository.findAll().stream().map(UserDto::from).toList();
    }

    private static String describe(User u) { return u.getRole() + (u.isEnabled() ? ", enabled" : ", disabled"); }
}
