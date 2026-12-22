# Delivery evidence

## 22 Dec 2026 · Anonymous demo with model 1.1.0

- [x] Changed the generator shift from 0.35 to 0.50. With seed 42 and 60,000 rows, the injected gap is 8.85 percentage points and the approval rate is 38.12%. Retrained both models and their bootstraps, checked the bundle and refreshed the recorded trial.
- [x] Production Next build, ESLint, Ruff, six Vitest tests and 14 Python tests passed. API tests exercised Linux PDF rendering, isolation, replay, two appeal modes and revocation. The local API and embedded worker ran under a 512 MiB Docker memory limit.
- [x] Playwright passed 13 checks across Chromium, Firefox and WebKit. Only Chromium runs the two-theme axe check. [GitHub Actions](https://github.com/snehOP9/exhibit-a/actions/runs/51123411419) passed for the first release commit.
- [ ] Native Hindi review, production mail, complete accessibility and performance audits, restore rehearsal and 14 days of observed soak remain outstanding. Public hosting is limited to a synthetic demo.

## 22 Dec 2026 · Phase 0 compatibility report

- [x] All 47 direct web dependencies match docs/npm.json. Strict npm peer resolution passed. Node 24.24.0 ran the Next 16.5.3 Turbopack build, Storybook 11.0.7 Vite build, ESLint, TypeScript and six Vitest tests.
- [x] Migrated a clean PostgreSQL 16 database in the isolated exhibit-phase0 Compose project. Redis 7, the API and both model artifacts were available locally. The previous PostgreSQL 17 volume remains separate.
- [x] Five Chromium tests passed against the production web build, including both themes with axe, 320 px Hindi intake, model navigation, trial, sharing, appeal and Case File. The nonce regression also passed on Firefox and WebKit. Checked the rendered calibration and importance SVGs and the Storybook button states separately.
- [ ] The workflow has only been checked locally. Full component story coverage, language review, the remaining browser journeys, production performance and soak remain open. See [decisions](decisions.md) for the data caching substitution for page ISR.
- [x] The original 0.35 shift missed the Part 8.2 and 19.1 threshold. Model 1.1.0 resolves this with a 0.50 shift.

Reproduce the comparison from the repository root with the project Python environment. The script computes the rates from the generator without writing data.

```python
import sys
sys.path.insert(0, "ml")
from exhibit_ml.generate import generate, read

cfg = read("generator")
for delta in (0.35, 0.50):
    _, result = generate(dict(cfg, delta=delta))
    print(delta, result["injected_gap"], result["class_ratio"])
```

## 21 Dec 2026 · Earlier checks

## Phase 0–3
- [x] Read and index all thirty parts. See plan.md and decisions.md.
- [x] uv venv --python 3.11.15, uv pip install -r requirements.txt, npm.cmd install, docker compose up -d --wait db redis. Blank PostgreSQL migration via alembic -c apps/api/alembic.ini upgrade head.
- [x] python -m exhibit_ml.generate, python -m exhibit_ml.train, python -m exhibit_ml.evaluate. Two trained 1.0.0 variants, 50 bootstrap refits each, local MLflow. Approval 0.38135.
- [ ] Required empirical gap ≥ 0.08. Observed 0.06260. Original shift retained under Part 20.
- [x] python -m pytest ml/tests -q passed four tests after correcting the categorical range filter. Verified rule ordering, both real trials, additivity and locked fields.
- [x] python scripts/record.py created the actual six-stage EX-0003 replay with all four narrations.
- [x] python -m pytest tests -q passed two HTTP integration journeys against real PostgreSQL, Redis and arq after timestamp normalization and browser installation. No external email sent. PDF text checked on Chromium.
- [ ] Production SMTP, provider narration, WeasyPrint on Linux and failure injection.

## Phase 4–7
- [x] Initial Chromium inspection of 1440 and 390 desktop/mobile landing views.
- [ ] Operational screens, all eight browser journeys, ownership and abuse paths.
- [ ] Cross-browser matrix, accessibility, translations and performance.
- [ ] Rebuild, release manifest, rollback rehearsal and production readiness.
