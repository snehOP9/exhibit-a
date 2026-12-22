import json
import uuid
from datetime import UTC, datetime

from arq import create_pool
from arq.connections import RedisSettings
from exhibit_ml.loader import get, verify
from exhibit_ml.schema import ART, ROOT, read, schema_hash
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")
    environment: str
    frontend_origin: str
    database_url: str
    redis_url: str
    signing_secret: str
    session_secret: str
    admin_emails: str = ""
    mail_provider: str = "local"
    mail_from: str = ""
    smtp_host: str = ""
    smtp_user: str = ""
    smtp_password: str = ""
    narration_enabled: bool = False
    narration_model: str = "claude-haiku-4-5"
    anthropic_api_key: str = ""
    version: str = "local"
    sentry_dsn: str = ""
    log_level: str = "INFO"
    retention_days: int = 30
    hall_enabled: bool = True
    appeals_enabled: bool = True
    trials_per_hour: int = 30
    appeals_per_hour: int = 20
    max_active: int = 40
    embedded_worker: bool = False


cfg = Settings()
prod = cfg.environment != "local"
if (
    min(len(cfg.signing_secret), len(cfg.session_secret)) < 32
    or (
        prod
        and (
            cfg.mail_provider not in {"disabled", "smtp"}
            or (
                cfg.mail_provider == "smtp"
                and not all((cfg.smtp_host, cfg.mail_from, cfg.smtp_user, cfg.smtp_password))
            )
            or not cfg.frontend_origin.startswith("https://")
        )
    )
    or (cfg.narration_enabled and not cfg.anthropic_api_key)
):
    raise RuntimeError("Invalid service configuration")
db_url = cfg.database_url.replace("postgres://", "postgresql://", 1).replace(
    "postgresql://", "postgresql+asyncpg://", 1
)
engine = create_async_engine(db_url, pool_pre_ping=True)
redis_settings = RedisSettings.from_dsn(cfg.redis_url)


async def pool():
    return await create_pool(redis_settings, default_queue_name="exhibit-trials")


def now():
    return datetime.now(UTC)


def js(x):
    return json.dumps(
        x,
        default=lambda a: a.isoformat() if isinstance(a, datetime) else str(a),
        ensure_ascii=False,
        allow_nan=False,
    )


async def sql(db, q, /, **params):
    return await db.execute(text(q), params)


async def rows(db, q, /, **kw):
    return [dict(x) for x in (await sql(db, q, **kw)).mappings()]


async def one(db, q, /, **kw):
    return next(iter(await rows(db, q, **kw)), None)


async def scalar(db, q, /, **kw):
    return (await sql(db, q, **kw)).scalar()


async def flags(db):
    return await scalar(db, "select value from settings where key='flags'")


async def init():
    async with engine.begin() as db:
        defaults = {
            "narration_enabled": cfg.narration_enabled,
            "hall_enabled": cfg.hall_enabled,
            "appeals_enabled": cfg.appeals_enabled,
            "bring_your_own_dataset": False,
            "maintenance": False,
            "message_key": "",
            "trials_per_hour": cfg.trials_per_hour,
            "appeals_per_hour": cfg.appeals_per_hour,
        }
        await sql(
            db, "insert into settings values ('flags',:v) on conflict do nothing", v=js(defaults)
        )
        for name, stage in [("exhibit-a-aware", "production"), ("exhibit-a-unaware", "staging")]:
            path = ART / name / read("model")["version"]
            if not (path / "card.json").exists():
                continue
            card = get(path / "card.json")
            await sql(
                db,
                """insert into models values(:id,:n,:v,:s,:c)
                on conflict (name) do update set version=excluded.version, card=excluded.card
                where models.version <> excluded.version""",
                id=uuid.uuid5(uuid.NAMESPACE_DNS, name),
                n=name,
                v=card["version"],
                s=stage,
                c=js(card),
            )


def number(i):
    return f"EX-{i:04d}"


def available(m):
    try:
        return (
            m["version"] == read("model")["version"]
            and verify(ART / m["name"] / m["version"])["schema_hash"] == schema_hash
        )
    except (ValueError, OSError, KeyError):
        return False
