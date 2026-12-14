package com.cybershield.backup;

import com.cybershield.integration.IntegrationStatus;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class BackupServiceTest {

    @Test
    void labModeIsLabelledAsSimulationAndCountsResults() {
        var o = new BackupService("", "1.2-rev0", "", "", true).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.SIMULATION);
        assertThat(o.failed()).isEqualTo(1);
        assertThat(o.warning()).isEqualTo(1);
        assertThat(o.rpoBreaches()).isEqualTo(1); // the failed agent job: last success 52h ago, RPO 24h
    }

    @Test
    void unreachableVeeamIsAnErrorWithNoData() {
        var o = new BackupService("http://127.0.0.1:1", "1.2-rev0", "u", "p", true).overview();
        assertThat(o.status()).isEqualTo(IntegrationStatus.ERROR);
        assertThat(o.jobs()).isEmpty(); // never falls back to lab data while pretending to be Veeam
    }

    @Test
    void withoutVeeamAndLabModeOffItIsDisconnected() {
        assertThat(new BackupService("", "1.2-rev0", "", "", false).overview().status()).isEqualTo(IntegrationStatus.DISCONNECTED);
    }

    @Test
    void neverSucceededJobBreachesRpo() {
        var job = new BackupJob("x", null, null, null, null, "FAILED", null, null, null, null, null, null, 24);
        assertThat(job.rpoBreached(Instant.now())).isTrue();
    }
}
