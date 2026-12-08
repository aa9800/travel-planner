// node --test also loads this file on its own; testEnv keeps that import harmless.
import "./testEnv.js";
import { getDbPool } from "../../src/database/mysql.js";

// Replaces the pool's query methods so repository code runs without MySQL.
// handler(sql, params) returns the mysql2 result tuple, e.g. [rows].
// calls also records transaction boundaries as { sql: "BEGIN" | "COMMIT" | "ROLLBACK" }.
export function installFakeDb(handler) {
  const pool = getDbPool();
  const calls = [];
  const execute = async (sql, params = []) => {
    calls.push({ sql, params });
    return (await handler(sql, params)) ?? [[]];
  };
  const connection = {
    execute,
    query: execute,
    beginTransaction: async () => {
      calls.push({ sql: "BEGIN", params: [] });
    },
    commit: async () => {
      calls.push({ sql: "COMMIT", params: [] });
    },
    rollback: async () => {
      calls.push({ sql: "ROLLBACK", params: [] });
    },
    release() {},
  };

  pool.execute = execute;
  pool.query = execute;
  pool.getConnection = async () => connection;

  return calls;
}
