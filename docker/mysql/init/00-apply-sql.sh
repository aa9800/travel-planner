#!/bin/bash
# Runs once, on an empty data volume only. Applies every migration and demo seed in order.
# The image entrypoint sources this file (mode 0644), so docker_process_sql is available
# and any failing statement stops the entrypoint.
for f in /sql/*.sql; do
  echo "[init] applying $(basename "$f")"
  docker_process_sql --default-character-set=utf8mb4 < "$f"
done
# Health check waits for this marker, so a half-initialised volume never reports healthy.
touch /var/lib/mysql/.tripflow-init-done
echo "[init] done"
