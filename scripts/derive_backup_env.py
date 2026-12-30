#!/usr/bin/env python3
"""Turn a PostgreSQL connection URL into the settings pg_dump needs.

Reads DATABASE_URL, writes a pgpass file, and appends PGHOST/PGPORT/PGUSER/
PGDATABASE to the GitHub Actions environment file. The password is written only
to the pgpass file and is never printed.
"""
from __future__ import annotations

import os
import sys
from urllib.parse import unquote, urlsplit


def derive(database_url: str) -> dict[str, str]:
    parsed = urlsplit(database_url.strip())
    if parsed.scheme not in ("postgres", "postgresql"):
        raise ValueError("DATABASE_URL must be a PostgreSQL connection URL")
    database = unquote(parsed.path.lstrip("/"))
    if not parsed.hostname or not parsed.username or not parsed.password or not database:
        raise ValueError("DATABASE_URL must include a host, user, password and database")
    # pg_dump needs a direct session. Neon's pooled hostname only differs by a
    # "-pooler" suffix on the first label.
    label, dot, rest = parsed.hostname.partition(".")
    if rest.endswith("neon.tech"):
        label = label.removesuffix("-pooler")
    values = {
        "PGHOST": f"{label}{dot}{rest}",
        "PGPORT": str(parsed.port or 5432),
        "PGUSER": unquote(parsed.username),
        "PGDATABASE": database,
        "PGPASSWORD": unquote(parsed.password),
    }
    if any(character in value for value in values.values() for character in "\r\n\0"):
        raise ValueError("DATABASE_URL contains control characters")
    return values


def passfile_line(values: dict[str, str]) -> str:
    def escape(value: str) -> str:
        return value.replace("\\", "\\\\").replace(":", "\\:")

    return ":".join(escape(values[key]) for key in ("PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"))


def main() -> int:
    try:
        values = derive(os.environ.get("DATABASE_URL", ""))
    except ValueError as error:
        print(f"::error::{error}.")
        return 1
    for key in ("PGHOST", "PGUSER", "PGPASSWORD"):
        print(f"::add-mask::{values[key]}")
    descriptor = os.open(os.environ["PGPASS_OUTPUT"], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
        handle.write(passfile_line(values) + "\n")
    with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as handle:
        for key in ("PGHOST", "PGPORT", "PGUSER", "PGDATABASE"):
            handle.write(f"{key}={values[key]}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
