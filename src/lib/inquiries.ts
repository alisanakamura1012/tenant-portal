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

// 一覧に出す状態。決まりは docs/db.md の「質問の状態」
export type InquiryStatus = "解決した" | "解決しなかった" | "該当なし" | "緊急" | "未回答";

export type InquiryRow = {
  id: number;
  question: string;
  answer: string | null;
  created_at: string; // UTC の 'YYYY-MM-DD HH:MM:SS'
  status: InquiryStatus;
};

// そのビルの質問に、状態を付けて、新しい順に並べる。状態は、上から順に当てはまるものにする
const SELECT_INQUIRIES = `SELECT id, question, answer, created_at,
    CASE
      WHEN urgency = 'high' THEN '緊急'
      WHEN resolved = 1 THEN '解決した'
      WHEN resolved = 0 THEN '解決しなかった'
      WHEN answer IS NOT NULL AND source_page IS NULL THEN '該当なし'
      ELSE '未回答'
    END AS status
  FROM inquiries WHERE building_id = ? ORDER BY created_at DESC, id DESC`;

// そのビルの質問を、新しい順にすべて返す
export async function listInquiries(buildingId: number): Promise<InquiryRow[]> {
  const { results } = await getDb().prepare(SELECT_INQUIRIES).bind(buildingId).all<InquiryRow>();
  return results;
}

// 質問か回答に、keyword を含むものだけを返す。英字の大文字と小文字は区別しない。keyword が空なら、すべて返す
export function searchInquiries(inquiries: InquiryRow[], keyword: string): InquiryRow[] {
  const matches = (text: string | null) => text?.toLowerCase().includes(keyword.toLowerCase()) ?? false;
  return inquiries.filter(({ question, answer }) => matches(question) || matches(answer));
}

// 解決率 ＝ 解決した ÷（解決した ＋ 解決しなかった ＋ 該当なし）。例：「60%（3/5）」。分母が0なら「—」
export function formatResolutionRate(inquiries: InquiryRow[]): string {
  const count = (...statuses: InquiryStatus[]) => inquiries.filter((i) => statuses.includes(i.status)).length;
  const resolved = count("解決した");
  const total = count("解決した", "解決しなかった", "該当なし");
  return total === 0 ? "—" : `${Math.round((resolved / total) * 100)}%（${resolved}/${total}）`;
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
