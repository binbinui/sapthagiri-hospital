/** Shared server types and environment bindings. */

import type { Db } from "./db";

export type Role = "admin" | "doctor" | "nurse" | "receptionist" | "pharmacist" | "patient";

export const STAFF_ROLES: Role[] = ["admin", "doctor", "nurse", "receptionist", "pharmacist"];

export interface Env {
  DB: Db;
  SESSION_SECRET: string;
}

export interface AuthUser {
  userId: number;
  role: Role;
  username: string;
  fullName: string;
  patientId: number | null;
  doctorId: number | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { user: AuthUser | null };
};

export interface UserRow {
  user_id: number;
  role: Role;
  username: string;
  phone: string | null;
  email: string | null;
  password_hash: string;
  password_salt: string;
  full_name: string;
  patient_id: number | null;
  doctor_id: number | null;
  public_key: string | null;
  wrapped_private_key: string | null;
  kdf_salt: string | null;
}

/** Shape returned to the browser after login; never includes password material. */
export function publicUser(u: UserRow) {
  return {
    userId: u.user_id,
    role: u.role,
    username: u.username,
    fullName: u.full_name,
    patientId: u.patient_id,
    doctorId: u.doctor_id,
    hasKeys: !!u.public_key,
    publicKey: u.public_key,
    wrappedPrivateKey: u.wrapped_private_key,
    kdfSalt: u.kdf_salt,
  };
}
