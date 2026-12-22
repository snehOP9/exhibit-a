import json
from importlib.metadata import distributions
from pathlib import Path
from shutil import copyfile

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw

web = Path("apps/web")
public = web / "public"
fonts = public / "fonts"
fonts.mkdir(exist_ok=True, parents=True)
for package, files in {
    "@fontsource-variable/archivo": ["archivo-latin-standard-normal.woff2"],
    "@fontsource/ibm-plex-mono": [f"ibm-plex-mono-latin-{w}-normal.woff2" for w in [400, 500]],
    "@fontsource-variable/noto-sans-devanagari": [
        "noto-sans-devanagari-devanagari-wght-normal.woff2"
    ],
}.items():
    source = web / "node_modules" / package
    copyfile(source / "LICENSE", fonts / (source.name + "-LICENSE"))
    for f in files:
        copyfile(source / "files" / f, fonts / f)
font = TTFont(fonts / "archivo-latin-standard-normal.woff2")
assert any(a.axisTag == "wdth" and a.minValue <= 72 for a in font["fvar"].axes)
font.flavor = None
font.save(fonts / "archivo.ttf")
for n in [16, 32, 180, 512]:
    im = Image.new("RGB", (n, n), "#0b0c0e")
    draw = ImageDraw.Draw(im)
    draw.rectangle(
        (n // 16, n // 16, n - 1 - n // 16, n - 1 - n // 16),
        outline="#f5a524",
        width=max(1, n // 12),
    )
    draw.line((n // 2, n // 4, n // 2, n * 3 // 4), fill="#f5a524", width=max(1, n // 12))
    im.save(public / f"{n}.png")
notices = []
seen = set()


def notice(title, text):
    notices.append(title)
    if text and text not in seen:
        notices.append(text)
        seen.add(text)


for key, item in json.loads((web / "package-lock.json").read_text())["packages"].items():
    if not key or item.get("dev"):
        continue
    path = web / key
    if not path.exists():
        continue
    lic = next(
        (
            p
            for p in path.iterdir()
            if p.is_file() and p.name.lower() in ("license", "license.md", "license.txt", "licence")
        ),
        None,
    )
    notice(
        f"{path.name} {item['version']} · {item.get('license', 'See package distribution')}",
        lic.read_text(encoding="utf8", errors="replace") if lic else "",
    )
for dist in distributions():
    m = dist.metadata
    title = f"{m['Name']} {m['Version']} · {m.get('License-Expression') or (m.get('License') or 'See distribution').splitlines()[0][:100]}"
    lic = next(
        (
            f
            for f in (dist.files or [])
            if f.name.lower() in ("license", "license.md", "license.txt", "licence")
        ),
        None,
    )
    notice(title, Path(lic.locate()).read_text(encoding="utf8", errors="replace") if lic else "")
(public / "notices.txt").write_text("\n\n".join(notices), encoding="utf8")
