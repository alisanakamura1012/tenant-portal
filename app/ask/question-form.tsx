"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "../icon-set";
import { EXAMPLES } from "./examples";

type Props = { initialQuestion: string; disabled: boolean; onSend: (question: string) => void };

// 質問を書いて送る欄と、質問の例
export function QuestionForm({ initialQuestion, disabled, onSend }: Props) {
  const [draft, setDraft] = useState(initialQuestion);
  const textarea = useRef<HTMLTextAreaElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || disabled) return;
    setDraft("");
    onSend(question);
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <h1 className="text-xl font-semibold">相談する</h1>
      {/* method="post"：画面のプログラムが動く前に押されても、質問が URL に残らないようにする */}
      <form method="post" onSubmit={handleSubmit} className="mt-4">
        <label htmlFor="question" className="sr-only">
          質問
        </label>
        <textarea
          ref={textarea}
          id="question"
          rows={4}
          required
          maxLength={500}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="例：会議室の空調が寒すぎます"
          aria-describedby="question-hint"
          className="block w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base leading-7 placeholder:text-slate-500 focus:border-brand-600"
        />
        <p id="question-hint" className="mt-1.5 text-xs text-slate-500">
          お名前、企業名や電話番号などの個人情報は書かないでください。
        </p>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex items-center gap-2 rounded-md bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-80"
          >
            <Icon name="send" className="size-4" />
            送る
          </button>
        </div>
      </form>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <h2 className="text-xs font-medium text-slate-500">質問の例</h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button
                type="button"
                onClick={() => {
                  setDraft(example);
                  textarea.current?.focus();
                }}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-sm text-slate-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
