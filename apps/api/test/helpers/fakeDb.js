// node --test also loads this file on its own; testEnv keeps that import harmless.
import "./testEnv.js";
import { getDbPool } from "../../src/database/mysql.js";

// Replaces the pool's query methods so repository code runs without MySQL.
// handler(sql, params) returns the mysql2 result tuple, e.g. [rows].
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
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release() {},
  };

  pool.execute = execute;
  pool.query = execute;
  pool.getConnection = async () => connection;

  return calls;
}
