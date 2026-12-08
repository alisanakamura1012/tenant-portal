import type { InquiryRow, InquiryStatus } from "@/src/lib/inquiries";

const SUMMARY_LENGTH = 60;

const STATUS_COLORS: Record<InquiryStatus, string> = {
  解決した: "border-green-200 bg-green-50 text-green-800",
  解決しなかった: "border-amber-200 bg-amber-50 text-amber-900",
  該当なし: "border-brand-200 bg-brand-50 text-brand-800",
  緊急: "border-red-200 bg-red-50 text-red-800",
  未回答: "border-slate-200 bg-slate-50 text-slate-600",
};

// 回答の最初の部分だけを返す（AI は呼ばない）
function summarize(answer: string | null): string {
  if (answer === null) return "（回答を作れませんでした）";
  const chars = [...answer.replace(/\s+/g, " ")];
  return chars.length > SUMMARY_LENGTH ? `${chars.slice(0, SUMMARY_LENGTH).join("")}…` : chars.join("");
}

// データベースの UTC の日時を、日本時間にする（例：2026/12/07 10:05）
const formatDate = (utc: string) =>
  new Date(`${utc.replace(" ", "T")}Z`).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

// 質問の一覧。0件なら、表の代わりに emptyMessage を出す
export function InquiryTable({ inquiries, emptyMessage }: { inquiries: InquiryRow[]; emptyMessage: string }) {
  if (inquiries.length === 0) {
    return (
      <p className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
        {emptyMessage}
      </p>
    );
  }
  return (
    <>
      <p className="mt-6 text-sm text-slate-500">{inquiries.length}件</p>
      {/* 幅のせまい画面では、表だけを横に動かせるようにする */}
      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-xs">
        <table className="w-full min-w-3xl text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">日時</th>
              <th scope="col" className="px-4 py-3 font-medium">質問</th>
              <th scope="col" className="px-4 py-3 font-medium">回答の要約</th>
              <th scope="col" className="px-4 py-3 font-medium">状態</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {inquiries.map(({ id, created_at, question, answer, status }) => (
              <tr key={id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">{formatDate(created_at)}</td>
                <td data-col="question" className="w-2/5 px-4 py-3 font-medium break-words whitespace-pre-line">{question}</td>
                <td className="w-2/5 px-4 py-3 break-words text-slate-600">{summarize(answer)}</td>
                <td data-col="status" className="px-4 py-3 whitespace-nowrap">
                  <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[status]}`}>
                    {status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
