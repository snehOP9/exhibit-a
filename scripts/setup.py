import secrets
from pathlib import Path

if not Path(".env").exists():
    password = secrets.token_hex(24)
    values = {
        "POSTGRES_PASSWORD": password,
        "SIGNING_SECRET": secrets.token_hex(32),
        "SESSION_SECRET": secrets.token_hex(32),
        "DATABASE_URL": f"postgresql+asyncpg://postgres:{password}@127.0.0.1:55432/exhibit",
    }
    Path(".env").write_text(
        "\n".join(
            x + values.get(x.split("=")[0], "")
            for x in Path(".env.example").read_text().splitlines()
        )
        + "\n"
    )
