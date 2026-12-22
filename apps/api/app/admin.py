import secrets
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from pydantic import Field

from .cases import retry_job
from .db import available, cfg, engine, js, number, one, rows, scalar, sql
from .models import registry
from .security import Body, Problem, admin, hashed, page


def authorize(r: Request):
    admin(r)


router = APIRouter(prefix="/admin", dependencies=[Depends(authorize)])


async def record(db, r, action, target="", reason=""):
    await sql(
        db,
        "insert into audit(actor,action,target,reason) values(:u,:a,:t,:r)",
        u=str(r.state.uid),
        a=action,
        t=str(target),
        r=reason,
    )


@router.get("/overview")
async def overview():
    async with engine.connect() as db:
        summary = {}
        for n in [1, 7]:
            summary[str(n)] = await one(
                db,
                f"""select count(*) trials,avg(cast(status='complete' as int)) completed_rate,avg(cast(status='failed' as int)) failure_rate,percentile_cont(.5) within group(order by duration_ms) median_ms,
            (select coalesce(sum(cast(result->>'tokens' as int)),0) from narrations where created_at>now()-interval '{n} days') tokens from trials where created_at>now()-interval '{n} days'""",
            )
        summary["hourly"] = await rows(
            db,
            """select h,count(t.id) n from generate_series(date_trunc('hour',now())-interval '47 hours',date_trunc('hour',now()),interval '1 hour') h left join trials t on date_trunc('hour',t.created_at)=h group by h order by h""",
        )
        summary["failures"] = await rows(
            db,
            "select id,error,created_at from trials where status='failed' order by created_at desc limit 10",
        )
        summary["psi"] = await scalar(db, "select value from settings where key='psi'")
    return summary


@router.get("/models")
async def models():
    return {"items": await registry(True)}


async def comparison(db, id):
    data = await rows(db, "select * from models order by name for update")
    a = next((x for x in data if x["stage"] == "production"), None)
    b = next((x for x in data if x["id"] == id), None)
    if not a or not b:
        raise Problem("not_found")
    x, y = a["card"]["metrics"], b["card"]["metrics"]
    return {
        "current": x,
        "candidate": y,
        "old": str(a["id"]),
        "eligible": b["stage"] == "staging"
        and y["roc_auc"]["value"] >= x["roc_auc"]["value"] - 0.01
        and y["ece"]["value"] <= 0.05
        and available(b),
    }


@router.get("/models/{id}/promotion-preview")
async def preview(id: UUID, r: Request):
    async with engine.begin() as db:
        x = await comparison(db, id)
    token = secrets.token_urlsafe(32)
    await r.app.state.redis.setex(
        "promote:" + hashed(token), 300, hashed([r.state.uid, id, x["old"]])
    )
    return dict(x, confirm_token=token)


class Confirm(Body):
    confirm_token: str


@router.post("/models/{id}/promote")
async def promote(id: UUID, b: Confirm, r: Request):
    async with engine.begin() as db:
        x = await comparison(db, id)
        token = await r.app.state.redis.getdel("promote:" + hashed(b.confirm_token))
        if not x["eligible"] or token != hashed([r.state.uid, id, x["old"]]).encode():
            raise Problem("model_unavailable")
        await sql(db, "update models set stage='archived' where stage='production'")
        name = await scalar(
            db, "update models set stage='production' where id=:id returning name", id=id
        )
        await record(db, r, "promote", id, "Metric comparison confirmed")
    await r.app.state.redis.enqueue_job("run_fairness_audit", name)
    return (await registry())[0]


@router.post("/models/{id}/archive")
async def archive(id: UUID, r: Request):
    async with engine.begin() as db:
        if not await scalar(
            db,
            "update models set stage='archived' where id=:id and stage='staging' returning name",
            id=id,
        ):
            raise Problem("model_unavailable")
        await record(db, r, "archive", id)
    return {"stage": "archived"}


@router.post("/models/{id}/fairness-audit", status_code=202)
async def audit_model(id: UUID, r: Request):
    async with engine.begin() as db:
        name = await scalar(db, "select name from models where id=:id", id=id)
        if not name:
            raise Problem("not_found")
        await record(db, r, "fairness-audit", id)
    await r.app.state.redis.enqueue_job("run_fairness_audit", name)
    return {"status": "queued"}


