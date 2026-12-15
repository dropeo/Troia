package com.cybershield.incident;

import jakarta.persistence.*;

/** On-call rota: who answers incidents at each support level (1 = first line, 3 = specialist). */
@Entity
@Table(name = "on_call")
public class OnCall {

    @Id private Integer level;
    @Column(nullable = false, length = 50) private String username;

    protected OnCall() { }

    OnCall(Integer level, String username) { this.level = level; this.username = username; }

    public Integer getLevel() { return level; }
    public String getUsername() { return username; }
    void setUsername(String username) { this.username = username; }
}
