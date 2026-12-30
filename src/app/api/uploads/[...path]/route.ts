import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

/**
 * Development-only file server for locally stored uploads. In production, configure
 * Cloudinary (or compatible storage) so this route is never used.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Stockage local désactivé en production." }, { status: 404 });
  }

  const { path: segments } = await params;
  const relative = segments.join("/");
  if (!/^[\w-]+\/[\w-]+\.[a-z]+$/i.test(relative)) {
    return NextResponse.json({ error: "Chemin invalide." }, { status: 400 });
  }

  const ext = path.extname(relative).toLowerCase();
  const type = TYPES[ext];
  if (!type) return NextResponse.json({ error: "Type non supporté." }, { status: 415 });

  try {
    const file = await readFile(path.join(process.cwd(), ".uploads", relative));
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }
}
