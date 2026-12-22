import asyncio
import time
from contextlib import asynccontextmanager
from datetime import timedelta

import numpy as np
import structlog
from arq import cron
from exhibit_ml.counterfactual import prosecution
from exhibit_ml.explain import defense, prepare
from exhibit_ml.fairness import audit, expert
from exhibit_ml.loader import load
from exhibit_ml.schema import actions, cats
from exhibit_ml.verdict import judge
from redis.exceptions import RedisError

from .auth import purge
from .db import cfg, engine, flags, init, js, now, one, redis_settings, rows, scalar, sql
from .events import agent, emit, stages
from .narration import cache_key, narrate

log = structlog.get_logger()


class Stopped(Exception):
    pass


@asynccontextmanager
async def write(ctx, id):
    async with engine.begin() as db:
        t = await one(
            db,
            "select * from trials where id=:id and status in ('queued','running') for update",
            id=id,
        )
        if not t:
            raise Stopped
        yield db, t
        await sql(db, "update jobs set updated_at=now() where trial_id=:id", id=id)
    try:
        await ctx["redis"].publish("trial:" + str(id), "ready")
    except (RedisError, OSError):
        log.warning("publish_failed", trial=str(id))


async def finish(db, t, verdict=None, error=None):
    id = t["id"]
    duration = int((now() - (t["started_at"] or t["created_at"])).total_seconds() * 1000)
    status = "failed" if error else "complete"
    if error:
        await emit(
            db, id, "trial.failed", code=error, message_key=error, request_id=t["request_id"]
        )
    if verdict:
        await emit(db, id, "verdict.issued", "judge", **verdict)
    state = await rows(db, "select stage,status from stage_results where trial_id=:id", id=id)
    await emit(
        db,
        id,
        "trial.finished",
        status=status,
        duration_ms=duration,
        stages_completed=[x["stage"] for x in state if x["status"] == "done"],
        stages_failed=[x["stage"] for x in state if x["status"] == "failed"],
    )
    await sql(
        db,
        "update trials set verdict=:v,status=:s,error=:e,finished_at=now(),duration_ms=:d where id=:id",
        id=id,
        s=status,
        e=error,
        d=duration,
        v=js(verdict) if verdict else None,
    )
    await sql(
        db, "update cases set status=:s,updated_at=now() where id=:id", id=t["case_id"], s=status
    )
    await sql(db, "delete from jobs where trial_id=:id", id=id)


async def testimony(ctx, id, stage, x, lang, enabled):
    key = cache_key(stage, x, lang, enabled)
    async with engine.connect() as db:
        result = await scalar(db, "select result from narrations where hash=:h", h=key)
    if not result:
        result = await narrate(stage, x, lang, enabled)
    async with write(ctx, id) as (db, _t):
        await sql(
            db,
            "insert into narrations(hash,result) values(:h,:v) on conflict do nothing",
            h=key,
            v=js(result),
        )
        saved = await sql(
            db,
            "insert into testimony values(:id,:a,:h) on conflict do nothing",
            id=id,
            a=agent(stage),
            h=key,
        )
        if saved.rowcount:
            await emit(db, id, "narration.completed", stage, **result)


