import hashlib
import json
from datetime import UTC, datetime
from importlib.metadata import version

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression

from .preprocess import Preprocess, calibrated
from .schema import ART, DATA, cats, dump, names, read, rules, schema_hash


def reference(df):
    result = {}
    for k in names:
        x = df[k]
        if k in cats:
            result[k] = {"counts": [int((x == v).sum()) for v in cats[k]], "bins": cats[k]}
        else:
            counts, bins = np.histogram(x, bins=20)
            result[k] = {
                "low": x.quantile(0.05),
                "high": x.quantile(0.95),
                "mad": (x - x.median()).abs().median(),
                "counts": counts.tolist(),
                "bins": bins.tolist(),
            }
    return result


def train(aware):
    name = "exhibit-a-" + ("aware" if aware else "unaware")
    cfg = read("model")
    path = ART / name / cfg["version"]
    boot = path / "bootstrap_models"
    boot.mkdir(exist_ok=True, parents=True)
    df = pd.read_parquet(DATA / "loans.parquet")
    tr = df[df.split == "train"]
    val = df[df.split == "val"]
    pre = Preprocess(tr, aware)
    X, y = pre.transform(tr), tr.approved.to_numpy()
    V, t = pre.transform(val), val.approved.to_numpy()

    def fit(ix):
        d = lgb.Dataset(
            X[ix], label=y[ix], categorical_feature=[i for i, k in enumerate(pre.keys) if k in cats]
        )
        return lgb.train(
            cfg["params"],
            d,
            num_boost_round=cfg["n_estimators"],
            valid_sets=[lgb.Dataset(V, label=t, reference=d)],
            callbacks=[lgb.early_stopping(cfg["patience"], verbose=False)],
        )

    rng = np.random.default_rng(42)
    model = fit(slice(None))
    model.save_model(str(path / "model.txt"))
    raw = model.predict(V, num_threads=2)
    opts = [
        IsotonicRegression(out_of_bounds="clip").fit(raw, t),
        LogisticRegression().fit(raw[:, None], t),
    ]
    cal = min(opts, key=lambda c: np.mean((calibrated(c, raw) - t) ** 2))
    joblib.dump(cal, path / "calibrator.joblib")
    joblib.dump(pre, path / "preprocess.joblib")
    (path / "feature_schema_hash.txt").write_text(schema_hash)
    for key, n in [("shap_background", 200), ("lime_training_sample", 2000)]:
        tr[names].sample(n, random_state=42).to_parquet(path / (key + ".parquet"), index=False)
    dump(path / "reference_distribution.json", reference(tr))
    dump(
        path / "metadata.json",
        {
            "name": name,
            "version": cfg["version"],
            "created_at": datetime.now(UTC).isoformat(),
            "threshold": cfg["threshold"],
            "calibration": type(cal).__name__,
            "schema_hash": schema_hash,
            "training_data": json.loads((DATA / "generator_manifest.json").read_text()),
            "explainers": {k: version(k) for k in ["shap", "lime", "dice-ml", "lightgbm"]},
            "agreement_version": rules["agreement_version"],
            "features": pre.keys,
        },
    )
    for i in range(cfg["bootstrap"]):
        fit(rng.integers(len(y), size=len(y))).save_model(str(boot / f"{i:02}.txt"))
        if i % 5 == 4:
            print(name, i + 1, flush=True)
    dump(
        path / "checksums.json",
        {
            x.relative_to(path).as_posix(): hashlib.sha256(x.read_bytes()).hexdigest()
            for x in path.rglob("*")
            if x.is_file()
            and x.name
            not in [
                "checksums.json",
                "metrics.json",
                "fairness_report.json",
                "global_shap.json",
                "reliability.json",
                "card.json",
            ]
        },
    )


if __name__ == "__main__":
    train(True)
    train(False)
