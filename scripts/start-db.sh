#!/usr/bin/env bash
set -euo pipefail

bin="$(pg_config --bindir)"
data="$HOME/.local/share/projet-jacques/postgres"
mkdir -p "$(dirname "$data")"

if [[ ! -f "$data/PG_VERSION" ]]; then
  password_file="$(mktemp)"
  trap 'rm -f "$password_file"' EXIT
  printf '%s\n' jacques_local > "$password_file"
  "$bin/initdb" -D "$data" -U jacques --auth=scram-sha-256 --pwfile="$password_file" --locale=C --encoding=UTF8
fi

if ! "$bin/pg_ctl" -D "$data" status >/dev/null; then
  "$bin/pg_ctl" -D "$data" -l "$data/server.log" -o "-h 127.0.0.1 -p 55432 -k $data" -w start
fi

export PGPASSWORD=jacques_local
if [[ "$("$bin/psql" -h 127.0.0.1 -p 55432 -U jacques -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = 'projet_jacques'")" != 1 ]]; then
  "$bin/createdb" -h 127.0.0.1 -p 55432 -U jacques projet_jacques
fi
