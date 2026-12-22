from .schema import rules


def decide(inputs, config=rules):
    rule = next(r for r in config["rules"] if all(inputs[k] for k in r["when"]))
    return {
        "verdict": rule["verdict"],
        "reasons": [rule["id"]],
        "rules_fired": [{"id": rule["id"], "label_key": rule["reason"], "inputs": inputs}],
        "inputs_used": inputs,
        "meaning_key": rule["verdict"],
        "meaning": config["meaning"][rule["verdict"]],
    }


def judge(outputs, config=rules):
    r, p, d, e = [outputs.get(k) or {} for k in ("ruling", "prosecution", "defense", "expert")]
    c = p.get("realistic_count")
    insufficient = e.get("fairness_status") == "Insufficient data"
    inputs = {
        "S": not r,
        "F": e.get("flip_changed", False),
        "U": r.get("uncertain", False),
        "M": e.get("material_gap", False),
        "D": d.get("credibility", "low") == "low",
        "E": not e or insufficient,
        "R": bool(c),
    }
    notes = []
    if c is None:
        notes.append("prosecution_unavailable")
    elif not c:
        notes.append(
            "no_recourse_found" if r.get("decision") == "declined" else "no_recourse_needed"
        )
    if e.get("comparison", {}).get("unusual"):
        notes.append("applicant_unusual")
    if insufficient:
        notes.append("fairness_insufficient_data")
    if not d:
        notes.append("attribution_unavailable")
    if not e:
        notes.append("fairness_unavailable")
    return dict(decide(inputs, config), notes=notes, version=config["version"])
