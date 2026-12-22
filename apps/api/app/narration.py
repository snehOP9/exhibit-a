import asyncio
import re

from exhibit_ml.schema import digest, read, spec

from .db import ROOT, cfg, js
from .events import agent

limits = read("narration")
folder = ROOT / "prompts/narration"
forbidden = (ROOT / "config/forbidden_terms.txt").read_text(encoding="utf8").splitlines()


def template(stage, x, lang):
    hi = lang == "hi"
    if stage == "prosecution":
        n = x["realistic_count"]
        if not n:
            return (
                "इस खोज में निर्णय बदलने का कोई यथार्थवादी रास्ता नहीं मिला।"
                if hi
                else "I found no realistic path to a different ruling within this search."
            )
        a = x["counterfactuals"][0]
        change = a["changes"][0]
        label = spec[change["feature"]]["labels"][lang]
        return (
            f"मुझे {n} रास्ते मिले। पहले विकल्प में {label} बदलता है।"
            if hi
            else f"I found {n} realistic path(s). The first includes changing {label} from {change['old']} to {change['new']}. The resulting probability is {a['probability']:.1%}."
        )
    if stage == "defense":
        a = x["shap"]["contributions"][0]
        return (
            f"मुख्य कारक {spec[a['feature']]['labels']['hi']} है। सहमति का माप {x['agreement']} है।"
            if hi
            else f"The leading factor is {spec[a['feature']]['label']} ({a['contribution']:+.3f} log-odds). Agreement is {x['agreement']}. Attribution credibility is {x['credibility']}."
        )
    if stage == "expert":
        if x["flip_changed"]:
            return (
                "एक संवेदनशील मान बदलने पर निर्णय बदला।"
                if hi
                else "Changing a sensitive attribute alone changes the ruling."
            )
        if hi:
            return (
                "तुलनीय आवेदकों में महत्वपूर्ण अंतर मिला।"
                if x["material_gap"]
                else "संवेदनशील मान बदलने पर निर्णय नहीं बदला। समूह के आँकड़े देखें।"
            )
        return f"I examined {x['comparison']['size']} similar applicants. No tested substitution changed this ruling. Audit status: {x['fairness_status']}."
    return (
        f"लागू नियम {x['reasons'][0]}। यह निष्कर्ष केवल मॉडल के निर्णय पर है।"
        if hi
        else f"Verdict: {x['verdict']}. Rules fired: {x['reasons'][0]}. {x['meaning']}"
    )


def validate(text, data, limit, lang):
    if not text or len(text.split()) > limit * 1.1:
        return "length"
    if any(w in text.lower() for w in forbidden) or "<" in text:
        return "terms"
    letters = [c for c in text if c.isalpha()]
    if lang == "hi" and sum("ऀ" <= c <= "ॿ" for c in letters) < len(letters) * 0.5:
        return "language"

    def nums(s):
        for a, pct in re.findall(
            r"(?<![\w.])([+-]?\d+(?:\.\d+)?)(%| percent)?", re.sub(r"(?<=\d),(?=\d)", "", s)
        ):
            yield round(float(a) / (100 if pct else 1), 12)

    allowed = set(nums(data))
    if set(nums(text)) - allowed:
        return "number"
    for i, w in enumerate(
        ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
    ):
        if re.search(r"\b" + w + r"\b", text.lower()) and i not in allowed:
            return "count"
    for k, f in spec.items():
        if (k in text.lower() or f["label"].lower() in text.lower()) and k not in data:
            return "feature"
    if re.search(r"\b\w+_\w+\b", text) and any(
        w not in data for w in re.findall(r"\b\w+_\w+\b", text)
    ):
        return "feature"
    return "passed"


def safe(stage, x):
    if stage == "expert":
        return {k: x[k] for k in ("fairness_status", "material_gap", "comparison", "flip_changed")}
    return x


def cache_key(stage, x, lang, enabled):
    return digest([stage, limits["version"], lang, safe(stage, x), enabled])


async def narrate(stage, x, lang, enabled):
    text = template(stage, x, lang)
    source, validation, tokens = "template", "disabled", 0
    if enabled and cfg.anthropic_api_key:
        import anthropic

        data = js(safe(stage, x))

        async def request():
            async with anthropic.AsyncAnthropic(
                api_key=cfg.anthropic_api_key, max_retries=0
            ) as client:
                for i in range(2):
                    try:
                        return await client.messages.create(
                            model=cfg.narration_model,
                            temperature=0.2,
                            max_tokens=400,
                            system=(folder / "system.md").read_text().format(LANGUAGE=lang),
                            messages=[
                                {
                                    "role": "user",
                                    "content": (folder / (agent(stage) + ".md"))
                                    .read_text()
                                    .format(data=data, limit=limits[stage]),
                                }
                            ],
                        )
                    except anthropic.APIStatusError as e:
                        if i or (e.status_code != 429 and e.status_code < 500):
                            raise
                        await asyncio.sleep(1)

        try:
            res = await asyncio.wait_for(request(), 8)
            candidate = res.content[0].text
            tokens = res.usage.input_tokens + res.usage.output_tokens
            validation = validate(candidate, data, limits[stage], lang)
            if validation == "passed":
                text, source = candidate, "llm"
        except Exception:  # noqa: BLE001 - provider exceptions must fall back to reviewed copy
            validation = "provider_unavailable"
    return {
        "agent": agent(stage),
        "text": text,
        "source": source,
        "validation": validation,
        "word_count": len(text.split()),
        "tokens": tokens,
    }
