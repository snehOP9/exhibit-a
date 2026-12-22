import asyncio
import time
from uuid import UUID

from fastapi import APIRouter, Query, Request
from fastapi.responses import StreamingResponse
from redis.exceptions import RedisError

from .db import engine, js, rows, sql
from .security import Problem, trial

router = APIRouter()
stages = ["intake", "ruling", "prosecution", "defense", "expert", "judge"]


def agent(stage):
    return "prosecutor" if stage == "prosecution" else stage if stage in stages[3:] else "system"


async def emit(db, id, kind, stage=None, **payload):
    await sql(
        db,
        """with t as (update trials set last_seq=last_seq+1 where id=:id returning id,case_id,last_seq)
    insert into events(trial_id,case_id,seq,type,stage,agent,payload)
    select id,case_id,last_seq,:kind,:s,:a,cast(:p as jsonb) from t""",
        id=id,
        kind=kind,
        s=stage,
        a=agent(stage),
        p=js(dict(payload, stage=stage) if kind.startswith("stage.") else payload),
    )


async def snapshot(db, t):
    id = t["id"]
    t["number"] = f"EX-{t['serial_no']:04d}"
    t["stages"] = await rows(
        db, "select * from stage_results where trial_id=:id order by started_at", id=id
    )
    t["narrations"] = {
        x["agent"]: x["result"]
        for x in await rows(
            db,
            "select agent,result from testimony join narrations using(hash) where trial_id=:id",
            id=id,
        )
    }
    t["evidence"] = await rows(
        db, "select evidence_type,rank,data from evidence where trial_id=:id order by rank", id=id
    )
    t["events"] = await rows(
        db,
        "select * from events where trial_id=:id and seq<=:n order by seq",
        id=id,
        n=t["last_seq"],
    )
    for e in t["events"]:
        e["ts"] = e["ts"].isoformat(timespec="milliseconds")
    return t


@router.get("/trials/{trial_id}")
async def detail(r: Request, trial_id: UUID):
    async with engine.begin() as db:
        await sql(db, "set transaction isolation level repeatable read")
        return await snapshot(db, await trial(db, r, trial_id))


@router.get("/trials/{trial_id}/evidence")
async def evidence(r: Request, trial_id: UUID):
    return (await detail(r, trial_id))["evidence"]


@router.get("/trials/{trial_id}/events")
async def stream(r: Request, trial_id: UUID, last_seq: int = Query(0, ge=0)):
    async with engine.connect() as db:
        await trial(db, r, trial_id)
    try:
        cursor = max(last_seq, int(r.headers.get("last-event-id", "0")))
    except ValueError:
        raise Problem("validation_failed")

    async def feed(seq):
        channel = "trial:" + str(trial_id)
        sub = r.app.state.redis.pubsub()
        try:
            try:
                await sub.subscribe(channel)
            except (RedisError, OSError):
                sub = None
            tick = time.monotonic()
            while not await r.is_disconnected():
                async with engine.connect() as db:
                    try:
                        t = await trial(db, r, trial_id)
                    except Problem:
                        return
                    if t["last_seq"] - seq > 500 or seq > t["last_seq"]:
                        yield "event: trial.snapshot_required\ndata: {}\n\n"
                        return
                    batch = await rows(
                        db,
                        "select * from events where trial_id=:id and seq>:s order by seq limit 501",
                        id=trial_id,
                        s=seq,
                    )
                for e in batch:
                    seq = e["seq"]
                    e["ts"] = e["ts"].isoformat(timespec="milliseconds")
                    yield f"id: {seq}\ndata: {js(e)}\n\n"
                if t["status"] in ("complete", "failed") and seq >= t["last_seq"]:
                    return
                if time.monotonic() - tick >= 15:
                    yield ": heartbeat\n\n"
                    tick = time.monotonic()
                if sub:
                    try:
                        await sub.get_message(ignore_subscribe_messages=True, timeout=2)
                    except (RedisError, OSError):
                        await sub.aclose()
                        sub = None
                else:
                    await asyncio.sleep(2)
        finally:
            if sub:
                await sub.aclose()

    return StreamingResponse(
        feed(cursor),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-store"},
    )
