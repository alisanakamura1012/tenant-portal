import { z } from "zod";

// POST /api/feedback で受け取る形。resolved は、解決したなら true、しなかったなら false
export const FeedbackSchema = z.object({
  inquiry_id: z.number().int().min(1),
  resolved: z.boolean(),
});
