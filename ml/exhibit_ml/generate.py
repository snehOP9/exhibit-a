import os

import numpy as np
import pandas as pd
from scipy.optimize import brentq
from scipy.special import expit
from sklearn.model_selection import train_test_split

from .schema import DATA, cats, digest, dump, implausible, names, read


def generate(c):
    seed, n = c["seed"], c["n_rows"]
    r = np.random.default_rng(seed)

    def cat(k, p):
        return r.choice(cats[k][: len(p)], n, p=p)

    age = r.normal(38, 11, n).clip(18, 80).round().astype(int)
    sex = cat("sex", [0.48, 0.48, 0.04])
    group = cat("group", c["group"])
    regions = np.tile(c["region"], (n, 1))
    regions[:, 0] += 0.1 * (group == "G1") - 0.1 * (group == "G3")
    region = np.array(cats["region"])[
        (regions.cumsum(axis=1) < (r.random(n) * regions.sum(axis=1))[:, None]).sum(axis=1)
    ]
    edu = r.normal(14, 2.5, n).clip(8, 20).round().astype(int)
    work = cat("employment_type", [0.62, 0.22, 0.12, 0.04])
    emp = r.exponential(6, n).clip(0, 40).round(1) * (work != "unemployed")

    def factors(k, x, vals):
        return pd.Series(x).map(dict(zip(cats[k], vals))).to_numpy()

    income = (
        (
            r.lognormal(np.log(600000), np.log(3) / 1.644854, n)
            * factors("employment_type", work, [1, 1.1, 0.85, 0])
            * np.exp(0.04 * (edu - 14))
        )
        .clip(50000, 3000000)
        .round(-3)
        .astype(int)
    )
    debt = (income * r.beta(2, 5, n) * 1.2).clip(0, 2000000).round(-3).astype(int)
    history = np.minimum(age - 18, r.exponential(8, n)).clip(0, 50).round(1)
    accounts = r.poisson(2 + 0.05 * history).clip(0, 30)
    late = r.poisson(0.4 + 0.5 * debt / income).clip(0, 12)
    purpose = cat("loan_purpose", [0.25, 0.2, 0.15, 0.15, 0.25])
    term = np.where(
        purpose == "home",
        cat("loan_term_months", [0.05, 0.15, 0.3, 0.325, 0.175]),
        cat("loan_term_months", [0.1, 0.25, 0.3, 0.25, 0.1]),
    )
    amount = (
        (income * r.uniform(0.5, 6, n) * factors("loan_purpose", purpose, [2.5, 1, 0.8, 1.2, 0.4]))
        .round(-4)
        .clip(10000, 5000000)
        .astype(int)
    )
    b = c["beta"]
    g3 = group == "G3"
    target = g3 & (region == "south")
    z = (
        b["intercept"]
        + b["income"] * np.log(income)
        - b["debt"] * debt / income
        - b["late"] * late
        - b["amount"] * np.log(amount / income)
        + b["hist"] * history
        + b["emp"] * np.minimum(emp, 15)
        + b["edu"] * (edu - 14)
        + b["term"] * (term / 12 - 3)
        - c["delta"] * target
        + r.normal(0, 0.4, n)
    )
    offset = brentq(lambda x: expit(z + x).mean() - c["target"], -100, 100)
    p = expit(z + offset)
    y = r.binomial(1, p)
    df = pd.DataFrame(
        dict(
            zip(
                names,
                [
                    age,
                    sex,
                    group,
                    region,
                    edu,
                    work,
                    emp,
                    income,
                    debt,
                    history,
                    accounts,
                    late,
                    amount,
                    term,
                    purpose,
                ],
            )
        )
    )
    invalid = sum(bool(implausible(x)) for x in df.to_dict("records"))
    df["approved"] = y
    df["latent_p"] = p
    df["split"] = "train"
    _, rest = train_test_split(df.index, test_size=0.3, stratify=y, random_state=seed)
    val, test = train_test_split(rest, test_size=0.5, stratify=y[rest], random_state=seed)
    df.loc[val, "split"] = "val"
    df.loc[test, "split"] = "test"
    return df, {
        "seed": seed,
        "config_hash": digest(c),
        "git_sha": os.getenv("VERSION", "local"),
        "rows": df.split.value_counts().to_dict(),
        "effective_intercept": b["intercept"] + offset,
        "class_ratio": y.mean(),
        "group_rates": df.groupby("group").approved.mean().to_dict(),
        "injected_gap": y[g3 & ~target].mean() - y[target].mean(),
        "implausible": invalid,
        "handling": "Retained for training and evaluation only. Intake checks apply separately.",
    }


if __name__ == "__main__":
    DATA.mkdir(exist_ok=True, parents=True)
    df, m = generate(read("generator"))
    df.to_parquet(DATA / "loans.parquet", index=False)
    dump(DATA / "generator_manifest.json", m)
    print(m)