async def pipeline(ctx, id):
    async with write(ctx, id) as (db, t):
        if t["status"] == "queued":
            await sql(db, "update trials set status='running',started_at=now() where id=:id", id=id)
            await emit(db, id, "trial.started", deadline_seconds=120)
        prior = {
            x["stage"]: x
            for x in await rows(db, "select * from stage_results where trial_id=:id", id=id)
        }
        enabled = (await flags(db))["narration_enabled"]
    m = load(t["model"]["name"])
    if m.meta["version"] != t["model"]["version"]:
        async with write(ctx, id) as (db, current):
            await finish(db, current, error="model_unavailable")
        return
    p = t["profile"]
    outputs = {}
    tasks = []
    funcs = {
        "ruling": lambda: m.ruling(p),
        "prosecution": lambda: prosecution(m, p, outputs["ruling"]),
        "defense": lambda: defense(m, p),
        "expert": lambda: expert(m, p, outputs["ruling"]),
        "judge": lambda: judge(outputs, t["rules"]),
    }
    try:
        for stage, timeout in zip(stages[1:], [2, 15, 10, 15, 2]):
            prev = prior.get(stage)
            if prev and prev["status"] != "working":
                if prev["status"] == "done":
                    outputs[stage] = prev["output"]
                elif stage == "judge":
                    break
                else:
                    continue
            else:
                skip = stage not in ("ruling", "judge") and (
                    not t["full_examination"] or "ruling" not in outputs
                )
                async with write(ctx, id) as (db, _):
                    await sql(
                        db,
                        "insert into stage_results(trial_id,stage,status,started_at) values(:id,:s,:v,now()) on conflict do nothing",
                        id=id,
                        s=stage,
                        v="skipped" if skip else "working",
                    )
                    if skip:
                        await emit(
                            db,
                            id,
                            "stage.skipped",
                            stage,
                            reason="abbreviated"
                            if not t["full_examination"]
                            else "critical_stage_failed",
                        )
                        continue
                    if not prev:
                        await emit(db, id, "stage.started", stage)
                start = time.perf_counter()
                error = None
                x = None
                for attempt in range(2):
                    try:
                        x = await asyncio.wait_for(asyncio.to_thread(funcs[stage]), timeout)
                        js(x)
                        break
                    except (TimeoutError, ConnectionError):
                        if not attempt:
                            await asyncio.sleep(0.5)
                            continue
                        error = "stage_timeout"
                    except Exception as exc:  # noqa: BLE001 - contain isolated ML stage failures
                        log.error(
                            "stage_failure",
                            stage=stage,
                            trial=str(id),
                            exception=type(exc).__name__,
                        )
                        error = {
                            "ruling": "critical_stage_failed",
                            "prosecution": "prosecution_unavailable",
                            "defense": "attribution_unavailable",
                            "expert": "fairness_unavailable",
                            "judge": "judge_unavailable",
                        }[stage]
                        break
                ms = int((time.perf_counter() - start) * 1000)
                async with write(ctx, id) as (db, _):
                    await sql(
                        db,
                        "update stage_results set status=:v,output=:x,error=:e,finished_at=now(),duration_ms=:ms where trial_id=:id and stage=:s",
                        id=id,
                        s=stage,
                        v="failed" if error else "done",
                        x=js(x) if not error else None,
                        e=error,
                        ms=ms,
                    )
                    if error:
                        await emit(
                            db,
                            id,
                            "stage.failed",
                            stage,
                            code=error,
                            message_key=error,
                            critical=stage in ("ruling", "judge"),
                            continues=stage != "judge",
                        )
                        continue
                    outputs[stage] = x
                    evidence = {
                        "prosecution": {"counterfactual": x.get("counterfactuals", [])},
                        "defense": {"attribution": [x]},
                        "expert": {"fairness": x.get("groups", []), "flip": x.get("flip", [])},
                    }.get(stage, {})
                    for kind, items in evidence.items():
                        for i, data in enumerate(items, 1):
                            await sql(
                                db,
                                "insert into evidence values(:id,:k,:i,:d)",
                                id=id,
                                k=kind,
                                i=i,
                                d=js(data),
                            )
                            await emit(
                                db,
                                id,
                                "evidence.added",
                                stage,
                                evidence_type=kind,
                                rank=i,
                                data=data,
                            )
                    await emit(db, id, "stage.completed", stage, duration_ms=ms, output_summary=x)
            if stage != "ruling":
                tasks.append(
                    asyncio.create_task(
                        testimony(ctx, id, stage, outputs[stage], t["lang"], enabled)
                    )
                )
        await asyncio.gather(*tasks)
        async with write(ctx, id) as (db, t):
            await finish(
                db, t, outputs.get("judge"), None if "judge" in outputs else "judge_unavailable"
            )
    finally:
        for job in tasks:
            if not job.done():
                job.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


