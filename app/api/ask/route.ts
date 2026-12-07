import { readCookie } from "@/src/lib/cookies";
import { detectEmergency } from "@/src/lib/emergency";
import { apiError } from "@/src/lib/errors";
import { saveInquiry } from "@/src/lib/inquiries";
import { generateAnswer } from "@/src/lib/llm";
import { searchManual, type ManualPage } from "@/src/lib/manual";
import { maskPersonalInfo, restorePersonalInfo } from "@/src/lib/masking";
import { getSession } from "@/src/lib/session";
import type { Answer } from "@/src/schemas/answer";
import { AskSchema } from "@/src/schemas/ask";

const MAX_SOURCES = 2;
const MAX_QUOTE_LENGTH = 200;

// エラーの名前と番号だけを残す。くわしい文には、質問の文が入るおそれがあるため
function logError(message: string, error: unknown) {
  const { name, status } = error as { name?: string; status?: number };
  console.error(message, { name, status });
}

// 引用が、空白と改行の違いを除いて、本文と同じときだけ返す
function checkQuote(quote: string | null, content: string): string | null {
  const squash = (text: string) => text.replace(/\s/g, "");
  if (!quote || !squash(quote) || quote.length > MAX_QUOTE_LENGTH) return null;
  return squash(content).includes(squash(quote)) ? quote : null;
}

// AI の挙げた根拠から、選んだページにない番号と、同じ番号の2つ目を外し、題を入れる
function checkSources(sources: Answer["sources"], pages: ManualPage[]) {
  return sources
    .filter((source, i) => sources.findIndex((s) => s.page === source.page) === i)
    .flatMap(({ page, quote }) => {
      const found = pages.find((p) => p.page === page);
      return found ? [{ page, title: found.title, quote: checkQuote(quote, found.content) }] : [];
    })
    .slice(0, MAX_SOURCES);
}

// 根拠がない回答の代わりに出す、決まった文（docs/api.md）。center は「管理センター（電話番号）」
function fixedAnswer({ answer, urgency, category }: Answer, center: string): string {
  if (urgency === "high") {
    if (category === "火災・煙" || category === "けが・急病") return `すぐに119番に通報し、${center}にも電話してください。`;
    if (category === "防犯" || category === "安否確認") return `すぐに110番に通報し、${center}にも電話してください。`;
    return `すぐに${center}に電話してください。`;
  }
  if (urgency === "medium") return `${center}に連絡してください。`;
  if (answer.includes("ご案内していません")) {
    return `ガス、電気、消防設備の操作は、安全のため、このアプリではご案内していません。${center}にお問い合わせください。`;
  }
  return `この質問の答えは、このビルのマニュアルに見つかりませんでした。${center}にお問い合わせください。`;
}

// 質問に答える。順番は docs/api.md の「POST /api/ask の順番」のとおり
export async function POST(request: Request): Promise<Response> {
  const input = AskSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError(400, "INVALID_QUESTION", "質問を1〜500文字で入力してください。");

  let center = "管理センター";
  try {
    const session = await getSession(readCookie(request, "sid"));
    if (!session) {
      return apiError(
        401,
        "NOT_LOGGED_IN",
        "ログインしていないか、有効期限（24時間）が切れています。もう一度ログインしてください。",
      );
    }
    if (session.center_phone) center = `管理センター（${session.center_phone}）`;

    // ここから先は、伏せたあとの question だけを使う
    const { text: question, replacements } = maskPersonalInfo(input.data.question);
    const pages = await searchManual(session.building_id, question);

    let generated: Answer;
    try {
      generated = await generateAnswer({
        building: { name: session.building_name, center_phone: session.center_phone },
        pages,
        question,
      });
    } catch (error) {
      logError("AI の回答を受け取れませんでした", error);
      await saveInquiry({ session, question, answer: null });
      return apiError(
        503,
        "LLM_UNAVAILABLE",
        `ただいま回答を作れません。もう一度お試しいただくか、${center}にお問い合わせください。`,
      );
    }

    // 画面と同じ見分け方で、緊急の言葉があれば、AI の答えにかかわらず high にする（AI には送らないので、伏せる前の文で見る）
    if (detectEmergency(input.data.question)) generated = { ...generated, urgency: "high" };

    const sources = checkSources(generated.sources, pages);
    const answer = {
      answer: sources.length > 0 ? generated.answer : fixedAnswer(generated, center),
      urgency: generated.urgency,
      category: generated.category,
      source_page: sources[0]?.page ?? null,
      sources,
    };
    const inquiryId = await saveInquiry({ session, question, answer });

    // 元の値に戻すのは、記録したあと。戻した文は、画面に返すだけで保存しない
    return Response.json(
      { ...answer, answer: restorePersonalInfo(answer.answer, replacements) },
      { headers: { "X-Inquiry-Id": String(inquiryId) } },
    );
  } catch (error) {
    logError("質問の処理に失敗しました", error);
    return apiError(500, "INTERNAL_ERROR", `回答を作れませんでした。${center}にお問い合わせください。`);
  }
}
