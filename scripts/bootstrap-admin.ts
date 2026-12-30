/**
 * Create the platform administrator, or promote an existing account.
 *
 * Reads SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD and SUPER_ADMIN_NAME. There is no default password.
 * An existing account keeps its own password.
 *
 *   npm run bootstrap:admin
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD ?? "";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Set SUPER_ADMIN_EMAIL to a valid address.");

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, isPlatformAdmin: true } });
  if (existing) {
    if (!existing.isPlatformAdmin) await prisma.user.update({ where: { id: existing.id }, data: { isPlatformAdmin: true } });
    console.log(`${email} is a platform administrator. The password was not changed.`);
    return;
  }

  if (password.length < 12 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    throw new Error("Set SUPER_ADMIN_PASSWORD: at least 12 characters, with a letter and a digit.");
  }
  await prisma.user.create({
    data: {
      email,
      name: process.env.SUPER_ADMIN_NAME?.trim() || "Administrateur",
      passwordHash: await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
      isPlatformAdmin: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`Platform administrator created: ${email}. Sign in at /login, then remove SUPER_ADMIN_PASSWORD from .env.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
