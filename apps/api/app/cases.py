import asyncio
from typing import Literal
from uuid import UUID

from exhibit_ml.loader import load
from exhibit_ml.schema import actions, digest, errors, implausible, rules
from fastapi import APIRouter, Request
from pydantic import Field

from .auth import purge
from .db import available, cfg, engine, js, now, number, one, rows, scalar, sql
from .events import emit
from .security import Body, Problem, case, limit, owned, page, trial
from .workers import enqueue, finish

router = APIRouter()
Value = str | int | float


class Draft(Body):
    model_id: str | None = None
    title: str | None = Field(default=None, max_length=80)
    profile: dict[str, Value] = Field(default_factory=dict)
    step: int = Field(1, ge=1, le=5)


class Start(Body):
    kind: Literal["original", "appeal"] = "original"
    parent_trial_id: str | None = None
    changes: dict[str, Value] = Field(default_factory=dict)
    full_examination: bool = True
    model_id: str | None = None


class Preview(Body):
    profile: dict[str, Value]
    model_id: str | None = None


class Retry(Body):
    stage: Literal["expert", "prosecution", "ruling", "defense", "judge"]


def check(p, partial=False):
    if bad := errors(p, partial):
        raise Problem("validation_failed", bad)
    if not partial and (bad := implausible(p)):
        raise Problem("implausible_profile", bad)


async def model(db, r, id=None, historical=False):
    x = await one(
        db,
        "select id,name,version,stage,card->>'schema_hash' as schema_hash from models where "
        + ("cast(id as text)=:id" if id else "stage='production'"),
        id=id,
    )
    if (
        not x
        or (
            not historical
            and x["stage"] != "production"
            and not (r.state.admin and x["stage"] == "staging")
        )
        or not await asyncio.to_thread(available, x)
    ):
        raise Problem("model_unavailable")
    x["id"] = str(x["id"])
    return x


async def key(db, r, b, result=None, id=None):
    k = r.headers.get("idempotency-key")
    if not k:
        return
    if len(k) > 128:
        raise Problem("validation_failed")
    data = {"o": r.state.owner, "k": k, "h": digest([r.url.path, b.model_dump()])}
    if result:
        await sql(
            db,
            "insert into idempotency(owner,key,body,case_id,result) values(:o,:k,:h,:id,:v)",
            **data,
            id=id,
            v=js(result),
        )
        return
    await sql(db, "select pg_advisory_xact_lock(hashtext(:k))", k=data["o"] + k)
    await sql(
        db,
        "delete from idempotency where owner=:o and key=:k and created_at<now()-interval '24 hours'",
        **data,
    )
    found = await one(db, "select body,result from idempotency where owner=:o and key=:k", **data)
    if found:
        if found["body"] != data["h"]:
            raise Problem("idempotency_conflict")
        return found["result"]


@router.post("/cases/preview-ruling")
async def preview(r: Request, b: Preview):
    await limit(r, "preview", 60, 60)
    check(b.profile)
    async with engine.connect() as db:
        m = await model(db, r, b.model_id)
    return await asyncio.to_thread(lambda: load(m["name"]).ruling(b.profile))


@router.post("/cases", status_code=201)
async def create(r: Request, b: Draft):
    async with engine.begin() as db:
        if prior := await key(db, r, b):
            return prior
        await limit(r, "draft", 60)
        check(b.profile, True)
        m = await model(db, r, b.model_id)
        id = await scalar(
            db,
            "insert into cases(session_id,user_id,model_id,title,profile,step) values(:sid,:uid,:m,:t,:p,:s) returning id",
            **r.state.auth,
            m=m["id"],
            p=js(b.profile),
            t=b.title,
            s=b.step,
        )
        x = await case(db, r, id)
        await key(db, r, b, x, id)
        return x


