package com.cybershield.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Access change: new role and/or enabled flag, with the reason kept in the change log. */
public record UpdateUserRequest(@NotNull Role role, boolean enabled, @NotBlank @Size(max = 300) String reason) {}
