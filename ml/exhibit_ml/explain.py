import numpy as np
import pandas as pd
from lime.lime_tabular import LimeTabularExplainer
from scipy.special import expit

from .schema import cats, names, rules


def prepare(m):
    if hasattr(m, "lime"):
        return

    def sample(k):
        return m.pre.transform(pd.read_parquet(m.path / (k + ".parquet")))

    # Native categorical splits require LightGBM's path-dependent TreeSHAP.
    # Avoid allocating a second explainer whose result would be discarded.
    importance = m.booster.feature_importance()
    m.shap = None
    if not any(importance[i] for i, k in enumerate(m.pre.keys) if k in cats):
        import shap

        m.shap = shap.TreeExplainer(
            m.booster,
            data=shap.maskers.Independent(sample("shap_background"), max_samples=200),
            model_output="raw",
        )
    m.lime = LimeTabularExplainer(
        sample("lime_training_sample"),
        feature_names=m.pre.keys + [k + "_missing" for k in m.pre.keys],
        categorical_features=[i for i, k in enumerate(m.pre.keys) if k in cats],
        discretize_continuous=False,
        random_state=42,
    )


def ranked(x):
    return sorted(x, key=lambda k: (-abs(x[k]), names.index(k)))


def agreement(a, b):
    if not a or not b:
        return None
    x, y = set(ranked(a)[:5]), set(ranked(b)[:5])
    return sum(bool(a[k] * b[k] > 0) for k in x & y) / max(len(x), len(y))


def defense(m, p):
    prepare(m)
    x = m.pre.transform(pd.DataFrame([p]))
    raw = float(m.booster.predict(x, raw_score=True, num_threads=1)[0])
    if m.shap is not None:
        out = m.shap(x, check_additivity=False)
        base = float(out.base_values[0])
        values = out.values[0]
        method = "interventional"
    if m.shap is None or not np.isclose(base + values.sum(), raw, atol=1e-5):
        native = m.booster.predict(x, pred_contrib=True, num_threads=1)[0]
        values, base = native[:-1], float(native[-1])
        method = "tree_path_dependent"
    a = dict(zip(m.pre.keys, values.tolist()))
    top = ranked(a)

    def predict(X):
        prob = m.infer(X)
        return np.column_stack((1 - prob, prob))

    m.lime.random_state.seed(42)
    result = m.lime.explain_instance(x[0], predict, num_samples=2000, num_features=8)
    b = {m.pre.keys[i]: float(w) for i, w in result.local_exp[1] if i < len(m.pre.keys)}
    score = agreement(a, b)
    return {
        "shap": {
            "method": method,
            "base": base,
            "final": raw,
            "base_uncalibrated": float(expit(base)),
            "final_uncalibrated": float(expit(raw)),
            "contributions": [{"feature": k, "value": p[k], "contribution": a[k]} for k in top[:5]],
            "other": sum(a[k] for k in top[5:]),
        },
        "lime": {"weights": [{"feature": k, "weight": b[k]} for k in ranked(b)]},
        "agreement": score,
        "credibility": "high"
        if (score or 0) >= rules["high"]
        else "moderate"
        if (score or 0) >= rules["moderate"]
        else "low",
        "agreement_version": rules["agreement_version"],
    }