@router.get("/cases")
async def docket(
    r: Request, status: str = "", verdict: str = "", cursor: str = "", limit: int = 24
):
    async with engine.connect() as db:
        data = await rows(
            db,
            """select c.id,c.serial_no,c.title,c.status,c.created_at,c.updated_at,c.is_hidden,c.step,s.settings,s.slug,t.id latest_trial_id,t.verdict->>'verdict' latest_verdict,t.error,t.trials_count
        from cases c left join shares s on s.case_id=c.id left join lateral (select *,count(*) over() trials_count from trials where case_id=c.id order by created_at desc limit 1)t on true where """
            + owned
            + " order by c.updated_at desc,c.id",
            **r.state.auth,
        )
    return page(
        [
            dict(x, number=number(x["serial_no"]))
            for x in data
            if (not verdict or verdict == x["latest_verdict"])
            and (not status or status == ("hidden" if x["is_hidden"] else x["status"]))
        ],
        cursor,
        limit,
    )


@router.get("/cases/{id}")
async def get_case(id: UUID, r: Request):
    async with engine.connect() as db:
        x = await case(db, r, id)
        x["trials"] = await history(db, id)
        x["latest_trial_id"] = x["trials"][-1]["id"] if x["trials"] else None
        return x


async def history(db, id):
    return await rows(
        db,
        "select id,status,kind,verdict,created_at,duration_ms,error,parent_trial_id from trials where case_id=:id order by created_at",
        id=id,
    )


@router.get("/cases/{id}/trials")
async def case_trials(id: UUID, r: Request):
    return (await get_case(id, r))["trials"]


@router.patch("/cases/{id}")
@router.post("/cases/{id}/draft/autosave")
async def update(id: UUID, r: Request, b: Draft):
    await limit(r, "autosave", 30, 60)
    async with engine.begin() as db:
        x = await case(db, r, id, True)
        if x["status"] != "draft" and b.model_fields_set - {"title"}:
            raise Problem("case_locked")
        check(b.profile, True)
        mid = (await model(db, r, b.model_id))["id"] if b.model_id else x["model_id"]
        await sql(
            db,
            "update cases set profile=:p,title=coalesce(:t,title),model_id=:m,step=:s,updated_at=now() where id=:id",
            p=js(x["profile"] | b.profile),
            t=b.title,
            m=mid,
            id=id,
            s=b.step if "step" in b.model_fields_set else x["step"],
        )
        return dict(await case(db, r, id), saved_at=now())


@router.delete("/cases/{id}", status_code=204)
async def remove(id: UUID, r: Request):
    async with engine.begin() as db:
        await case(db, r, id, True)
        await sql(db, "delete from cases where id=:id", id=id)
        await purge(db)


async def queue(db, r, c, b, retry=None):
    id = c["id"]
    await sql(db, "select pg_advisory_xact_lock(hashtext(:key))", key=str(id))
    if await scalar(
        db, "select 1 from trials where case_id=:id and status in ('queued','running')", id=id
    ):
        raise Problem("trial_in_progress")
    kind = "retry" if retry else b.kind
    parent = retry
    p = c["profile"]
    if kind == "appeal":
        if not r.state.flags["appeals_enabled"]:
            raise Problem("forbidden")
        parent = await one(
            db,
            "select * from trials where cast(id as text)=:pid and case_id=:id and status='complete'",
            pid=b.parent_trial_id,
            id=id,
        )
        if not parent:
            raise Problem("not_found")
        bad = b.changes.keys() - set(actions)
        if bad:
            raise Problem("immutable_feature", {k: "Locked for appeals." for k in bad})
        p = parent["profile"] | b.changes
        if p == parent["profile"]:
            raise Problem("validation_failed")
    elif retry:
        p = retry["profile"]
    elif c["status"] != "draft" or b.parent_trial_id or b.changes or not b.full_examination:
        raise Problem("case_locked")
    check(p)
    mid = parent["model"]["id"] if parent else str(c["model_id"])
    if parent and b.model_id and b.model_id != mid:
        raise Problem("model_unavailable")
    m = await model(db, r, b.model_id or mid, bool(parent))
    if parent and parent["model"]["version"] != m["version"]:
        raise Problem("model_unavailable")
    label = "appeals" if kind == "appeal" else "trials"
    quota = r.state.override or r.state.flags[label + "_per_hour"]
    await limit(r, label, quota)
    await limit(r, label + "_ip", quota * 5, key=r.state.ip)
    if await scalar(db, "select count(*) from jobs") >= cfg.max_active:
        raise Problem("rate_limited", retry=30)
    tid = await scalar(
        db,
        """insert into trials(case_id,kind,parent_trial_id,model,rules,profile,changes,full_examination,lang,request_id)
      values(:id,:k,:pid,:m,:rules,:p,:changes,:full,:lang,:rid) returning id""",
        id=id,
        k=kind,
        pid=parent["id"] if parent else None,
        m=js(m),
        rules=js(parent["rules"] if parent else rules),
        p=js(p),
        changes=js(b.changes),
        full=b.full_examination,
        lang="hi" if r.headers.get("x-language") == "hi" else "en",
        rid=r.state.rid,
    )
    await sql(
        db,
        "update cases set status='running',model_id=:m,updated_at=now() where id=:id",
        id=id,
        m=m["id"],
    )
    await sql(db, "insert into jobs(trial_id) values(:id)", id=tid)
    await emit(db, tid, "trial.queued", trial_kind=kind, model=m)
    await emit(db, tid, "stage.started", "intake")
    await sql(
        db,
        "insert into stage_results values(:id,'intake','done',now(),clock_timestamp(),cast(extract(epoch from clock_timestamp()-now())*1000 as int),:o,null)",
        id=tid,
        o=js({"schema_hash": m["schema_hash"]}),
    )
    duration = await scalar(db, "select duration_ms from stage_results where trial_id=:id", id=tid)
    await emit(
        db,
        tid,
        "stage.completed",
        "intake",
        duration_ms=duration,
        output_summary={"schema_hash": m["schema_hash"]},
    )
    return {
        "trial_id": str(tid),
        "status": "queued",
        "events_url": f"/api/v1/trials/{tid}/events",
        "trial_url": f"/cases/{id}/trials/{tid}",
    }


