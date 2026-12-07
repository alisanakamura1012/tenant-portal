import { getDb } from "@/src/lib/db";
import type { Session } from "@/src/lib/session";
import type { Answer } from "@/src/schemas/answer";

type Inquiry = {
  session: Session;
  question: string; // 個人情報を伏せたあとの質問
  answer: Pick<Answer, "answer" | "urgency" | "category" | "source_page"> | null; // 元の値に戻す前の回答。作れなかったら null
};

// 質問と回答を記録し、その id を返す
export async function saveInquiry({ session, question, answer }: Inquiry): Promise<number> {
  const row = await getDb()
    .prepare(
      `INSERT INTO inquiries (building_id, session_id, question, answer, urgency, category, source_page)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      session.building_id,
      session.id,
      question,
      answer?.answer ?? null,
      answer?.urgency ?? null,
      answer?.category ?? null,
      answer?.source_page ?? null,
    )
    .first<{ id: number }>();
  if (!row) throw new Error("質問を記録できませんでした");
  return row.id;
}

type Feedback = { session: Session; inquiryId: number; resolved: boolean };

// 解決したかどうかを記録する。もう入っていれば、最初の結果を残す（COALESCE は、空でない最初の値を選ぶ）。
// 自分のログインで送った質問があれば true、なければ false を返す
export async function saveFeedback({ session, inquiryId, resolved }: Feedback): Promise<boolean> {
  const row = await getDb()
    .prepare(
      `UPDATE inquiries SET resolved = COALESCE(resolved, ?)
       WHERE id = ? AND session_id = ? AND building_id = ? RETURNING id`,
    )
    .bind(resolved ? 1 : 0, inquiryId, session.id, session.building_id)
    .first<{ id: number }>();
  return row !== null;
}
