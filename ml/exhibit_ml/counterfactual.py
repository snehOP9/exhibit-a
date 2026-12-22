import dice_ml
import numpy as np
import pandas as pd

from .schema import actions, cats, errors, implausible, names, spec


class Predictor:
    def __init__(self, m):
        self.m = m

    def predict_proba(self, x):
        df = x.copy()
        df["loan_term_months"] = df.loan_term_months.astype(int)
        scores = self.m.predict(df)
        return np.column_stack([1 - scores, scores])

    def predict(self, x):
        return (self.predict_proba(x)[:, 1] >= self.m.threshold).astype(int)


def prosecution(m, p, r):
    if not hasattr(m, "dice"):
        df = m.train[names + ["approved"]].copy()
        df["loan_term_months"] = df.loan_term_months.astype(str)
        data = dice_ml.Data(
            dataframe=df,
            continuous_features=[k for k in names if k not in cats],
            outcome_name="approved",
        )
        m.dice = dice_ml.Dice(
            data, dice_ml.Model(model=Predictor(m), backend="sklearn"), method="random"
        )
    ranges = {k: [m.ref[k]["low"], m.ref[k]["high"]] for k in actions if k not in cats}
    ranges.update({k: [str(v) for v in cats[k]] for k in actions if k in cats})
    # Bound the entire search, including sparse candidates, to 2,000 evaluations.
    fixed = {k: p[k] for k in names if k not in actions}
    pool = m.dice.get_samples(fixed, ranges, sampling_random_seed=42, sampling_size=2000)
    rng = np.random.default_rng(42)
    candidates = []
    seen = set()
    for i, row in enumerate(pool.to_dict("records")):
        v = p.copy()
        for k in rng.choice(actions, 1 + i // 500, replace=False):
            val = row[k]
            v[str(k)] = (
                int(val)
                if spec[k]["type"] == "int" or k == "loan_term_months"
                else round(float(val), 1)
                if k not in cats
                else str(val)
            )
        key = tuple(v.values())
        if key in seen or errors(v) or implausible(v, True):
            continue
        if any(
            v[k] != p[k] and not bounds[0] <= v[k] <= bounds[1]
            for k, bounds in ranges.items()
            if k not in cats
        ):
            continue
        seen.add(key)
        candidates.append(v)
    found = []
    if candidates:
        for v, prob in zip(candidates, m.predict(pd.DataFrame(candidates))):
            if m.decide(prob) == r["decision"]:
                continue
            changes = [{"feature": k, "old": p[k], "new": v[k]} for k in actions if v[k] != p[k]]
            cost = sum(
                1 if k in cats else abs(p[k] - v[k]) / (m.ref[k]["mad"] or spec[k]["step"])
                for k in actions
                if p[k] != v[k]
            )
            found.append(
                {
                    "changes": changes,
                    "effort": float(cost),
                    "probability": float(prob),
                    "realism": "Realistic",
                }
            )
    best = sorted(found, key=lambda x: x["effort"])[:20][:3]
    return {
        "counterfactuals": best,
        "realistic_count": len(best),
        "note": "Finite search of up to 2,000 candidates.",
    }
