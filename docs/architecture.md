# Architecture and privacy

Browser requests reach Next.js on Vercel. Next rewrites API paths to FastAPI on Render. The browser uses a first-party session cookie. A fresh response nonce authorizes scripts on each page. Shared pages fetch the current public record so revocation takes effect on retrieval.

PostgreSQL holds cases, model versions, event order, verdicts and publication state. A trial request persists work before the arq worker processes it. The queue uses Redis 7 locally and the managed Key Value service on Render. The free deployment runs one worker job at a time inside the API. A periodic reconciliation task checks outstanding jobs. Sleeping instances cannot run scheduled cleanup until awake.

The worker loads the verified models from the image and emits evidence and verdicts. Template narration is the default. The public demo has no mail or hosted narration credentials. The case file renderer uses Linux fonts and WeasyPrint. The application suppresses HTTP access logs and hashes session identifiers. Infrastructure providers may separately retain request metadata.

## Data handling

Use fictional values only. Private cases are associated with a browser session. Clearing the cookie loses anonymous access. Export the report or delete the record before clearing storage. Preview a share before publishing. Treat the link as public. Revocation prevents new retrieval and cannot remove a recipient's earlier downloads. The synthetic training bundle contains no case records. Application secrets, developer mail and local test traces stay outside version control.
