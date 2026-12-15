# AI service

FastAPI service with two jobs:

1. **Threat classification.** A small PyTorch network labels an HTTP request as `benign`, `sqli`, `xss`, `traversal` or `cmdi`. It returns a risk score and the evidence: the character 3-grams that drove the decision, computed with input × gradient.
2. **Incident reports.** A local LLM (Ollama `llama3.2:3b`, called through LangChain) turns platform facts into a short report. The LLM has no tools and cannot execute anything.

Only the Spring API calls this service, with the shared key `X-Service-Key`. The browser never reaches it directly.

## Model card

| | |
|---|---|
| Input | Request line, URL-decoded twice and lowercased, then character 3-grams hashed into 2 048 buckets |
| Network | 2048 → 64 (ReLU, dropout 0.2) → 5, Adam, 20 epochs |
| Data | **Synthetic**, generated from templates in `app/dataset.py`: 3 000 training and 1 000 test requests |
| Test set | Uses templates **never seen in training**, the last quarter of each class |
| Result | Accuracy **88.9 %**. SQLi, XSS and traversal F1 1.0. **Command injection recall 0.445**: unseen variants are often classified as benign. Benign precision 0.643 |

All the numbers are in `model/metrics.json` and are reproduced by `python train.py`, which is deterministic.

**Limits.** The model is not trained on real traffic and only sees one request at a time, with no headers and no behaviour across requests. It also misses command-injection styles it has not seen. It is a triage aid next to the rule engine, not a replacement for a WAF.

## Run

```bash
pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt -r requirements-dev.txt
python train.py           # retrain (optional, the trained model is committed)
python -m pytest -q
AI_SERVICE_KEY=dev OLLAMA_URL=http://localhost:11434 uvicorn app.main:app --port 7860
```

| Variable | Meaning |
|---|---|
| `AI_SERVICE_KEY` | Shared key with the Spring API; without it every call is refused |
| `OLLAMA_URL` | Empty = the report endpoint answers 503 "LLM not available" |
| `OLLAMA_MODEL` | Default `llama3.2:3b` |

Only one report is generated at a time (a CPU LLM would slow everything down); a second request gets 429.
