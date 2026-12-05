#!/bin/bash
# Runs once, on an empty data volume only. Applies every migration and demo seed in order.
# docker_process_sql comes from the image entrypoint, which sources this file.
set -e
for f in /sql/*.sql; do
  echo "[init] applying $(basename "$f")"
  docker_process_sql --default-character-set=utf8mb4 < "$f"
done
