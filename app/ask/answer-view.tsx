import type { ReactNode } from "react";
import type { Answer } from "@/src/schemas/answer";
import { Icon } from "../icon-set";

// POST /api/ask が返す形。根拠には、サーバが入れた題が付く
export type AskResult = Omit<Answer, "sources"> & {
  sources: { page: number; title: string; quote: string | null }[];
};

// 緊急と急ぎのときに、分類の横に付ける印
function UrgencyBadge({ urgency }: { urgency: Answer["urgency"] }) {
  if (urgency === "low") return null;
  const high = urgency === "high";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
        high ? "bg-red-50 text-red-700 ring-red-200" : "bg-white text-slate-700 ring-slate-300"
      }`}
    >
      <Icon name={high ? "alert" : "clock"} className="size-3.5" />
      {high ? "緊急" : "急ぎ"}
    </span>
  );
}

// 回答と根拠の表示。children は、いちばん下に出すもの（「解決した」のボタンなど）
export function AnswerView({ result, children }: { result: AskResult; children?: ReactNode }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white shadow-xs">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800">
          <Icon name="sparkle" className="size-4" />
          回答
        </h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {result.category}
        </span>
        <UrgencyBadge urgency={result.urgency} />
      </header>
      <p className="px-5 py-4 text-base leading-7 break-words whitespace-pre-line">{result.answer}</p>
      <div className="px-5 pb-5">
        <h3 className="text-xs font-medium text-slate-500">根拠</h3>
        {result.sources.length === 0 ? (
          <p className="mt-1 text-sm text-slate-700">なし</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {result.sources.map(({ page, title, quote }) => (
              <li key={page} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <Icon name="book" className="size-4 text-brand-700" />
                  <span className="tabular-nums">p.{page}</span>
                  {title}
                </p>
                {quote && (
                  <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-3 text-sm leading-6 break-words whitespace-pre-line text-slate-600">
                    {quote}
                  </blockquote>
                )}
                {/* 新しいタブで開き、このタブの回答を残す */}
                <a
                  href={`/manual#p${page}`}
                  target="_blank"
                  rel="noopener"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md py-1 text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
                >
                  {`マニュアルの p.${page} を開く`}
                  <Icon name="external" className="size-4" />
                  <span className="sr-only">（新しいタブで開きます）</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
    </article>
  );
}
