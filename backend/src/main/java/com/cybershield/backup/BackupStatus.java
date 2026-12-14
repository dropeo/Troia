package com.cybershield.backup;

/** Connection state shown on the dashboard, so lab data is never mistaken for a real Veeam server. */
public enum BackupStatus { CONNECTED, DISCONNECTED, SIMULATION, ERROR }
