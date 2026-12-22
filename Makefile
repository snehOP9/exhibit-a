PYTHON := .venv/bin/python
BIN := .venv/bin
NPM := npm --prefix apps/web
export PYTHONPATH := ml:apps/api
export OPENBLAS_NUM_THREADS := 1
export OMP_NUM_THREADS := 2
export NEXT_TELEMETRY_DISABLED := 1
.PHONY: bootstrap migrate seed train dev worker api test integration lint typecheck build start compose
bootstrap:
	uv venv --python 3.11.15
	uv pip install --require-hashes -r infrastructure-linux.txt
	$(PYTHON) scripts/setup.py
	$(NPM) ci
	$(NPM) run generate
	$(PYTHON) scripts/assets.py
	docker compose up -d --wait db redis
migrate:
	$(BIN)/alembic -c apps/api/alembic.ini upgrade head
seed:
	$(PYTHON) -m exhibit_ml.generate
train:
	$(PYTHON) -m exhibit_ml.train
	$(PYTHON) -m exhibit_ml.evaluate
	$(PYTHON) scripts/package_models.py
api:
	$(BIN)/uvicorn app.main:app --no-access-log
worker:
	$(BIN)/arq app.workers.WorkerSettings
dev:
	$(NPM) run dev
test:
	$(PYTHON) -m pytest ml/tests
	$(NPM) test
integration:
	$(PYTHON) -m pytest tests
	$(NPM) run e2e
lint:
	$(BIN)/ruff check apps/api ml scripts tests
	$(NPM) run lint
typecheck:
	$(NPM) run typecheck
build:
	$(NPM) run build
start:
	$(NPM) start
compose:
	docker compose -f compose.yaml -f infrastructure/compose.app.yaml up --build
