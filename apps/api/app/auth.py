import asyncio
import secrets
import smtplib
from email.message import EmailMessage
from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import EmailStr, Field

from .db import ROOT, cfg, engine, one, scalar, sql
from .security import Body, Problem, cookie, hashed, limit

router = APIRouter()


class Email(Body):
    email: EmailStr


class Token(Body):
    token: str = Field(max_length=128)


class Delete(Body):
    confirm: Literal["DELETE"]


def deliver(email, url):
    if cfg.mail_provider == "local":
        folder = ROOT / ".local/mail"
        folder.mkdir(exist_ok=True, parents=True)
        (folder / (hashed(email) + ".txt")).write_text(url, encoding="utf8")
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = cfg.mail_from, email, "EXHIBIT A · Sign in"
    msg.set_content("Single use. Valid for 15 minutes.\n" + url)
    with smtplib.SMTP_SSL(cfg.smtp_host, 465, timeout=8) as mail:
        mail.login(cfg.smtp_user, cfg.smtp_password)
        mail.send_message(msg)


@router.post("/auth/magic-link", status_code=202)
async def magic(r: Request, b: Email):
    if cfg.mail_provider == "disabled":
        raise Problem("forbidden")
    email = b.email.lower()
    await limit(r, "email", 5, key=hashed(email))
    await limit(r, "mail_ip", 20, key=r.state.ip)
    raw = secrets.token_urlsafe(32)
    async with engine.begin() as db:
        await sql(
            db,
            "insert into tokens(id,email,expires_at) values(:h,:e,now()+interval '15 minutes')",
            h=hashed(raw),
            e=email,
        )
    await asyncio.to_thread(deliver, email, cfg.frontend_origin + "/signin/verify#token=" + raw)
    return {"transport": cfg.mail_provider}


@router.post("/auth/verify")
async def verify_token(b: Token, response: Response):
    if cfg.mail_provider == "disabled":
        raise Problem("forbidden")
    h = hashed(b.token)
    async with engine.begin() as db:
        email = await scalar(
            db,
            "update tokens set used=true where id=:h and not used and expires_at>now() returning email",
            h=h,
        )
        if not email:
            raise Problem(
                "token_used"
                if await scalar(db, "select used from tokens where id=:h", h=h)
                else "token_expired"
            )
        user = await one(
            db,
            "insert into users(email,role) values(:e,:r) on conflict(email) do update set role=excluded.role returning *",
            e=email,
            r="admin" if email in cfg.admin_emails.lower().split(",") else "user",
        )
        raw = secrets.token_urlsafe(32)
        await sql(
            db,
            "insert into sessions(id,user_id,expires_at) values(:h,:u,now()+interval '7 days')",
            h=hashed(raw),
            u=user["id"],
        )
        cookie(response, "ex_auth", raw, 7)
    return {"user": user}


@router.get("/auth/me")
async def me(r: Request):
    async with engine.connect() as db:
        count = await scalar(db, "select count(*) from cases where session_id=:s", s=r.state.sid)
    return {
        "user": r.state.user,
        "session_id_hash": r.state.sid,
        "anonymous_cases": count,
        "transport": cfg.mail_provider,
    }


@router.post("/auth/sign-out", status_code=204)
async def logout(r: Request, response: Response):
    async with engine.begin() as db:
        await sql(db, "delete from sessions where id=:h", h=hashed(r.cookies.get("ex_auth")))
    response.delete_cookie("ex_auth")


@router.post("/account/merge-session")
async def merge(r: Request):
    if not r.state.uid:
        raise Problem("unauthenticated")
    async with engine.begin() as db:
        n = await sql(
            db,
            "update cases set session_id=null,user_id=:u where session_id=:s",
            s=r.state.sid,
            u=r.state.uid,
        )
    return {"moved": n.rowcount}


async def purge(db):
    await sql(
        db,
        "delete from narrations n where not exists(select 1 from testimony t where t.hash=n.hash)",
    )


@router.post("/account/delete", status_code=202)
async def delete_all(r: Request, b: Delete, response: Response):
    async with engine.begin() as db:
        if r.state.uid:
            await sql(db, "delete from tokens where email=:e", e=r.state.user["email"])
            await sql(db, "delete from users where id=:u", u=r.state.uid)
        await sql(db, "delete from sessions where id=:s", s=r.state.sid)
        await purge(db)
        await sql(db, "insert into audit(action) values('account.deleted')")
    r.state.refresh = None
    for k in ["ex_sid", "ex_auth"]:
        response.delete_cookie(k)
    return {"status": "complete"}
