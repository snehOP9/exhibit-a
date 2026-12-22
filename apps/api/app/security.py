import hashlib
import hmac
import secrets

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

from .db import ROOT, cfg, engine, flags, get, one, prod, scalar, sql

catalog = get(ROOT / "config/errors.json")


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Problem(Exception):
    def __init__(self, code, fields=None, retry=None):
        self.code, self.fields, self.retry = code, fields or {}, retry


def problem(r, e):
    item = catalog[e.code]
    msg = item["hi" if r.headers.get("x-language") == "hi" else "en"]
    payload = {
        "type": cfg.frontend_origin + "/problems/" + e.code,
        "title": e.code.replace("_", " ").capitalize(),
        "detail": msg,
        "status": item["status"],
        "instance": r.url.path,
        "code": e.code,
        "request_id": r.state.rid,
        "errors": [{"field": k, "message_key": e.code, "message": v} for k, v in e.fields.items()],
    }
    return JSONResponse(
        payload,
        status_code=item["status"],
        headers={"Retry-After": str(e.retry)} if e.retry else {},
        media_type="application/problem+json",
    )


def hashed(x):
    return hmac.new(cfg.session_secret.encode(), str(x).encode(), hashlib.sha256).hexdigest()


def admin(r):
    if not r.state.user or r.state.user["role"] != "admin":
        raise Problem("forbidden")


def cookie(response, key, value, days):
    response.set_cookie(
        key, value, max_age=86400 * days, httponly=True, secure=prod, samesite="lax"
    )


async def identity(r: Request):
    s = r.state
    s.ip = hashed(r.client.host if r.client else "-")
    s.sid = s.uid = s.user = s.refresh = None
    write = r.method not in ("GET", "HEAD", "OPTIONS")
    if write:
        origin = r.headers.get("origin")
        token = r.cookies.get("ex_csrf", "")
        if origin != cfg.frontend_origin and (
            origin or not token or not hmac.compare_digest(token, r.headers.get("x-csrf-token", ""))
        ):
            raise Problem("csrf_failed")
        if "content-length" not in r.headers and r.method != "DELETE":
            raise Problem("validation_failed")
        if int(r.headers.get("content-length", "0")) > 32768 or (
            r.method != "DELETE"
            and r.headers.get("content-type", "").split(";")[0] != "application/json"
        ):
            raise Problem("validation_failed")
    async with engine.begin() as db:
        s.flags = await flags(db)
        if (
            write
            and s.flags["maintenance"]
            and "/admin/" not in r.url.path
            and "/auth/" not in r.url.path
            and not r.url.path.endswith("/account/delete")
        ):
            raise Problem("maintenance")
        auth = r.cookies.get("ex_auth")
        if auth:
            s.user = await one(
                db,
                "select u.* from users u join sessions s on s.user_id=u.id where s.id=:h and expires_at>now()",
                h=hashed(auth),
            )
        if s.user:
            s.uid = s.user["id"]
        raw = r.cookies.get("ex_sid")
        if raw:
            s.sid = await scalar(
                db,
                "select id from sessions where id=:h and user_id is null and expires_at>now()",
                h=hashed(raw),
            )
        if not s.sid and write:
            raw = secrets.token_urlsafe(32)
            s.sid = hashed(raw)
            await sql(
                db,
                "insert into sessions(id,ip_hash,expires_at) values(:h,:ip,now()+interval '30 days')",
                h=s.sid,
                ip=s.ip,
            )
        s.override = None
        if s.sid:
            block = await one(
                db,
                "select quota from blocks where session_id_hash in (:h,:ip) and (expires_at is null or expires_at>now()) order by quota nulls first limit 1",
                h=s.sid,
                ip=s.ip,
            )
            if block and not block["quota"]:
                raise Problem("forbidden")
            if block:
                s.override = block["quota"]
            await sql(
                db, "update sessions set expires_at=now()+interval '30 days' where id=:h", h=s.sid
            )
            s.refresh = raw
    s.owner = str(s.uid or s.sid)
    s.auth = {"uid": s.uid, "sid": None if s.uid else s.sid}
    s.admin = bool(s.user and s.user["role"] == "admin")


bucket = """
local t=tonumber(redis.call('TIME')[1])
local a=redis.call('HMGET',KEYS[1],'value','time')
local n=tonumber(ARGV[1])
local dt=tonumber(ARGV[2])
local v=math.min(n,(tonumber(a[1]) or n)+(t-(tonumber(a[2]) or t))*n/dt)
if v<1 then return math.ceil((1-v)*dt/n) end
redis.call('HSET',KEYS[1],'time',t,'value',v-1)
redis.call('EXPIRE',KEYS[1],dt)
return 0
"""


async def limit(r, label, n, period=3600, key=None):
    wait = await r.app.state.redis.eval(
        bucket, 1, "limit:" + label + ":" + (key or r.state.owner), n, period
    )
    if wait:
        raise Problem("rate_limited", retry=wait)


owned = "(c.user_id=:uid or c.session_id=:sid)"


async def case(db, r, id, lock=False):
    x = await one(
        db,
        "select c.*,s.slug,s.settings from cases c left join shares s on c.id=s.case_id where c.id=:id and "
        + owned
        + (" for update of c" if lock else ""),
        id=id,
        **r.state.auth,
    )
    if not x:
        raise Problem("not_found")
    x["number"] = f"EX-{x['serial_no']:04d}"
    x["is_public"] = bool(x["settings"] and x["settings"]["public"])
    x["share_slug"] = x["slug"]
    x.pop("session_id")
    x.pop("user_id")
    return x


async def trial(db, r, id):
    x = await one(
        db,
        "select t.*,c.serial_no from trials t join cases c on c.id=t.case_id where t.id=:id and "
        + owned,
        id=id,
        **r.state.auth,
    )
    if not x:
        raise Problem("not_found")
    return x


def page(items, cursor, limit):
    try:
        offset = int(bytes.fromhex(cursor).decode()) if cursor else 0
        if offset < 0 or not 1 <= limit <= 100:
            raise ValueError
    except ValueError:
        raise Problem("validation_failed")
    end = offset + limit
    return {
        "items": items[offset:end],
        "next_cursor": str(end).encode().hex() if end < len(items) else None,
        "total": len(items),
    }
