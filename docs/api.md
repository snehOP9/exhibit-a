# HTTP API

The [OpenAPI document](openapi.json) lists the request shapes. Send calls to the web origin under `/api/v1`. Keep cookies in the same browser session. Use JSON for writes, supply the exact web Origin and generate an independent Idempotency-Key for each new case or trial. Reuse that key only when retrying the same request.

| Request | Purpose |
| --- | --- |
| GET /health | Check storage, queue and model availability |
| GET /schema and GET /models | Fetch intake constraints and published models |
| POST /cases/preview-ruling | Preview a complete synthetic profile |
| POST /cases | Create a private draft |
| POST /cases/{id}/trials | Start an examination or appeal |
| GET /trials/{id} | Recover a trial snapshot |
| GET /trials/{id}/events | Stream events and resume with Last-Event-ID |
| GET /trials/{id}/file.pdf | Download the private report |
| POST /cases/{id}/share-preview | Review the public representation |
| POST /cases/{id}/share | Publish or revoke a record |
| DELETE /cases/{id} | Remove access to the record |

An unrelated session gets 404 for private data. The error envelope includes a code and request ID. Save the ID when reporting a failure. Do not send cookie values, authentication links or profile data. The integration tests in `tests/test_api.py` include replay, preview validation, ownership and redaction examples.
