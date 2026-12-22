import asyncio
import time
import uuid
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from . import admin, auth, cases, events, exports, models, public
from .db import cfg, engine, init, pool
from .security import Problem, cookie, identity, problem

structlog.configure(
    processors=[structlog.processors.TimeStamper(fmt="iso"), structlog.processors.JSONRenderer()]
)
log = structlog.get_logger()
if cfg.sentry_dsn:
    import sentry_sdk

    def scrub(e, h):
        return {
            k: e[k]
            for k in ("event_id", "timestamp", "level", "platform", "release", "message")
            if k in e
        }

    sentry_sdk.init(dsn=cfg.sentry_dsn, send_default_pii=False, before_send=scrub)


@asynccontextmanager
async def lifespan(app):
    await init()
    app.state.redis = await pool()
    if cfg.embedded_worker:
        from arq.worker import create_worker

        from .workers import WorkerSettings

        worker = create_worker(WorkerSettings)
        app.state.worker_task = asyncio.create_task(worker.async_run())
    try:
        yield
    finally:
        if cfg.embedded_worker:
            app.state.worker_task.cancel()
            await asyncio.gather(app.state.worker_task, return_exceptions=True)
            await worker.close()
        await app.state.redis.aclose()
        await engine.dispose()


app = FastAPI(title="EXHIBIT A", version="1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[cfg.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["*"],
)
for mod in [auth, models, cases, events, public, exports, admin]:
    app.include_router(mod.router, prefix="/api/v1")


@app.exception_handler(RequestValidationError)
async def validation(r, e):
    return problem(
        r, Problem("validation_failed", {str(x["loc"][-1]): x["msg"] for x in e.errors()})
    )


@app.exception_handler(Problem)
async def handle(r, e):
    return problem(r, e)


@app.middleware("http")
async def request(r: Request, call_next):
    r.state.rid = str(uuid.uuid4())
    start = time.perf_counter()
    try:
        if r.method != "OPTIONS":
            await identity(r)
        res = await call_next(r)
    except Problem as e:
        res = problem(r, e)
    except Exception as e:  # noqa: BLE001 - scrub all unhandled errors at the HTTP boundary
        import traceback

        log.error(
            "internal_error",
            request_id=r.state.rid,
            exception=type(e).__name__,
            frames=[(x.name, x.lineno) for x in traceback.extract_tb(e.__traceback__)[-8:]],
        )
        if cfg.sentry_dsn:
            sentry_sdk.capture_message("Request failed " + r.state.rid)
        res = problem(r, Problem("internal_error"))
    if getattr(r.state, "refresh", None):
        cookie(res, "ex_sid", r.state.refresh, 30)
    res.headers.update(
        {
            "X-Request-ID": r.state.rid,
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Cache-Control": "private, no-store",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline' 'self'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'self'",
        }
    )
    log.info(
        "request",
        rid=r.state.rid,
        status=res.status_code,
        duration_ms=round(1000 * (time.perf_counter() - start)),
    )
    return res
