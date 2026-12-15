package com.cybershield.automation;

import jakarta.persistence.*;

import java.time.Instant;

/** One execution of a backup/restore script, reported by the script itself at the end of its run. */
@Entity
@Table(name = "automation_runs")
public class AutomationRun {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 63) private String host;
    @Column(nullable = false, length = 60) private String script;
    /** full, incremental, differential or restore */
    @Column(nullable = false, length = 20) private String mode;
    /** 0 = success; any other value is the script's documented error code */
    private int exitCode;
    private Integer files;
    private Long bytes;
    private Double durationSec;
    @Column(length = 300) private String message;
    @Column(nullable = false) private Instant at;

    protected AutomationRun() { }

    AutomationRun(AutomationController.RunReport r) {
        host = r.host(); script = r.script(); mode = r.mode(); exitCode = r.exitCode(); files = r.files();
        bytes = r.bytes(); durationSec = r.durationSec(); message = r.message(); at = Instant.now();
    }

    public boolean isSuccess() { return exitCode == 0; }
    public Long getId() { return id; }
    public String getHost() { return host; }
    public String getScript() { return script; }
    public String getMode() { return mode; }
    public int getExitCode() { return exitCode; }
    public Integer getFiles() { return files; }
    public Long getBytes() { return bytes; }
    public Double getDurationSec() { return durationSec; }
    public String getMessage() { return message; }
    public Instant getAt() { return at; }
}
