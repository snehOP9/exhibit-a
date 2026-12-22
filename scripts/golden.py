"""Exercise 30 synthetic test profiles, spread across the model's score range."""

import argparse
import json

import numpy as np
from exhibit_ml.counterfactual import prosecution
from exhibit_ml.explain import defense
from exhibit_ml.fairness import expert
from exhibit_ml.loader import get, load
from exhibit_ml.schema import ROOT, dump, errors, implausible, names
from exhibit_ml.verdict import judge

fixture = ROOT / "tests/golden/profiles.json"


def sample(model):
    rows = model.test[names].to_dict("records")
    valid = [
        i for i in np.argsort(model.scores) if not errors(rows[i]) and not implausible(rows[i])
    ]
    if len(valid) < 30:
        raise ValueError("Not enough plausible profiles")
    return [rows[valid[i]] for i in np.linspace(0, len(valid) - 1, 30, dtype=int)]


def run(model, profile):
    ruling = model.ruling(profile)
    evidence = {
        "ruling": ruling,
        "prosecution": prosecution(model, profile, ruling),
        "defense": defense(model, profile),
        "expert": expert(model, profile, ruling),
    }
    verdict = judge(evidence)
    return {
        "profile": profile,
        "model": ruling["model_version"],
        "decision": ruling["decision"],
        "probability": round(ruling["probability"], 6),
        "uncertain": ruling["uncertain"],
        "recourse": evidence["prosecution"]["realistic_count"],
        "credibility": evidence["defense"]["credibility"],
        "audit": evidence["expert"]["fairness_status"],
        "flip": bool(evidence["expert"]["flip_changed"]),
        "verdict": verdict["verdict"],
        "rule": verdict["reasons"][0],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--update", action="store_true", help="Replace the expected records")
    args = parser.parse_args()
    model = load("exhibit-a-aware")
    expected = [] if args.update else get(fixture)
    profiles = sample(model) if args.update else [row["profile"] for row in expected]
    if len(profiles) != 30:
        raise ValueError("Expected 30 profiles")
    records = []
    for number, profile in enumerate(profiles, 1):
        record = run(model, profile)
        print(number, json.dumps(record, default=lambda x: x.item()), flush=True)
        records.append(record)
        if not args.update and record != expected[number - 1]:
            raise ValueError(f"Evidence changed for profile {number}")
    if args.update:
        dump(fixture, records)
