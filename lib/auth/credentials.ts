import { z } from "zod";
import bcrypt from "bcryptjs";

// Single admin account, env-var only — no signup flow, no user table. See
// SPEC.md's Access model.
const ownerEnvSchema = z.object({
  OWNER_EMAIL: z.email(),
  OWNER_PASSWORD_HASH: z.string().min(1),
});

export const loginInputSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export async function verifyOwnerCredentials(email: string, password: string): Promise<boolean> {
  const env = ownerEnvSchema.safeParse({
    OWNER_EMAIL: process.env.OWNER_EMAIL,
    OWNER_PASSWORD_HASH: process.env.OWNER_PASSWORD_HASH,
  });
  if (!env.success) return false;
  if (email.toLowerCase() !== env.data.OWNER_EMAIL.toLowerCase()) return false;
  return bcrypt.compare(password, env.data.OWNER_PASSWORD_HASH);
}
