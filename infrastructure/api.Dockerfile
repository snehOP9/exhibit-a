FROM python:3.11.15-slim-bookworm@sha256:d29f48a31a8b408ed19272ca1e7b10ebae13b240a27e862d3d4217c528e2e0c3
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/srv/apps/api:/srv/ml OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
COPY infrastructure-linux.txt .
RUN pip install --no-cache-dir --require-hashes -r infrastructure-linux.txt
COPY apps/api apps/api
COPY apps/web/public/fonts apps/web/public/fonts
COPY ml ml
COPY config config
COPY prompts prompts
COPY release/ /tmp/release/
RUN cd /tmp/release && sha256sum -c models.sha256 && tar -xzf models.tar.gz -C /srv
RUN useradd --create-home --uid 10001 exhibit
USER exhibit
CMD ["gunicorn","-k","uvicorn_worker.UvicornWorker","--bind","0.0.0.0:8000","--timeout","150","app.main:app"]
