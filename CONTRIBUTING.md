# Contributing to Exhibit A

Start with the [local setup](README.md#run-locally). Use synthetic examples throughout. Please keep each pull request focused on one change and include a short reproduction, the expected behavior and the tests you ran.

- For web changes, run lint, type checking, unit tests and a production build in `apps/web`. Check keyboard navigation, narrow layouts, reduced motion and both themes.
- For API changes, exercise the integration suite with a local database. Check ownership and replay, including a second browser session. Keep the OpenAPI document in sync.
- For model changes, retain the previous release, bump the version and compare the 30 golden profiles. Explain any changed verdicts before replacing expectations. Verify the archive before loading model files.

Keep credentials, real profiles, session data, email links and raw traces out of issues and pull requests. Report sensitive findings privately through the [author's contact page](https://snehraunak.in). Follow the [code of conduct](CODE_OF_CONDUCT.md).
