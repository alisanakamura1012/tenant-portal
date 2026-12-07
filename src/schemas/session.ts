import { z } from "zod";

// POST /api/session で受け取る形。前後の空白を除き、大文字にそろえてから使う
export const LoginSchema = z.object({
  code: z.string().trim().toUpperCase().min(1).max(100),
});
