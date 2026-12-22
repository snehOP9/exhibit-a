import asyncio
import json
import secrets

import numpy as np
from exhibit_ml.loader import load
from exhibit_ml.schema import fields, read, schema_hash
from fastapi import APIRouter, HTTPException, Request, Response

from .db import ART, available, cfg, engine, get, js, rows, scalar
from .security import Problem, cookie

router = APIRouter()


def summary(m, admin=False):
    card = m["card"].copy()
    if not admin:
        card.pop("mlflow_run_id", None)
    return dict(
        card,
        calibration_method=card["calibration"],
        id=str(m["id"]),
        stage=m["stage"],
        metrics_summary={k: card["metrics"][k]["value"] for k in ["roc_auc", "ece", "brier"]},
    )


async def registry(admin=False):
    async with engine.connect() as db:
        items = await rows(db, "select * from models order by stage='production' desc,name")
    return [summary(x, admin) for x in items if admin or x["stage"] == "production"]


@router.get("/health")
async def health(r: Request):
    if cfg.embedded_worker and r.app.state.worker_task.done():
        raise HTTPException(503, "Worker unavailable")
    items = await registry()
    ok = await r.app.state.redis.ping()
    return {
        "status": "ok",
        "db": "ok",
        "redis": "ok" if ok else "degraded",
        "models": "ok" if items and await asyncio.to_thread(available, items[0]) else "degraded",
        "version": cfg.version,
    }


@router.get("/csrf")
async def csrf(response: Response):
    token = secrets.token_urlsafe(32)
    cookie(response, "ex_csrf", token, 1)
    return {"token": token}


@router.get("/meta")
async def meta(r: Request):
    f = r.state.flags
    return {
        "app_name": "EXHIBIT A",
        "version": cfg.version,
        "currency": "INR",
        "locales": ["en", "hi"],
        "schema_version": 1,
        "feature_flags": f,
        "limits": {
            "max_profile_fields": len(fields),
            "trials_per_hour": f["trials_per_hour"],
            "appeals_per_hour": f["appeals_per_hour"],
        },
    }


@router.get("/schema")
async def schema(r: Request, response: Response):
    tag = '"' + schema_hash + '"'
    if r.headers.get("if-none-match") == tag:
        return Response(status_code=304)
    response.headers["ETag"] = tag
    return {"fields": fields, "schema_hash": schema_hash}


@router.get("/models")
async def models(r: Request):
    all_models = await registry(True)
    return {
        "items": await registry(r.state.admin),
        "comparison": [
            {"id": m["id"], "name": m["name"], "version": m["version"]}
            for m in all_models
            if m["stage"] == "production" or m["name"] == "exhibit-a-unaware" or r.state.admin
        ],
    }


@router.get("/models/compare")
async def compare(r: Request, a: str, b: str):
    allowed = {m["id"]: m["name"] for m in (await models(r))["comparison"]}
    if a not in allowed or b not in allowed:
        raise Problem("not_found")
    redis = r.app.state.redis
    key = "pair:" + read("model")["version"] + ":" + a + ":" + b
    cached = await redis.get(key)
    if cached:
        return json.loads(cached)
    ma, mb = await asyncio.gather(*(asyncio.to_thread(load, allowed[k]) for k in [a, b]))
    p, q = ma.scores[:500], mb.scores[:500]
    x, y = p >= ma.threshold, q >= mb.threshold
    diff = np.abs(p - q)
    result = {
        "n": 500,
        "agreement": float(np.mean(x == y)),
        "matrix": [[int(((x == i) & (y == j)).sum()) for j in (0, 1)] for i in (0, 1)],
        "mean_difference": float(diff.mean()),
        "examples": [
            {"id": f"TEST-{i + 1:04d}", "a": float(p[i]), "b": float(q[i])}
            for i in np.argsort(-diff)[:5]
        ],
    }
    await redis.setex(key, 86400, js(result))
    return result


@router.get("/models/{id}")
@router.get("/models/{id}/{section}")
async def detail(r: Request, id: str, section: str = ""):
    m = next((m for m in await registry(r.state.admin) if m["id"] == id), None)
    if not m:
        raise Problem("not_found")
    if section == "card":
        return m
    path = ART / m["name"] / m["version"]
    if not await asyncio.to_thread(available, m):
        return dict(m, available=False)
    async with engine.connect() as db:
        fair = await scalar(
            db,
            "select value from settings where key=:k",
            k="audit:" + m["name"] + ":" + m["version"],
        )
    extra = {
        "calibration": get(path / "reliability.json"),
        "fairness": fair or get(path / "fairness_report.json"),
        "global-importance": get(path / "global_shap.json"),
        "reference": get(path / "reference_distribution.json"),
    }
    if section and section not in extra:
        raise Problem("not_found")
    return extra[section] if section else dict(m, available=True, **extra)
