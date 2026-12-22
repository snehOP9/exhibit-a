# Exhibit A

Exhibit A lets you examine a lending classifier using a fictional applicant. Change a profile, run a trial, compare explanations and appeal the ruling. The verdict evaluates the model's decision. Never enter real personal or financial information.

## Try the demo

Open [New case](https://exhibit-a-snehraunak.vercel.app/new), use the sample values, then confirm the synthetic-data notice. The trial shows the prediction, possible changes, competing explanations and an audit. Open the Case File for an accessible HTML report or a PDF. Sharing is optional. Revoke a link from Share and delete the case from your Docket.

The free API may take a minute to wake. The demo uses anonymous browser sessions and template narration. Its database expires on 21 January 2027. Export any synthetic results you want to keep.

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
