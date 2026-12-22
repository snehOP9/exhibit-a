import itertools
import json

import pytest
from exhibit_ml.counterfactual import prosecution
from exhibit_ml.explain import agreement, defense
from exhibit_ml.fairness import expert
from exhibit_ml.loader import load
from exhibit_ml.schema import ROOT, actions, implausible, spec
from exhibit_ml.verdict import decide


def test_order():
    for s, f, u, m, d, e, r in itertools.product([False, True], repeat=7):
        n = (
            1
            if s
            else 2
            if f
            else 3
            if u
            else 4
            if m and d
            else 5
            if m
            else 6
            if e and d
            else 7
            if e
            else 8
            if d
            else 9
        )
        x = decide({"S": s, "F": f, "U": u, "M": m, "D": d, "E": e, "R": r})
        assert x["reasons"] == ["V" + str(n)]
        assert x["verdict"] == (
            "OVERTURNED" if n in [2, 5] else "UPHELD" if n == 9 else "INCONCLUSIVE"
        )
    for bits, n in json.loads((ROOT / "tests/golden/verdicts.json").read_text()):
        assert decide({k: k in bits for k in "SFUMDER"})["reasons"] == ["V" + n]


def test_signs():
    assert agreement({}, {"age": 1}) is None
    assert agreement({"age": 1, "sex": -1, "group": 0}, {"age": -1, "sex": -1, "group": 0}) == 1 / 3


@pytest.mark.parametrize("variant", ["aware", "unaware"])
def test_real(variant):
    m = load("exhibit-a-" + variant)
    p = {k: v["default"] for k, v in spec.items()}
    assert not implausible(p)
    r = m.ruling(p)
    cf = prosecution(m, p, r)
    for path in cf["counterfactuals"]:
        assert all(x["feature"] in actions for x in path["changes"])
        assert m.decide(path["probability"]) != r["decision"]
    d = defense(m, p)["shap"]
    assert d["base"] + sum(c["contribution"] for c in d["contributions"]) + d[
        "other"
    ] == pytest.approx(d["final"])
    e = expert(m, p, r)
    assert e["comparison"]["size"] == 400
    if variant == "unaware":
        assert not e["flip_changed"]
