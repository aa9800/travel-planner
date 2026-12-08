#!/bin/bash
# Runs once, on an empty data volume only. Applies every migration and demo seed in order.
# The image entrypoint sources this file when it is not executable and runs it as a child
# process when it is (bind mounts from Windows usually look executable). Both paths work:
# sourced, docker_process_sql is available; run as a child, the mysql client talks to the
# entrypoint's temporary server over its socket.
# Any failure stops here, before the marker, so a broken volume never reports healthy.
set -eo pipefail

run_sql() {
  if declare -F docker_process_sql >/dev/null; then
    docker_process_sql --default-character-set=utf8mb4
  else
    MYSQL_PWD="${MYSQL_ROOT_PASSWORD}" mysql --protocol=socket -uroot \
      --default-character-set=utf8mb4 "${MYSQL_DATABASE}"
  fi
}

for f in /sql/*.sql; do
  echo "[init] applying $(basename "$f")"
  run_sql < "$f"
done

# Health check waits for this marker.
touch /var/lib/mysql/.tripflow-init-done
echo "[init] done"
