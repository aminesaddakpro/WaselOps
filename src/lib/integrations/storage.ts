import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { env, integrations, isProd } from "@/lib/env";

/**
 * Image storage abstraction. With Cloudinary configured, uploads go to Cloudinary's authenticated
 * (signed) endpoint; otherwise files land in ./.uploads and are served by /api/uploads
 * (development only — production must configure real object storage).
 */

export type UploadResult = { url: string; provider: "cloudinary" | "local"; publicId?: string };

const ALLOWED = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

// Kept under the 4 MB server action body limit of next.config.ts.
const MAX_BYTES = 3.5 * 1024 * 1024;

/** The type announced by the browser proves nothing: check the first bytes of the file. */
function looksLike(type: string, b: Buffer): boolean {
  switch (type) {
    case "image/jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png":
      return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/webp":
      return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
    case "image/avif":
      return b.toString("latin1", 4, 12) === "ftypavif" || b.toString("latin1", 4, 12) === "ftypavis";
    default:
      return false;
  }
}

export class UploadError extends Error {}

export async function uploadImage(file: File, folder = "products"): Promise<UploadResult> {
  const ext = ALLOWED.get(file.type);
  if (!ext) throw new UploadError("Format d'image non supporté (JPEG, PNG, WebP ou AVIF).");
  if (file.size > MAX_BYTES) throw new UploadError("Image trop volumineuse (3,5 Mo maximum).");

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!looksLike(file.type, buffer)) throw new UploadError("Ce fichier n'est pas une image valide.");
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "");

  if (integrations.storage) {
    const cloud = env.CLOUDINARY_CLOUD_NAME;
    const signed = { folder: `waselops/${safeFolder}`, timestamp: String(Math.floor(Date.now() / 1000)) };
    const toSign = Object.entries(signed)
      .map(([k, v]) => `${k}=${v}`)
      .join("&");
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(buffer)], { type: file.type }), `upload.${ext}`);
    for (const [k, v] of Object.entries(signed)) form.append(k, v);
    form.append("api_key", env.CLOUDINARY_API_KEY);
    form.append("signature", createHash("sha1").update(toSign + env.CLOUDINARY_API_SECRET).digest("hex"));
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
      method: "POST",
      body: form,
    });
    if (!res.ok) throw new UploadError("Échec de l'envoi vers Cloudinary.");
    const data = (await res.json()) as { secure_url: string; public_id: string };
    return { url: data.secure_url, provider: "cloudinary", publicId: data.public_id };
  }

  // The local file route is disabled in production: refuse now rather than save a dead link.
  if (isProd) throw new UploadError("Le stockage d'images n'est pas configuré sur ce serveur.");

  const name = `${safeFolder}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  const dir = path.join(process.cwd(), ".uploads", safeFolder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(process.cwd(), ".uploads", name), buffer);
  return { url: `/api/uploads/${name}`, provider: "local" };
}

export function storageStatus() {
  return { configured: integrations.storage, provider: integrations.storage ? "cloudinary" : "local" };
}
