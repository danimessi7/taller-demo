import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

export async function GET() {
  const business = await prisma.business.findUnique({ where: { id: 1 }, select: { logoPath: true, updatedAt: true } });
  if (!business?.logoPath) return new Response(null, { status: 404 });
  try {
    const file = path.basename(business.logoPath);
    const data = await readFile(path.join(process.cwd(), "data", "uploads", file));
    const ext = file.split(".").pop() ?? "png";
    return new Response(data, {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "no-cache",
        // Un SVG subido no puede ejecutar scripts
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
