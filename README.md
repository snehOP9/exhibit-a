# Exhibit A

[Live demo](https://exhibit-a-snehraunak.vercel.app) · [Start a trial](https://exhibit-a-snehraunak.vercel.app/new) · [Watch the 60-second walkthrough](docs/demo/walkthrough.gif) · [Model card](docs/model_card.md)

Exhibit A lets you examine a lending classifier using a fictional applicant. Change a profile, run a trial, compare explanations and appeal the ruling. The verdict evaluates the model's decision. Never enter real personal or financial information.

![An example trial shows the model declining an application at 41.4% while the judge finds the evidence inconclusive under V8.](docs/demo/trial.png)

## Try the demo

Open [New case](https://exhibit-a-snehraunak.vercel.app/new), use the sample values, then confirm the synthetic-data notice. The trial shows the prediction, possible changes, competing explanations and an audit. Open the Case File for an accessible HTML report or a PDF. Sharing is optional. Revoke a link from Share and delete the case from your Docket.

The free API may take a minute to wake. The demo uses anonymous browser sessions and template narration. Its database expires on 21 January 2027. Export any synthetic results you want to keep.

## How a trial works

```mermaid
flowchart LR
    Browser --> Next[Next.js on Vercel]
    Next -->|Same-origin API| API[FastAPI on Render]
    API -->|Cases and history| DB[(PostgreSQL)]
    API -->|Queue| Redis[(Key Value)]
    Redis --> Worker[arq worker]
    Worker --> ML[LightGBM and explainers]
    ML --> Judge[Ordered verdict rules]
    Judge -->|Evidence and events| DB
    DB -->|Replay| API
    API -->|Server-sent events| Browser
```

The model issues a ruling. The trial then checks possible changes to the profile, compares feature explanations and audits group disparities. The first matching [verdict rule](docs/rules.md) decides the result. A model can decline a synthetic application while the judge finds the explanation too weak to support a conclusion.

## Run locally

Install Docker Compose and Python 3.11. From a fresh checkout, run the following commands in the repository root. Setup creates local credentials only when the file is absent. The API image verifies and unpacks the included synthetic release.

```sh
python scripts/setup.py
docker compose -f compose.yaml -f infrastructure/compose.app.yaml up --build
```

Open http://localhost:3000. PostgreSQL 16 and Redis 7 listen on loopback ports 55432 and 56379. The migration service runs before the API. Local mail links stay in `.local/mail`. Use the Linux API container for WeasyPrint.

For development and training, install uv, Node 24.24.0 and npm 11.20.0. On Windows run `./scripts/start.ps1 -Bootstrap -Train -Build` in PowerShell instead of bringing up the full container stack. On Linux use `make bootstrap migrate seed train`, then run `make api`, `make worker` and `make dev` in separate shells. Keep the previous model version when changing the generator.

## Verification

Run `make lint test build typecheck` with a prepared Linux environment. Run `make integration` with the local API, worker and web server running and Playwright browsers installed. Integration tests exercise a local mailbox and are restricted to local mode. The web tests default to localhost.

- [Release evidence](docs/release-checklist.md) and [runtime choices](docs/decisions.md)
- [Model card](docs/model_card.md), [rules](docs/rules.md) and [API](docs/api.md)
- [Architecture and privacy](docs/architecture.md) and [operations](docs/ops/runbook.md)

With the trained artifacts available, run `PYTHONPATH=ml .venv/bin/python scripts/golden.py` to check 30 synthetic profiles against the saved results. For the walkthrough, install the web dependencies and Playwright Chromium, start the local stack and run these commands from the repository root.

```sh
npm install --prefix .local/demo --ignore-scripts gifenc@1.0.3 pngjs@7.0.0
node tools/record-demo.cjs
```

## Limitations

The generator deliberately introduces a disparity. Measurements on these examples cannot establish real-world fairness. The bootstrap interval omits uncertainty in the calibrator, and plausible changes found by the search do not establish causality. Hindi copy still needs native review. See the [release manifest](release.json) for the deployed revisions and checksums.

## Credits and licenses

Created by [Sneh Raunak](https://snehraunak.in). The code uses the [MIT license](LICENSE). The synthetic dataset and generated model artifacts use [CC BY 4.0](release/LICENSE.md). See [third-party notices](apps/web/public/notices.txt) and [contribution guidelines](CONTRIBUTING.md).
