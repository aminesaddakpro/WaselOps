import "dotenv/config";
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const u = await p.user.findUnique({ where: { email: "admin@waselops.example" }, select: { id:true, isPlatformAdmin:true, failedLoginCount:true, lockedUntil:true, memberships:{select:{id:true}} } });
console.log(JSON.stringify(u, null, 2));
await p.$disconnect();
