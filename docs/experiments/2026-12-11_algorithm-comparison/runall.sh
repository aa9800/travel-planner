#!/bin/bash
# Usage: runall.sh <label> <apiDir>
set -e
B=$(dirname "$0")
docker exec -i tripflow-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE travel_bench; CREATE DATABASE travel_bench CHARACTER SET utf8mb4;" && mysql -uroot -p"$MYSQL_ROOT_PASSWORD" travel_bench' < "$B/snapshot.sql" 2>&1 | grep -v Warning || true
U=$(docker exec tripflow-mysql printenv MYSQL_USER); P=$(docker exec tripflow-mysql printenv MYSQL_PASSWORD)
env -i PATH="$PATH" HOME="$HOME" TRIPFLOW_SKIP_DOTENV=1 NODE_ENV=test MYSQL_HOST=127.0.0.1 MYSQL_PORT=3306 MYSQL_USER="$U" MYSQL_PASSWORD="$P" MYSQL_DATABASE=travel_bench \
  node "$B/run.mjs" "$2" "$B/out-$1.json"
