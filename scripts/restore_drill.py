"""Verify a local Compose database round trip without exporting rows to disk."""

import secrets
import subprocess

prefix = ["docker", "compose", "exec", "-T", "db"]
destination = "exhibit_drill_" + secrets.token_hex(8)


def run(*args, data=None):
    return subprocess.run(
        [*prefix, *args], input=data, stdout=subprocess.PIPE, check=True
    ).stdout


def check(database):
    query = """
    select version_num from alembic_version;
    select name, version, stage from models order by name;
    select count(*) from cases;
    select count(*) from trials;
    select count(*) from events;
    select count(*) from shares;
    select count(*) from trials t where t.last_seq <>
        (select count(*) from events e where e.trial_id = t.id);
    select count(*) from cases where num_nonnulls(user_id,session_id) <> 1;
    """
    return run("psql", "-U", "postgres", "-d", database, "-Atc", query)


if __name__ == "__main__":
    baseline = check("exhibit")
    archive = run("pg_dump", "-U", "postgres", "-Fc", "exhibit")
    run("createdb", "-U", "postgres", destination)
    try:
        run("pg_restore", "-U", "postgres", "-e", "-d", destination, data=archive)
        restored = check(destination)
        if baseline != restored or restored.splitlines()[-2:] != [b"0", b"0"]:
            raise RuntimeError("Restore mismatch or inconsistent events or ownership")
        print(restored.decode())
    finally:
        run("dropdb", "-U", "postgres", destination)
