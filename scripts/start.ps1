param([switch]$Bootstrap,[switch]$Train,[switch]$Build,[switch]$Dev)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:PYTHONPATH='ml;apps/api'
$env:OMP_NUM_THREADS='2'
$env:OPENBLAS_NUM_THREADS='1'
$env:NEXT_TELEMETRY_DISABLED='1'
function Assert-CommandSuccess { if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE)." } }
if ($Bootstrap) {
    if (!(Test-Path '.venv/Scripts/python.exe')) { uv venv --python 3.11.15; Assert-CommandSuccess }
    uv pip install --require-hashes -r requirements.lock
    Assert-CommandSuccess
    .venv\Scripts\python.exe scripts/setup.py
    Assert-CommandSuccess
    npm.cmd --prefix apps/web ci
    Assert-CommandSuccess
    npm.cmd --prefix apps/web run generate
    Assert-CommandSuccess
    .venv\Scripts\python.exe scripts/assets.py
    Assert-CommandSuccess
    .venv\Scripts\python.exe -m playwright install chromium firefox webkit
    Assert-CommandSuccess
}
docker compose up -d --wait db redis
Assert-CommandSuccess
.venv\Scripts\alembic.exe -c apps/api/alembic.ini upgrade head
Assert-CommandSuccess
if ($Train) {
    foreach ($job in @('generate','train','evaluate')) {
        .venv\Scripts\python.exe -m "exhibit_ml.$job"
        Assert-CommandSuccess
    }
    .venv\Scripts\python.exe scripts/package_models.py
    Assert-CommandSuccess
}
$modelVersion = (Get-Content -Raw -LiteralPath config/model.yaml | ConvertFrom-Json).version
if (!(Test-Path "artifacts/exhibit-a-unaware/$modelVersion/card.json")) {throw 'Run scripts/start.ps1 -Train -Build to prepare model artifacts.'}
if ($Build -or (!$Dev -and !(Test-Path 'apps/web/.next/BUILD_ID'))) { npm.cmd --prefix apps/web run build; Assert-CommandSuccess }
New-Item -ItemType Directory -Path '.local' -Force | Out-Null
$api = Start-Process -FilePath '.venv\Scripts\python.exe' -ArgumentList '-m','uvicorn','app.main:app','--no-access-log' -WindowStyle Hidden -RedirectStandardError '.local/api.err.log' -RedirectStandardOutput '.local/api.log' -PassThru
$worker = Start-Process -FilePath '.venv\Scripts\arq.exe' -ArgumentList 'app.workers.WorkerSettings' -WindowStyle Hidden -RedirectStandardError '.local/worker.err.log' -RedirectStandardOutput '.local/worker.log' -PassThru
try {
    for ($i=0;$i -lt 90;$i++) {
        try { $health=Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health'; if ($health.status -eq 'ok') {break} } catch {Start-Sleep -Seconds 1}
    }
    if ($api.HasExited -or $worker.HasExited -or !$health) { throw 'Startup failed. See .local logs.' }
    if ($Dev) {npm.cmd --prefix apps/web run dev -- --hostname 127.0.0.1} else {npm.cmd --prefix apps/web run start -- --hostname 127.0.0.1}
} finally {
    foreach ($proc in @($api,$worker)) { if (!$proc.HasExited) { & taskkill.exe /PID $proc.Id /T /F } }
}
