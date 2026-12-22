import asyncio
import io
import sys
from uuid import UUID

from fastapi import APIRouter, Request, Response
from jinja2 import Environment, FileSystemLoader, select_autoescape
from PIL import Image, ImageDraw, ImageFont

from .db import ROOT, engine, js, rows
from .events import detail, snapshot
from .public import public_record
from .security import Problem, owned

router = APIRouter()
fonts = ROOT / "apps/web/public/fonts"
env = Environment(
    loader=FileSystemLoader(ROOT / "apps/api/app/pdf/templates"), autoescape=select_autoescape()
)


def file(data, typ, name):
    return Response(
        data, media_type=typ, headers={"Content-Disposition": f'attachment; filename="{name}"'}
    )


@router.get("/account/export")
async def export(r: Request):
    async with engine.connect() as db:
        data = await rows(
            db,
            "select c.*,s.settings from cases c left join shares s on s.case_id=c.id where "
            + owned,
            **r.state.auth,
        )
        trials = await rows(
            db,
            "select t.*,c.serial_no from trials t join cases c on c.id=t.case_id where " + owned,
            **r.state.auth,
        )
        items = [await snapshot(db, t) for t in trials]
    return file(
        js({"schema_version": 1, "user": r.state.user, "cases": data, "trials": items}),
        "application/json",
        "exhibit-a.json",
    )


@router.get("/trials/{trial_id}/events.json")
async def log(r: Request, trial_id: UUID):
    t = await detail(r, trial_id)
    return file(js(t["events"]), "application/json", t["number"] + ".json")


def render(t, public):
    import base64

    font_data = [
        base64.b64encode((fonts / f).read_bytes()).decode()
        for f in [
            "archivo-latin-standard-normal.woff2",
            "noto-sans-devanagari-devanagari-wght-normal.woff2",
        ]
    ]
    return env.get_template("case_file.html").render(
        t=t,
        public=public,
        fonts=font_data,
        out={x["stage"]: x["output"] for x in t.get("stages", [])},
        verdict=t["verdict"] if public else (t["verdict"] or {}).get("verdict", "Unavailable"),
    )


def pdf(html):
    if sys.platform == "win32":
        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            tab = browser.new_page()
            tab.set_content(html)
            tab.evaluate("document.fonts.ready")
            result = tab.pdf(format="A4", print_background=True, prefer_css_page_size=True)
            browser.close()
            return result
    from weasyprint import HTML

    return HTML(string=html).write_pdf()


async def document(t, public, html):
    body = render(t, public)
    if html:
        return Response(body, media_type="text/html")
    try:
        data = await asyncio.to_thread(pdf, body)
        if not data.startswith(b"%PDF"):
            raise ValueError
        return file(data, "application/pdf", t["number"] + ".pdf")
    except Exception as e:
        import structlog

        structlog.get_logger().error("export_unavailable", exception=type(e).__name__)
        raise Problem("export_unavailable") from e


@router.get("/trials/{trial_id}/file.pdf")
@router.get("/trials/{trial_id}/file.html")
async def private_file(trial_id: UUID, r: Request):
    t = await detail(r, trial_id)
    async with engine.connect() as db:
        t["appeals"] = await rows(
            db,
            "select created_at,status,verdict->>'verdict' verdict from trials where case_id=:id and kind='appeal'",
            id=t["case_id"],
        )
    return await document(t, False, r.url.path.endswith("html"))


@router.get("/public/cases/{slug}/file.pdf")
async def public_file(r: Request, slug: str):
    t = await public_record(r, slug)
    if not t["include_file_download"]:
        raise Problem("not_found")
    return await document(t, True, False)


@router.get("/public/cases/{slug}/card.png")
async def card(r: Request, slug: str):
    t = await public_record(r, slug)
    im = Image.new("RGB", (1200, 630), "#0b0c0e")
    d = ImageDraw.Draw(im)
    for i, (s, n) in enumerate(
        [
            ("EXHIBIT A   /   " + t["number"], 42),
            (t["model"]["name"] + "   " + t["model"]["version"], 36),
            (t["verdict"], 82),
            ("Educational demo · Synthetic data · Not a real decision system", 28),
        ]
    ):
        d.text(
            (72, 75 + i * 140),
            s,
            font=ImageFont.truetype(str(fonts / "archivo.ttf"), n),
            fill="#f5a524" if i == 2 else "#ededed",
        )
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return Response(buf.getvalue(), media_type="image/png")
