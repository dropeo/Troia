"""Trains the classifier and writes model/model.pt and model/metrics.json (the numbers the API and README show).

    python train.py      # a few seconds on CPU, deterministic (fixed seeds)
"""
import json
import os
from datetime import date

import torch
from torch import nn

from app.dataset import LABELS, generate
from app.features import vectorise
from app.model import Classifier


def tensors(rows):
    return torch.tensor([vectorise(t) for t, _ in rows]), torch.tensor([y for _, y in rows])


def evaluate(model, x, y) -> dict:
    model.eval()
    with torch.no_grad():
        pred = model(x).argmax(1)
    k = len(LABELS)
    cm = [[int(((y == a) & (pred == b)).sum()) for b in range(k)] for a in range(k)]
    per_class = {}
    for c, name in enumerate(LABELS):
        tp = cm[c][c]
        fp = sum(cm[r][c] for r in range(k)) - tp
        fn = sum(cm[c]) - tp
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        per_class[name] = {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3) if p + r else 0.0}
    return {"accuracy": round(float((pred == y).float().mean()), 3), "perClass": per_class, "confusionMatrix": cm}


def main():
    torch.manual_seed(7)
    train_rows, test_rows = generate(600, test=False, seed=1), generate(200, test=True, seed=2)
    xtr, ytr = tensors(train_rows)
    xte, yte = tensors(test_rows)

    model = Classifier()
    opt = torch.optim.Adam(model.parameters(), lr=1e-3, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()
    for _ in range(20):
        model.train()
        for i in torch.randperm(len(xtr)).split(64):
            opt.zero_grad()
            loss_fn(model(xtr[i]), ytr[i]).backward()
            opt.step()

    metrics = {
        "trainedOn": str(date.today()),
        "trainSamples": len(train_rows),
        "testSamples": len(test_rows),
        "testSet": "held-out templates never seen in training (synthetic data)",
        "labels": LABELS,
        **evaluate(model, xte, yte),
    }
    os.makedirs("model", exist_ok=True)
    torch.save(model.state_dict(), "model/model.pt")
    with open("model/metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)
    print(json.dumps({k: metrics[k] for k in ("accuracy", "perClass")}, indent=1))


if __name__ == "__main__":
    main()
