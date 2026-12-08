import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { dbConfig } from "./db-config.mjs";

const email = process.env.ADMIN_EMAIL?.trim();
const password = process.env.ADMIN_PASSWORD;
const reset = process.argv.includes("--reset");

if (!email || !password || password.length < 12) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in the environment.");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
const connection = await mysql.createConnection(dbConfig);

try {
  const [existing] = await connection.query("SELECT id FROM users WHERE email = ?", [email]);

  if (existing.length > 0) {
    if (!reset) {
      console.error(`${email} already exists. Re-run with --reset to replace its password and make it an active admin.`);
      process.exitCode = 1;
    } else {
      await connection.query(
        "UPDATE users SET password_hash = ?, status = 'active', role = 'admin', updated_at = NOW() WHERE email = ?",
        [hash, email],
      );
      console.log(`Reset admin ${email}.`);
    }
  } else {
    await connection.query(
      `INSERT INTO users (email, password_hash, nickname, provider, status, role, created_at, updated_at)
       VALUES (?, ?, '관리자', 'local', 'active', 'admin', NOW(), NOW())`,
      [email, hash],
    );
    console.log(`Created admin ${email}.`);
  }
} finally {
  await connection.end();
}
