import secrets
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request

from .db import cfg, engine, js, number, one, rows, sql
from .security import Body, Problem, case, limit, page

router = APIRouter()


class Share(Body):
    public: bool
    anonymise: Literal[True]
    include_file_download: bool = False
    include_prefill: bool = False
    include_group: bool = False
    include_sex: bool = False
    trial_id: str | None = None


def project(x, settings):
    p = x["profile"]
    age = p["age"] // 10 * 10
    inc = p["annual_income"] // 200000 * 200000
    visible = {
        k: v
        for k, v in p.items()
        if k not in ["age", "annual_income", "group", "sex"] or settings.get("include_" + k)
    }
    visible["age"] = f"{age}–{age + 9}"
    visible["annual_income"] = f"₹{inc:,}–{inc + 199999:,}"
    data = {
        "number": number(x["serial_no"]),
        "kind": x["kind"],
        "created_at": x["created_at"],
        "model": {k: x["model"][k] for k in ["name", "version", "schema_hash"]},
        "verdict": x["verdict"]["verdict"],
        "rules_version": x["rules"]["version"],
        "profile": visible,
        "decision": x["decision"],
        "appeals": x["appeals"],
        "paths": x["paths"],
        "headline": x["headline"],
        "include_file_download": settings["include_file_download"],
        "include_prefill": settings["include_prefill"],
        "redaction": "Exact scores, testimony, event details, changes and attribution are withheld to protect omitted attributes.",
    }
    if settings["include_prefill"]:
        data["prefill"] = {k: v for k, v in visible.items() if k not in ["age", "annual_income"]}
    return data


selection = """select c.serial_no,t.*,s.slug,s.settings,
 (select count(*) from trials where case_id=c.id and kind='appeal') appeals,
 r.output->>'decision' decision,cast(p.output->>'realistic_count' as int) paths,
 p.output#>>'{counterfactuals,0,changes,0,feature}' headline
 from cases c left join shares s on c.id=s.case_id join trials t on c.id=t.case_id
 join stage_results r on t.id=r.trial_id and r.stage='ruling' left join stage_results p on t.id=p.trial_id and p.stage='prosecution'
 where not c.is_hidden and t.status='complete' and r.output is not null """
published = (
    selection + " and s.settings->>'public'='true' and s.settings->>'trial_id'=cast(t.id as text)"
)


async def public_record(r, slug):
    if not r.state.flags["hall_enabled"]:
        raise Problem("not_found")
    async with engine.connect() as db:
        x = await one(db, published + " and s.slug=:slug", slug=slug)
        if not x:
            raise Problem("not_found")
        return project(x, x["settings"])


@router.post("/cases/{id}/share")
@router.post("/cases/{id}/share-preview")
async def share(id: UUID, b: Share, r: Request):
    preview = r.url.path.endswith("preview")
    if not preview:
        await limit(r, "share", 20)
    async with engine.begin() as db:
        c = await case(db, r, id, True)
        if b.public and not r.state.flags["hall_enabled"]:
            raise Problem("maintenance")
        if not b.public and not preview:
            await sql(
                db,
                "update shares set settings=settings || cast(:off as jsonb) where case_id=:id",
                id=id,
                off=js({"public": False}),
            )
            return {"public": False}
        x = await one(
            db,
            selection
            + " and c.id=:id and (:tid='' or cast(t.id as text)=:tid) order by t.created_at desc limit 1",
            id=id,
            tid=b.trial_id or "",
        )
        if not x:
            raise Problem("not_found")
        settings = dict(b.model_dump(), trial_id=str(x["id"]))
        if preview:
            return project(x, settings)
        slug = c["slug"] or secrets.token_urlsafe(24)
        await sql(
            db,
            "insert into shares values(:id,:slug,:settings) on conflict(case_id) do update set settings=excluded.settings",
            id=id,
            slug=slug,
            settings=js(settings),
        )
    return {
        "slug": slug,
        "url": cfg.frontend_origin + "/share/" + slug,
        "og_image_url": cfg.frontend_origin + "/api/og/" + slug,
        "public": True,
    }


@router.get("/public/cases")
async def hall(
    r: Request,
    verdict: str = "",
    decision: str = "",
    sort: Literal["newest", "most_appealed", "most_paths"] = "newest",
    cursor: str = "",
    limit: int = 24,
):
    if not r.state.flags["hall_enabled"]:
        raise Problem("maintenance")
    order = {"newest": "t.created_at", "most_appealed": "appeals", "most_paths": "paths"}[sort]
    async with engine.connect() as db:
        allrows = await rows(db, published + " order by " + order + " desc nulls last,t.id")
    result = []
    for x in allrows:
        if verdict and x["verdict"]["verdict"] != verdict or decision and x["decision"] != decision:
            continue
        data = project(x, x["settings"])
        result.append(
            dict(
                slug=x["slug"],
                **{
                    k: data[k]
                    for k in [
                        "number",
                        "created_at",
                        "verdict",
                        "decision",
                        "appeals",
                        "paths",
                        "headline",
                    ]
                },
            )
        )
    return page(result, cursor, limit)


@router.get("/public/cases/{slug}")
async def detail(r: Request, slug: str):
    return await public_record(r, slug)
