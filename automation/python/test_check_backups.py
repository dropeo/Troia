from check_backups import evaluate

JOB = {"name": "j", "lastResult": "SUCCESS"}


def ov(**k):
    return {"source": "s", "status": "CONNECTED", "message": None, "jobs": [JOB], "warning": 0, "rpoBreaches": 0, **k}


def test_ok():
    assert evaluate(ov())[0] == 0


def test_failed_job_is_critical_and_simulation_is_labelled():
    code, msg = evaluate(ov(status="SIMULATION", jobs=[{"name": "x", "lastResult": "FAILED"}]))
    assert code == 2 and "[SIMULATION]" in msg


def test_rpo_breach_is_critical():
    assert evaluate(ov(rpoBreaches=1))[0] == 2


def test_disconnected_is_unknown():
    assert evaluate(ov(status="DISCONNECTED"))[0] == 3