async def run_trial(ctx, id):
    try:
        async with engine.connect() as lock:
            if not await scalar(
                lock, "select pg_try_advisory_xact_lock(hashtext(:id))", id=str(id)
            ):
                return
            start = await scalar(lock, "select started_at from trials where id=:id", id=id)
            try:
                await asyncio.wait_for(
                    pipeline(ctx, id), 120 - (now() - (start or now())).total_seconds()
                )
            except TimeoutError:
                async with write(ctx, id) as (db, t):
                    ruling = await scalar(
                        db,
                        "select output from stage_results where trial_id=:id and stage='ruling'",
                        id=id,
                    )
                    await finish(
                        db,
                        t,
                        judge({"ruling": ruling}, t["rules"]) if ruling else None,
                        "deadline_exceeded",
                    )
    except Stopped:
        return


async def enqueue(redis, id):
    try:
        await redis.enqueue_job(
            "run_trial", str(id), _job_id="trial:" + str(id), _queue_name="exhibit-trials"
        )
    except (RedisError, OSError):
        log.warning("enqueue_deferred", trial=str(id))


async def reconcile(ctx):
    async with engine.connect() as db:
        pending = await rows(
            db, "select trial_id from jobs where updated_at<now()-interval '5 seconds'"
        )
    for item in pending:
        await enqueue(ctx["redis"], item["trial_id"])


async def run_fairness_audit(ctx, name):
    m = load(name)
    report = audit(m.test, m.scores >= m.threshold)
    async with engine.begin() as db:
        await sql(
            db,
            "insert into settings values(:k,:v) on conflict(key) do update set value=excluded.value",
            k="audit:" + name + ":" + m.meta["version"],
            v=js(report),
        )


async def nightly_cleanup(ctx):
    async with engine.begin() as db:
        for table in ["sessions", "tokens", "blocks"]:
            await sql(db, f"delete from {table} where expires_at<now()")
        await sql(db, "delete from idempotency where created_at<now()-interval '24 hours'")
        await sql(
            db,
            "delete from cases where user_id is null and created_at<:d",
            d=now() - timedelta(days=cfg.retention_days),
        )
        await purge(db)


async def drift_report(ctx):
    async with engine.begin() as db:
        data = await rows(
            db, "select profile from trials where created_at>=now()-interval '7 days'"
        )
        ref = load("exhibit-a-aware").ref
        psi = {}
        for k in actions if data else []:
            vals = [x["profile"][k] for x in data]
            a = np.array(ref[k]["counts"], float)
            b = (
                np.array([vals.count(v) for v in cats[k]])
                if k in cats
                else np.histogram(vals, bins=ref[k]["bins"])[0]
            )
            x, y = [np.maximum(v / max(1, v.sum()), 1e-6) for v in [a, b]]
            psi[k] = float(np.sum((x - y) * np.log(x / y)))
        await sql(
            db,
            "insert into settings values('psi',:v) on conflict(key) do update set value=excluded.value",
            v=js(psi),
        )


async def startup(ctx):
    await init()
    if not cfg.embedded_worker:
        for name in ["exhibit-a-aware", "exhibit-a-unaware"]:
            prepare(load(name))
    await reconcile(ctx)


class WorkerSettings:
    functions = (run_trial, run_fairness_audit, nightly_cleanup, drift_report, reconcile)
    cron_jobs = (
        cron(reconcile, second={0, 15, 30, 45}),
        cron(nightly_cleanup, hour=0, minute=0),
        cron(drift_report, hour=1, minute=0),
    )
    queue_name = "exhibit-trials"
    redis_settings = redis_settings
    on_startup = startup
    job_timeout = 135
    keep_result = 0
    max_jobs = 1
    handle_signals = False
