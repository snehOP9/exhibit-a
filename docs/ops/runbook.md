# Demo operations

## Release

1. Run the checks in the [release evidence](../release-checklist.md). Check the archive digest against `release/models.sha256`. Preserve a trusted copy of the old release and database schema before changing versions.
2. Review the existing Render Blueprint sync for the intended private repository commit. Automatic sync and deployments are disabled. Reject resource replacement, public database access or a plan change unless explicitly authorized. The API startup script applies Alembic migrations before serving requests.
3. Confirm the correct web origin in Render and API origin in Vercel. From `apps/web`, deploy with `vercel deploy --prod --skip-domain`. Test `/new` and `/api/v1/health` on the staged URL using `vercel curl`. Promote the verified deployment.
4. Run `PYTHONPATH=ml .venv/bin/python scripts/smoke.py https://exhibit-a-snehraunak.vercel.app` from the repository root. The script creates and removes a private synthetic record. Check the public site separately without provider authentication.

## Triage and rollback

Anonymous demo checks run daily through 5 January 2027. Record initial failures as well as the time to recover. The browser retries GET queries with unstructured gateway errors (502, 503 or 504) after 3, 6, 12, 24 and 45 seconds. A longer numeric Retry-After can extend each wait up to 45 seconds. A value over 45 seconds stops automatic retries. Writes, access denials and structured application errors stay outside that policy.

For a slow first request, inspect the Render deploy state and allow the free instance to wake. Compare direct and proxied health responses. If only the latter fails, verify API_ORIGIN at web build time. For a rejected write, check the exact origin and session cookie. For stalled trials, check queue connectivity, worker status, memory and outstanding jobs. Redact request data before sharing logs.

For a web regression, promote the previous working deployment. For an API regression, pause new trials and redeploy the previous compatible image with its matching model bundle. Check the recorded Alembic revision against the older code first. Never run a destructive migration against the live database to force compatibility. Restore an available logical backup into an isolated instance and verify ownership, model version, event order and revocations before switching. If no compatible snapshot exists, leave writes disabled and prepare a forward fix.

To rehearse a restore locally, use an idle Compose project with synthetic records. Run `python scripts/restore_drill.py` from the repository root. It streams a logical dump through memory, restores a temporary database, compares revision, registry, counts and ownership, then drops the temporary database. This checks the local restore path only.

The free database expires on 21 January 2027. This environment has no guaranteed backups. Before that date, retire the demo or arrange an authorized replacement. Update NEXT_PUBLIC_DEMO_END and rebuild the web app whenever the expiry changes.