@router.post("/cases/{id}/trials", status_code=202)
async def start(id: UUID, r: Request, b: Start):
    async with engine.begin() as db:
        if prior := await key(db, r, b):
            return prior
        x = await queue(db, r, await case(db, r, id, True), b)
        await key(db, r, b, x, id)
    await enqueue(r.app.state.redis, x["trial_id"])
    return x


@router.post("/trials/{trial_id}/cancel", status_code=202)
async def cancel(trial_id: UUID, r: Request):
    async with engine.begin() as db:
        await trial(db, r, trial_id)
        t = await one(db, "select * from trials where id=:id for update", id=trial_id)
        if not t or t["status"] not in ("queued", "running"):
            raise Problem("case_locked")
        await sql(
            db,
            "update stage_results set status='failed',error='cancelled_by_owner',finished_at=now() where trial_id=:id and status='working'",
            id=trial_id,
        )
        await finish(db, t, error="cancelled_by_owner")
    return {"status": "failed", "code": "cancelled_by_owner"}


async def retry_job(r, id, stage=None):
    async with engine.begin() as db:
        t = (
            await one(db, "select * from trials where id=:id", id=id)
            if r.state.admin
            else await trial(db, r, id)
        )
        if not t:
            raise Problem("not_found")
        c = await one(db, "select * from cases where id=:id for update", id=t["case_id"])
        if stage:
            code = await scalar(
                db,
                "select error from stage_results where trial_id=:id and stage=:s and status='failed'",
                id=id,
                s=stage,
            )
            if (
                not code
                or not r.state.admin
                and (code != "stage_timeout" or stage not in ["expert", "prosecution"])
            ):
                raise Problem("forbidden")
            if (
                await scalar(
                    db,
                    "select count(*) from trials where parent_trial_id=:id and kind='retry'",
                    id=id,
                )
                >= 2
            ):
                raise Problem("rate_limited", retry=3600)
        elif t["status"] != "failed":
            raise Problem("case_locked")
        x = await queue(db, r, c, Start(full_examination=t["full_examination"]), t)
        if r.state.admin:
            await sql(
                db,
                "insert into audit(actor,action,target) values(:u,'retry',:id)",
                u=str(r.state.uid),
                id=str(id),
            )
    await enqueue(r.app.state.redis, x["trial_id"])
    return x


@router.post("/trials/{trial_id}/retry-stage", status_code=202)
async def retry(trial_id: UUID, r: Request, b: Retry):
    return await retry_job(r, trial_id, b.stage)
