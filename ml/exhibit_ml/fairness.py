import numpy as np
import pandas as pd

from .schema import actions, cats, implausible, rules

bands = {"18–29": 24, "30–39": 34, "40–49": 44, "50–64": 57, "65–80": 72}


def band(age):
    return list(bands)[np.searchsorted([29, 39, 49, 64], age)]


def encode(x):
    v = x[actions].copy()
    for k in actions:
        if k in cats:
            v[k] = v[k].map({v: i for i, v in enumerate(cats[k])})
    return v.to_numpy(float)


def interval(a):
    v = a[np.isfinite(a)]
    return np.percentile(v, [2.5, 97.5]).tolist() if len(v) else None


def audit(df, decision):
    reports = []
    rng = np.random.default_rng(42)
    y = df.approved.to_numpy().astype(bool)
    for attr, values in [("age_band", df.age.map(band)), ("sex", df.sex), ("group", df.group)]:
        groups = []
        rates = []
        tprs = []
        small = []
        for key in bands if attr == "age_band" else cats[attr]:
            ix = values.to_numpy() == key
            n = int(ix.sum())
            a, b = y[ix], decision[ix]
            g = {
                "name": key,
                "n": n,
                "positives": int(a.sum()),
                "selection_rate": None,
                "tpr": None,
                "interval": None,
            }
            groups.append(g)
            if n < rules["minimum"]:
                small.append(key)
                continue
            # Resample the empirical 2 x 2 contingency table within each stratum.
            counts = np.bincount(2 * a + b, minlength=4)
            boot = np.vstack([counts, rng.multinomial(n, counts / n, rules["resamples"])])
            r = (boot[:, 1] + boot[:, 3]) / n
            rates.append(r)
            g.update(selection_rate=r[0], interval=interval(r[1:]))
            if a.sum() >= 2:
                with np.errstate(invalid="ignore"):
                    t = boot[:, 3] / (boot[:, 2] + boot[:, 3])
                g.update(tpr=t[0], tpr_interval=interval(t[1:]))
                tprs.append(t)
        res = {
            "attribute": attr,
            "groups": groups,
            "insufficient_groups": small,
            "dpd": None,
            "dpd_interval": None,
            "di_ratio": None,
            "eod": None,
            "status": "Insufficient data",
            "material": False,
        }
        if len(rates) >= 2:
            dp = np.ptp(rates, axis=0)
            ci = interval(dp[1:])
            with np.errstate(invalid="ignore"):
                di = np.min(rates, axis=0) / np.max(rates, axis=0)
            gap = bool(dp[0] >= rules["material"] and ci[0] > 0)
            res.update(
                dpd=dp[0],
                dpd_interval=ci,
                di_ratio=di[0] if np.isfinite(di[0]) else None,
                di_interval=interval(di[1:]),
                four_fifths=bool(di[0] < rules["ratio"]),
                material=gap,
                status="Gap flagged" if gap else "Within tolerance",
            )
            if len(tprs) >= 2:
                e = np.ptp(tprs, axis=0)
                res.update(eod=e[0], eod_interval=interval(e[1:]))
        reports.append(res)
    gap = any(x["material"] for x in reports)
    return {
        "groups": reports,
        "material_gap": gap,
        "fairness_status": "Gap flagged"
        if gap
        else "Insufficient data"
        if all(x["dpd"] is None for x in reports)
        else "Within tolerance",
    }


def expert(m, p, r):
    flips = []
    for k in ["age", "sex", "group"]:
        age = k == "age"
        old = band(p[k]) if age else p[k]
        keys = [a for a in (bands if age else cats[k]) if a != old]
        variants = [dict(p, **{k: bands[a] if age else a}) for a in keys]
        scores = m.predict(pd.DataFrame(variants))
        tests = [
            {
                "value": a,
                "decision": m.decide(prob),
                "probability_delta": prob - r["probability"],
                "out_of_plausibility": bool(implausible(v)),
            }
            for a, v, prob in zip(keys, variants, scores)
        ]
        delta = max(abs(t["probability_delta"]) for t in tests)
        flips.append(
            {
                "attribute": "age_band" if age else k,
                "original": old,
                "tested": tests,
                "changed": any(t["decision"] != r["decision"] for t in tests),
                "max_probability_delta": delta,
                "sensitivity": bool(delta > rules["sensitivity"]),
            }
        )
    distances = np.linalg.norm((encode(pd.DataFrame([p])) - m.test_enc) / m.scale, axis=1)
    idx = np.argsort(distances, kind="stable")[: rules["k"]]
    med = float(np.median(distances[idx]))
    return dict(
        flip=flips,
        flip_changed=any(x["changed"] for x in flips),
        comparison={
            "size": len(idx),
            "median_distance": med,
            "max_distance": distances[idx].max(),
            "unusual": med > m.distance90,
        },
        **audit(m.test.iloc[idx], m.scores[idx] >= m.threshold),
    )
