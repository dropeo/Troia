"""Turns a raw HTTP request line into a fixed-size feature vector.

Normalisation undoes the evasions attackers use (URL-encoding twice, '+', upper case), then the text is
cut into character 3-grams and each 3-gram is hashed into one of DIM buckets ("hashing trick"):
no vocabulary to store, and unseen strings still map somewhere.
"""
import hashlib
from urllib.parse import unquote_plus

DIM = 2048
N = 3


def normalise(text: str) -> str:
    for _ in range(2):  # double-encoded payloads (%252e%252e) need two passes
        text = unquote_plus(text)
    return text.lower().strip()


def ngrams(text: str) -> list[str]:
    t = f" {normalise(text)} "
    return [t[i:i + N] for i in range(len(t) - N + 1)]


def bucket(gram: str) -> int:
    # md5 for a stable hash across processes (Python's hash() is randomised per run)
    return int.from_bytes(hashlib.md5(gram.encode()).digest()[:4], "little") % DIM


def vectorise(text: str) -> list[float]:
    v = [0.0] * DIM
    for g in ngrams(text):
        v[bucket(g)] += 1.0
    norm = sum(x * x for x in v) ** 0.5 or 1.0
    return [x / norm for x in v]
