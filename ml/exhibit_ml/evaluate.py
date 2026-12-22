import os

import mlflow
import numpy as np
from sklearn.metrics import roc_auc_score
from sklearn.neighbors import NearestNeighbors

from .fairness import audit, encode, interval
from .loader import load
from .schema import ROOT, dump, rules


def metrics(y, p, t):
    b = np.minimum((p * 10).astype(int), 9)
    counts = np.bincount(b, minlength=10)
    pred = np.bincount(b, weights=p, minlength=10)
    obs = np.bincount(b, weights=y, minlength=10)
    bins = [
        {
            "n": int(n),
            "predicted": pred[i] / n if n else None,
            "observed": obs[i] / n if n else None,
        }
        for i, n in enumerate(counts)
    ]
    a = p >= t
    tp = np.sum(a * y)
    q = np.clip(p, 1e-15, 1 - 1e-15)
    return {
        "roc_auc": roc_auc_score(y, p),
        "accuracy": (a == y).mean(),
        "precision": tp / max(1, a.sum()),
        "recall": tp / max(1, y.sum()),
        "f1": 2 * tp / max(1, a.sum() + y.sum()),
        "log_loss": -np.mean(y * np.log(q) + (1 - y) * np.log(1 - q)),
        "brier": np.mean((p - y) ** 2),
        "ece": np.abs(obs - pred).sum() / len(y),
    }, bins


def evaluate(name):
    m = load(name)
    path = m.path
    y = m.test.approved.to_numpy()
    vals, bins = metrics(y, m.scores, m.threshold)
    rng = np.random.default_rng(42)
    samples = [
        metrics(y[ix], m.scores[ix], m.threshold)[0]
        for ix in rng.integers(len(y), size=(rules["resamples"], len(y)))
    ]
    report = {
        k: {"value": v, "interval": interval(np.array([x[k] for x in samples]))}
        for k, v in vals.items()
    }
    fair = audit(m.test, m.scores >= m.threshold)
    dump(path / "metrics.json", report)
    dump(path / "fairness_report.json", fair)
    dump(path / "reliability.json", bins)
    X = m.pre.transform(m.test.sample(2000, random_state=42))
    contributions = m.booster.predict(X, pred_contrib=True, num_threads=3)[:, : len(m.pre.keys)]
    dump(path / "global_shap.json", dict(zip(m.pre.keys, np.abs(contributions).mean(axis=0))))
    tr = encode(m.train) / m.scale
    distances = (
        NearestNeighbors(n_neighbors=1, algorithm="kd_tree", n_jobs=2).fit(tr).kneighbors()[0]
    )
    mlflow.set_tracking_uri(
        os.getenv("MLFLOW_TRACKING_URI", "sqlite:///" + (ROOT / "mlflow.db").as_posix())
    )
    mlflow.set_experiment("EXHIBIT A")
    with mlflow.start_run(run_name=name) as run:
        mlflow.log_metrics(vals)
        mlflow.log_params({"schema": m.meta["schema_hash"], "seed": 42})
        mlflow.log_artifacts(str(path))
        card = dict(
            m.meta,
            metrics=report,
            fairness_status=fair["fairness_status"],
            distance90=float(np.percentile(distances, 90)),
            mlflow_run_id=run.info.run_id,
            intended_use="Educational demonstration of explanation and audit methods on synthetic data.",
            out_of_scope_use="Any real lending or other real decision. Any use on real personal data.",
            known_failure_modes=[
                "Proxy reliance through region",
                "Group interaction in training labels",
                "Large loans relative to income",
                "Sparse G3 data in the South",
            ],
            limitations=[
                "Prefer not to say is absent from training.",
                "Synthetic observations cannot establish real-world fairness.",
                "Prediction spread is not an individual guarantee.",
            ],
        )
        dump(path / "card.json", card)
        mlflow.log_artifact(str(path / "card.json"))
        print(name, vals, flush=True)


if __name__ == "__main__":
    for name in ["exhibit-a-aware", "exhibit-a-unaware"]:
        evaluate(name)
