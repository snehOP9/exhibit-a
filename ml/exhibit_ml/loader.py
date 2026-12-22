import hashlib
import json
from functools import lru_cache
from importlib.metadata import version

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd

from .fairness import encode
from .preprocess import calibrated
from .schema import ART, DATA, read, schema_hash


def get(path):
    return json.loads(path.read_text(encoding="utf8"))


@lru_cache
def dataset():
    df = pd.read_parquet(DATA / "loans.parquet")
    return df[df.split == "train"], df[df.split == "test"].reset_index(drop=True)


def verify(path):
    sums = get(path / "checksums.json")
    if (path / "feature_schema_hash.txt").read_text() != schema_hash:
        raise ValueError("schema mismatch")
    for k, h in sums.items():
        if hashlib.sha256((path / k).read_bytes()).hexdigest() != h:
            raise ValueError("checksum mismatch")
    meta = get(path / "metadata.json")
    if any(version(k) != v for k, v in meta["explainers"].items()):
        raise ValueError("explainer mismatch")
    return meta


class Model:
    def __init__(self, name):
        self.path = path = ART / name / read("model")["version"]
        self.meta = verify(path)
        self.threshold = self.meta["threshold"]
        self.pre = joblib.load(path / "preprocess.joblib")
        self.cal = joblib.load(path / "calibrator.joblib")
        self.booster = lgb.Booster(model_file=str(path / "model.txt"))
        self.boot = [
            lgb.Booster(model_file=str(x))
            for x in sorted((path / "bootstrap_models").glob("*.txt"))
        ]
        if len(self.boot) != read("model")["bootstrap"]:
            raise ValueError("bootstrap count")
        self.ref = get(path / "reference_distribution.json")
        self.train, self.test = dataset()
        self.scores = self.predict(self.test)
        self.test_enc = encode(self.test)
        self.scale = encode(self.train).std(axis=0)
        self.scale[self.scale == 0] = 1
        if (path / "card.json").exists():
            self.distance90 = get(path / "card.json")["distance90"]

    def infer(self, x, model=None):
        return calibrated(self.cal, (model or self.booster).predict(x, num_threads=1))

    def predict(self, x):
        return self.infer(self.pre.transform(x))

    def decide(self, p):
        return "approved" if p >= self.threshold else "declined"

    def ruling(self, p):
        x = self.pre.transform(pd.DataFrame([p]))
        prob = float(self.infer(x)[0])
        lo, hi = np.percentile([self.infer(x, b)[0] for b in self.boot], [5, 95]).tolist()
        return {
            "decision": self.decide(prob),
            "probability": prob,
            "threshold": self.threshold,
            "interval_low": lo,
            "interval_high": hi,
            "uncertain": lo <= self.threshold <= hi,
            "model_name": self.meta["name"],
            "model_version": self.meta["version"],
            "schema_hash": schema_hash,
            "unseen_category": p["sex"] == "prefer_not_to_say",
        }


load = lru_cache(maxsize=2)(Model)
