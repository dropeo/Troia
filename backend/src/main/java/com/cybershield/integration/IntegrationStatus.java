package com.cybershield.integration;

/** Connection state of any external integration, so lab data is never mistaken for a real server. */
public enum IntegrationStatus { CONNECTED, DISCONNECTED, SIMULATION, ERROR }
