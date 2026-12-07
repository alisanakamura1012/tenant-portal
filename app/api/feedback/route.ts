import { readCookie } from "@/src/lib/cookies";
import { apiError } from "@/src/lib/errors";
import { saveFeedback } from "@/src/lib/inquiries";
import { getSession } from "@/src/lib/session";
import { FeedbackSchema } from "@/src/schemas/feedback";

// 解決したかどうかを記録する。順番は docs/api.md の「POST /api/feedback の順番」のとおり
export async function POST(request: Request): Promise<Response> {
  const input = FeedbackSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError(400, "INVALID_FEEDBACK", "送る内容が正しくありません。");

  try {
    const session = await getSession(readCookie(request, "sid"));
    if (!session) {
      return apiError(
        401,
        "NOT_LOGGED_IN",
        "ログインしていないか、有効期限（24時間）が切れています。もう一度ログインしてください。",
      );
    }

    const { inquiry_id: inquiryId, resolved } = input.data;
    const found = await saveFeedback({ session, inquiryId, resolved });
    if (!found) return apiError(404, "INQUIRY_NOT_FOUND", "この質問が見つかりませんでした。");
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("解決したかどうかの記録に失敗しました", error);
    return apiError(500, "INTERNAL_ERROR", "記録できませんでした。時間をおいて、もう一度お試しください。");
  }
}
