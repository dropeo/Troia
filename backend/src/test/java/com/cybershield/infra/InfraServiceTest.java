package com.cybershield.infra;

import com.cybershield.integration.IntegrationStatus;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class InfraServiceTest {

    @Test
    void labModeIsSimulationWithLinuxAndWindowsHosts() {
        var o = new InfraService("", "", true).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.SIMULATION);
        assertThat(o.hosts()).anyMatch(h -> h.os().startsWith("Windows")).anyMatch(h -> h.os().startsWith("Ubuntu"));
        assertThat(o.problems()).isNotEmpty();
    }

    @Test
    void unreachableZabbixIsErrorWithNoData() {
        var o = new InfraService("http://127.0.0.1:1", "t", true).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.ERROR);
        assertThat(o.hosts()).isEmpty();
    }
}
