import type { ReactNode } from "react";
import type { Answer } from "@/src/schemas/answer";

// POST /api/ask が返す形。根拠には、サーバが入れた題が付く
export type AskResult = Omit<Answer, "sources"> & {
  sources: { page: number; title: string; quote: string | null }[];
};

// 回答と根拠の表示。children は、いちばん下に出すもの（「解決した」のボタンなど）
export function AnswerView({ result, children }: { result: AskResult; children?: ReactNode }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white shadow-xs">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
        <h2 className="text-sm font-semibold text-brand-800">回答</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {result.category}
        </span>
      </header>
      <p className="px-5 py-4 text-base leading-7 break-words whitespace-pre-line">{result.answer}</p>
      {result.sources.length > 0 && (
        <div className="px-5 pb-5">
          <h3 className="text-xs font-medium text-slate-500">根拠</h3>
          <ul className="mt-2 space-y-2">
            {result.sources.map(({ page, title, quote }) => (
              <li key={page} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <p className="text-sm font-medium text-slate-800">
                  <span className="mr-2 tabular-nums">p.{page}</span>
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
                  className="mt-2 inline-block rounded-md py-1 text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
                >
                  {`マニュアルの p.${page} を開く`}
                  <span className="sr-only">（新しいタブで開きます）</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {children}
    </article>
  );
}
