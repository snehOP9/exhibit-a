# Implementation register • 21 Dec 2026
Updated 22 Dec 2026. The workspace contains the web app, API, worker, migrations and model artifacts. Use Node 24.24.0, npm 11.20.0, Python 3.11.15, PostgreSQL 16 and Redis 7. The exact web dependencies are in [npm.json](npm.json) and [the lockfile](../apps/web/package-lock.json). See [decisions](decisions.md) for the compatibility checks and [release evidence](release-checklist.md) for open gates. The original checklist below records the earlier workspace inventory.
## Planned tree
    .env.example .gitignore Makefile README.md compose.yaml requirements.txt .github/workflows/ci.yml
    config/{feature_schema,plausibility,rules,generator,model,narration,quotas}.yaml forbidden_terms.txt errors.json
    ml/exhibit_ml/{__init__,schema,generate,preprocess,train,evaluate,fairness,explain,counterfactual,verdict,loader}.py ml/tests/test_ml.py
    apps/api/{alembic.ini,migrations/env.py,migrations/versions/001_initial.py}
      app/{__init__,main,db,config,security,errors,cases,trials,events,public,models,auth,admin,exports,narration,workers}.py pdf/templates/case_file.html
    prompts/narration/{system,prosecutor,defense,expert,judge}.md
    apps/web/{package.json,package-lock.json,next.config.ts,tsconfig.json,tailwind.config.ts,postcss.config.mjs,eslint.config.mjs,playwright.config.ts}
      app/{layout,page,not-found,error,global-error,loading}.tsx sitemap.ts [..route]/page.tsx api/og/[slug]/route.ts
      components/{shell,ui,chart,wizard,trial,appeal,docket,hall,models,account,admin,method,landing}.tsx
      lib/{api,openapi,format,schema,stream,config}.ts scripts/gen-zod.ts messages/{en,hi}.json styles/globals.css
      public/{fonts,icons,recording.json} .storybook/main.ts tests/{components.stories.tsx,unit.test.ts,journeys.spec.ts}
    tests/{test_api.py,golden/verdicts.json} infrastructure/{api.Dockerfile,web.Dockerfile}
    docs/{plan,decisions,api,model-methodology,privacy-data-flow,runbook,release-checklist,design/system,design/motion,design/contrast}.md release.json
    data/synthetic/ artifacts/ (generated locally)
## Phase checklist and traceability
- [x] 0 · 1–3,20,30. Inventory, route and contract audit, decisions and frames. Empty workspace.
- [ ] 1 · 4,5,7,15–17,19,21,22. Web shell, fonts, design system, configuration, migration and infrastructure. Check install, type and blank DB.
- [ ] 2 · 8–10,20. ml, config, golden tests. Verify generator and both artifacts, check signed agreement and all rule combinations.
- [ ] 3 · 9–14,20–24. API, workers, narration, privacy. Test transactions, isolation, replay and failure recovery.
- [ ] 4 · 1–7,18. Landing, research, intake, Docket and trial. Verify replay against a real trial.
- [ ] 5 · 6,11,14,16,18,23,26,27. Appeal, public views, accounts, admin, export. Verify J1–J8 and privacy.
- [ ] 6 · 4,5,15–19,24–26. Responsive captures, motion, localization, axe and performance.
- [ ] 7 · 22–30. Rebuild, retest, inspect, record release limitations. No production publication assumed.
