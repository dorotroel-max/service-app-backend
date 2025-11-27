import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

const {
  DB_HOST,
  DB_PORT,
  DB_USER,
  DB_PASSWORD,
  DB_DATABASE
} = process.env;

if (!DB_HOST || !DB_USER || !DB_DATABASE) {
  throw new Error("Missing DB env vars");
}

export const pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT ? parseInt(DB_PORT) : 3306,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
});
