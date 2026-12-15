package com.cybershield.infra;

import com.cybershield.agent.AgentReportRepository;
import com.cybershield.integration.IntegrationStatus;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InfraServiceTest {

    private static AgentReportRepository noAgents() {
        AgentReportRepository r = mock(AgentReportRepository.class);
        when(r.findAll()).thenReturn(List.of());
        return r;
    }

    @Test
    void labModeIsSimulationWithLinuxAndWindowsHosts() {
        var o = new InfraService("", "", true, noAgents()).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.SIMULATION);
        assertThat(o.hosts()).anyMatch(h -> h.os().startsWith("Windows")).anyMatch(h -> h.os().startsWith("Ubuntu"));
        assertThat(o.problems()).isNotEmpty();
    }

    @Test
    void unreachableZabbixIsErrorWithNoData() {
        var o = new InfraService("http://127.0.0.1:1", "t", true, noAgents()).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.ERROR);
        assertThat(o.hosts()).isEmpty();
    }
}
