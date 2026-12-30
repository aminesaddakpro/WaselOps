import "server-only";
import { hash, verify } from "@node-rs/argon2";

// Argon2id defaults tuned for interactive login (OWASP recommendation: 19 MiB, t=2, p=1).
const OPTIONS = {
  algorithm: 2, // Argon2id
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password, OPTIONS);
  } catch {
    return false;
  }
}

export type PasswordCheck = { ok: true } | { ok: false; message: string };

export function checkPasswordStrength(password: string): PasswordCheck {
  if (password.length < 8) return { ok: false, message: "Le mot de passe doit contenir au moins 8 caractères." };
  if (password.length > 200) return { ok: false, message: "Le mot de passe est trop long." };
  if (!/[a-zA-Z]/.test(password)) return { ok: false, message: "Ajoutez au moins une lettre." };
  if (!/[0-9]/.test(password)) return { ok: false, message: "Ajoutez au moins un chiffre." };
  return { ok: true };
}
