import os

os.environ["AI_SERVICE_KEY"] = "test-key"
os.environ.pop("OLLAMA_URL", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)
KEY = {"X-Service-Key": "test-key"}


def test_rejects_calls_without_the_service_key():
    assert client.post("/classify", json={"request": "/"}).status_code == 401


def test_classifies_known_attack_with_evidence():
    r = client.post("/classify", json={"request": "/search?q=<script>alert(1)</script>"}, headers=KEY).json()
    assert r["label"] == "xss" and r["severity"] == "HIGH" and r["evidence"]


def test_benign_request_is_low_risk():
    r = client.post("/classify", json={"request": "/products?id=42"}, headers=KEY).json()
    assert r["label"] == "benign" and r["riskScore"] < 30


def test_input_is_validated():
    assert client.post("/classify", json={"request": "x" * 3000}, headers=KEY).status_code == 422


def test_report_without_llm_is_503_not_a_fake_report():
    r = client.post("/report", json={"title": "t", "context": "c"}, headers=KEY)
    assert r.status_code == 503


def test_metrics_are_published():
    m = client.get("/metrics", headers=KEY).json()
    assert 0 < m["accuracy"] <= 1 and "confusionMatrix" in m


def test_api_description_is_not_public():
    assert client.get("/openapi.json").status_code == 404


def test_key_with_other_characters_is_refused_not_an_error():
    quiet = TestClient(app, raise_server_exceptions=False)
    r = quiet.post("/classify", json={"request": "/"}, headers={"X-Service-Key": "chave-é".encode("latin-1")})
    assert r.status_code == 401
