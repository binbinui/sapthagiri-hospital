/** Thin, typed helpers over a MySQL connection pool. */

import type { Pool, ResultSetHeader } from "mysql2/promise";

export type Db = Pool;

export async function all<T>(db: Db, sql: string, ...params: unknown[]): Promise<T[]> {
  const [rows] = await db.query(sql, params);
  return rows as T[];
}

export async function one<T>(db: Db, sql: string, ...params: unknown[]): Promise<T | null> {
  const [rows] = await db.query(sql, params);
  const list = rows as T[];
  return list.length > 0 ? list[0] : null;
}

export async function run(db: Db, sql: string, ...params: unknown[]): Promise<ResultSetHeader> {
  const [result] = await db.query(sql, params);
  return result as ResultSetHeader;
}

export async function insert(db: Db, sql: string, ...params: unknown[]): Promise<number> {
  const result = await run(db, sql, ...params);
  return Number(result.insertId ?? 0);
}

/** MySQL string concatenation, so the joins read the same in every query. */
export const PATIENT_NAME = "CONCAT(p.first_name, ' ', p.last_name)";