@router.get("/trials")
async def trials(status: str = "", stage_failed: str = "", cursor: str = "", limit: int = 24):
    async with engine.connect() as db:
        data = await rows(
            db,
            """select t.id,t.case_id,t.created_at,t.status,t.error,t.duration_ms,t.kind,
        array(select stage from stage_results where trial_id=t.id and status='failed') failures from trials t order by created_at desc""",
        )
    return page(
        [
            x
            for x in data
            if (not status or x["status"] == status)
            and (not stage_failed or stage_failed in x["failures"])
        ],
        cursor,
        limit,
    )


@router.post("/trials/{id}/retry", status_code=202)
async def retry(id: UUID, r: Request):
    return await retry_job(r, id)


@router.get("/cases")
async def cases(q: str = "", cursor: str = "", limit: int = 24):
    async with engine.connect() as db:
        data = await rows(
            db,
            """select c.id,c.serial_no,c.status,c.is_hidden,c.created_at,s.settings->>'public' visibility,array(select cast(id as text) from trials where case_id=c.id) ids from cases c left join shares s on c.id=s.case_id order by c.created_at desc""",
        )
    return page(
        [
            dict(x, number=number(x["serial_no"]))
            for x in data
            if q.upper() in number(x["serial_no"]) or q in x["ids"]
        ],
        cursor,
        limit,
    )


class Reason(Body):
    reason: Literal["abuse", "privacy", "other"]
    note: str | None = Field(None, max_length=240)


@router.post("/cases/{id}/{action}")
async def moderate(id: UUID, action: Literal["hide", "unhide"], r: Request, b: Reason):
    async with engine.begin() as db:
        if not await scalar(
            db, "update cases set is_hidden=:h where id=:id returning id", h=action == "hide", id=id
        ):
            raise Problem("not_found")
        await record(db, r, action, id, b.reason)
    return {"is_hidden": action == "hide"}


@router.get("/audit")
async def audit(cursor: str = "", limit: int = 24):
    async with engine.connect() as db:
        return page(await rows(db, "select * from audit order by id desc"), cursor, limit)


class Block(Body):
    session_id_hash: str = Field(pattern="^[0-9a-f]{64}$")
    reason: str = Field(min_length=1, max_length=120)
    expires_at: str | None = None
    quota: int | None = Field(None, ge=1, le=500)


@router.get("/abuse")
async def abuse(q: str = ""):
    async with engine.connect() as db:
        return {
            "items": await rows(db, "select * from blocks"),
            "sessions": await rows(
                db, "select id,expires_at from sessions where ip_hash=:ip", ip=q
            ),
        }


@router.post("/abuse/blocks")
async def block(r: Request, b: Block):
    try:
        expiry = datetime.fromisoformat(b.expires_at) if b.expires_at else None
    except ValueError:
        raise Problem("validation_failed")
    if b.quota and not expiry:
        raise Problem("validation_failed")
    async with engine.begin() as db:
        id = await scalar(
            db,
            "insert into blocks(session_id_hash,reason,expires_at,quota) values(:h,:r,:e,:q) returning id",
            h=b.session_id_hash,
            r=b.reason,
            e=expiry,
            q=b.quota,
        )
        await record(db, r, "block", id, b.reason)
    return {"id": id}


@router.delete("/abuse/blocks/{id}", status_code=204)
async def unblock(id: UUID, r: Request):
    async with engine.begin() as db:
        await sql(db, "delete from blocks where id=:id", id=id)
        await record(db, r, "unblock", id)


@router.get("/config")
async def config(r: Request):
    return r.state.flags


class Config(Body):
    narration_enabled: bool | None = None
    appeals_enabled: bool | None = None
    hall_enabled: bool | None = None
    trials_per_hour: int | None = Field(None, ge=1, le=500)
    appeals_per_hour: int | None = Field(None, ge=1, le=500)


class Maintenance(Body):
    enabled: bool
    message_key: str = Field(max_length=120)


async def change(r, data):
    if data.get("narration_enabled") and not cfg.anthropic_api_key:
        raise Problem(
            "validation_failed", {"narration_enabled": "Configure the narration provider first."}
        )
    async with engine.begin() as db:
        v = await scalar(
            db,
            "update settings set value=value || cast(:v as jsonb) where key='flags' returning value",
            v=js(data),
        )
        await record(db, r, "config", js(data))
    return v


@router.patch("/config")
async def patch(r: Request, b: Config):
    return await change(r, b.model_dump(exclude_none=True))


@router.post("/maintenance")
async def maintenance(r: Request, b: Maintenance):
    return await change(r, {"maintenance": b.enabled, "message_key": b.message_key})
