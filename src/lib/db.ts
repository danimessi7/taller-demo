import "server-only";
import { getPrisma } from "@/server/runtime";

export const prisma = getPrisma();
