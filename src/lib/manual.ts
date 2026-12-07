import { getDb } from "@/src/lib/db";

// マニュアルの1ページ
export type ManualPage = { page: number; title: string; content: string };

// AI に渡すページの数の上限（docs/api.md）
const MAX_PAGES = 3;

// 文字を size 文字ずつ、1文字ずらしながら切る（例：「土曜日」を2文字ずつ →「土曜」「曜日」）
function slice(text: string, size: number): string[] {
  if (text.length <= size) return [text];
  return Array.from({ length: text.length - size + 1 }, (_, i) => text.slice(i, i + size));
}

// 文から、くらべるための言葉を取り出す。ひらがなと数字だけの部分は、どのページにもあるので使わない
function extractWords(text: string): Set<string> {
  // NFKC で、半角のカタカナなどをそろえる（scripts/seed.mts がマニュアルに行うのと同じ）
  const normalized = text.normalize("NFKC").toLowerCase();

  // 漢字2文字以上の続きは、2文字ずつ
  const kanji = (normalized.match(/[\p{Script=Han}]{2,}/gu) ?? []).flatMap((w) => slice(w, 2));
  // 漢字1文字だけの言葉（「鍵を」の「鍵」）。「使えます」の「使」のように、送りがなが続くものは除く
  const singleKanji =
    normalized.match(/(?<!\p{Script=Han})\p{Script=Han}(?=[をがはにのでもと]|[^\p{Script=Han}ぁ-ん]|$)/gu) ?? [];
  // カタカナは、2文字ずつだと「コンセント」と「センター」のような別の言葉が重なりやすいので、3文字ずつ
  const katakana = (normalized.match(/[ァ-ヺー]{2,}/g) ?? []).flatMap((w) => slice(w, 3));
  // 英字を含む言葉（「aed」など）
  const alphabet = normalized.match(/[a-z0-9]*[a-z][a-z0-9]+/g) ?? [];

  return new Set([...kanji, ...singleKanji, ...katakana, ...alphabet]);
}

// そのビルのマニュアルの全ページを、番号の順に返す
export async function getManualPages(buildingId: number): Promise<ManualPage[]> {
  const { results } = await getDb()
    .prepare("SELECT page, title, content FROM manual_pages WHERE building_id = ? ORDER BY page")
    .bind(buildingId)
    .all<ManualPage>();
  return results;
}

// そのビルのマニュアルから、質問に近いページを、近い順に3つまで選ぶ。同じ言葉が1つもなければ空
export async function searchManual(buildingId: number, question: string): Promise<ManualPage[]> {
  const pages = await getManualPages(buildingId);
  const questionWords = [...extractWords(question)];

  // 質問と同じ言葉が、本文にあれば1点、題にあればもう1点
  const score = ({ title, content }: ManualPage) => {
    const countMatches = (words: Set<string>) => questionWords.filter((w) => words.has(w)).length;
    return countMatches(extractWords(content)) + countMatches(extractWords(title));
  };

  return pages
    .map((page) => ({ page, score: score(page) }))
    .filter((scored) => scored.score > 0)
    .sort((a, b) => b.score - a.score) // 同じ点なら、ページの順のまま
    .slice(0, MAX_PAGES)
    .map((scored) => scored.page);
}
