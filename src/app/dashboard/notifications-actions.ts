"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuthApi } from "@/lib/auth/context";

export async function markNotificationRead(id: string): Promise<void> {
  const ctx = await requireAuthApi();
  await prisma.notification.updateMany({
    where: { id, userId: ctx.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/dashboard", "layout");
}

export async function markAllNotificationsRead(): Promise<void> {
  const ctx = await requireAuthApi();
  await prisma.notification.updateMany({
    where: { userId: ctx.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/dashboard", "layout");
}

export async function deleteNotification(id: string): Promise<void> {
  const ctx = await requireAuthApi();
  await prisma.notification.deleteMany({ where: { id, userId: ctx.user.id } });
  revalidatePath("/dashboard", "layout");
}
