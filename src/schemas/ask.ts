import { z } from "zod";

// POST /api/ask で受け取る形。前後の空白を除いて、1〜500文字
export const AskSchema = z.object({
  question: z.string().trim().min(1).max(500),
});
