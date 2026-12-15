"""Small PyTorch classifier: hashed 3-gram vector -> 64 hidden units -> 5 classes."""
import torch
from torch import nn

from .dataset import LABELS
from .features import DIM, bucket, ngrams, vectorise

# Severity and base risk per predicted class; the 0-100 risk score scales it by the model confidence
SEVERITY = {"benign": ("LOW", 0), "xss": ("HIGH", 70), "traversal": ("HIGH", 75), "sqli": ("CRITICAL", 90), "cmdi": ("CRITICAL", 95)}


class Classifier(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(DIM, 64), nn.ReLU(), nn.Dropout(0.2), nn.Linear(64, len(LABELS)))

    def forward(self, x):
        return self.net(x)


def load(path: str) -> Classifier:
    m = Classifier()
    m.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    m.eval()
    return m


def predict(model: Classifier, text: str) -> dict:
    x = torch.tensor([vectorise(text)], requires_grad=True)
    logits = model(x)
    probs = torch.softmax(logits, dim=1)[0]
    idx = int(probs.argmax())
    label = LABELS[idx]

    # Explanation = input x gradient: the 3-grams that pushed the predicted class up the most
    logits[0, idx].backward()
    weight = (x.grad[0] * x[0]).detach()
    scores = {g: float(weight[bucket(g)]) for g in set(ngrams(text))}
    evidence = [g for g, s in sorted(scores.items(), key=lambda kv: -kv[1])[:5] if s > 0]

    severity, base = SEVERITY[label]
    conf = float(probs[idx])
    return {
        "label": label,
        "confidence": round(conf, 4),
        "severity": severity,
        "riskScore": round(base * conf) if label != "benign" else round((1 - conf) * 30),
        "probabilities": {name: round(float(p), 4) for name, p in zip(LABELS, probs)},
        "evidence": evidence,
    }
