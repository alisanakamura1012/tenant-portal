"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { detectEmergency, emergencyNumbers } from "@/src/lib/emergency";
import { AnswerView, type AskResult } from "./answer-view";
import { FeedbackButtons } from "./feedback-buttons";
import { EmergencyNotice, UrgentNotice } from "./phone-notice";

const SLOW_MS = 15_000; // これだけ待っても回答が出なければ、待つのをやめて案内を出す
const EXAMPLES = ["ゴミはどこに出せばいいですか？", "土曜日も空調は使えますか？", "照明が切れました"];

type State =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "answered"; result: AskResult; inquiryId: number }
  | { status: "failed"; message: string; needsLogin: boolean };

// 質問を送り、結果を画面の状態にして返す
async function sendQuestion(question: string, slowMessage: string): Promise<State> {
  const signal = AbortSignal.timeout(SLOW_MS);
  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal,
    });
    if (res.ok) {
      const inquiryId = Number(res.headers.get("X-Inquiry-Id"));
      return { status: "answered", result: (await res.json()) as AskResult, inquiryId };
    }
    const body = (await res.json()) as { error: { message: string } };
    return { status: "failed", message: body.error.message, needsLogin: res.status === 401 };
  } catch {
    const message = signal.aborted ? slowMessage : "送れませんでした。通信の状態を確かめて、もう一度お試しください。";
    return { status: "failed", message, needsLogin: false };
  }
}

// 緊急のときに、管理センターとあわせて出す番号。緊急でなければ null。
// 送った瞬間は質問の言葉だけで決め、回答が届いたら AI の緊急度と分類も合わせる
function findEmergency(question: string, state: State) {
  const detected = detectEmergency(question);
  if (state.status !== "answered" || state.result.urgency !== "high") return detected;
  return [...new Set([...(detected ?? []), ...emergencyNumbers(state.result.category)])];
}

// 質問の欄と、回答の欄
export function AskPanel({ buildingName, centerPhone }: { buildingName: string; centerPhone: string | null }) {
  const [draft, setDraft] = useState(""); // 入力中の文
  const [question, setQuestion] = useState(""); // 送った質問
  const [state, setState] = useState<State>({ status: "empty" });
  const textarea = useRef<HTMLTextAreaElement>(null);
  const loading = state.status === "loading";
  const emergency = findEmergency(question, state);

  async function send(text: string) {
    setQuestion(text);
    setState({ status: "loading" });
    const center = centerPhone ? `管理センター（${centerPhone}）` : "管理センター";
    setState(
      await sendQuestion(text, `時間がかかっています。もう一度お試しいただくか、${center}にお問い合わせください。`),
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || loading) return;
    setDraft("");
    void send(text);
  }

  return (
    <div className="grid items-start gap-6 min-[960px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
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
            className="block w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base leading-7 placeholder:text-slate-400 focus:border-brand-600"
          />
          <p id="question-hint" className="mt-1.5 text-xs text-slate-500">
            お名前、企業名や電話番号などの個人情報は書かないでください。
          </p>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-80"
            >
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

      {centerPhone && (
        <section className="order-last rounded-lg border border-slate-200 bg-white p-5 shadow-xs min-[960px]:order-none min-[960px]:col-start-1 min-[960px]:row-start-2">
          <h2 className="text-sm font-semibold">{buildingName} 管理センター</h2>
          <a
            href={`tel:${centerPhone.replaceAll("-", "")}`}
            className="mt-2 inline-block text-lg font-semibold text-brand-800 tabular-nums underline-offset-2 hover:underline"
          >
            {centerPhone}
          </a>
          <p className="mt-1 text-xs text-slate-500">夜間・休日も同じ番号です。</p>
        </section>
      )}

      <div
        aria-live="polite"
        className="min-w-0 space-y-4 min-[960px]:col-start-2 min-[960px]:row-span-2 min-[960px]:row-start-1"
      >
        {state.status === "empty" ? (
          <div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <h2 className="text-base font-semibold">まだ相談はありません</h2>
            <p className="mt-1 text-sm text-slate-500">
              マニュアルに書かれていることなら、夜間や休日でもすぐに分かります。
            </p>
          </div>
        ) : (
          <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-brand-800 px-4 py-2.5 text-base break-words whitespace-pre-wrap text-white">
            {question}
          </p>
        )}
        {emergency && (
          // key：続けて別の緊急を送ったときも、表示を作り直して、見える位置まで動かす
          <EmergencyNotice key={question} buildingName={buildingName} centerPhone={centerPhone} numbers={emergency} />
        )}
        {!emergency && centerPhone && state.status === "answered" && state.result.urgency === "medium" && (
          <UrgentNotice centerPhone={centerPhone} />
        )}
        {loading && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-sm text-slate-600">回答を作っています…</p>
            <div aria-hidden="true" className="mt-4 space-y-2.5">
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
        )}
        {state.status === "answered" && (
          <AnswerView result={state.result}>
            {/* 根拠がない回答（決まった案内の文）には、ボタンを出さない（docs/api.md） */}
            {state.result.source_page !== null && (
              <FeedbackButtons key={state.inquiryId} inquiryId={state.inquiryId} centerPhone={centerPhone} />
            )}
          </AnswerView>
        )}
        {state.status === "failed" && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-5">
            <p className="text-base leading-7 text-red-800">{state.message}</p>
            <div className="mt-4 flex justify-end">
              {state.needsLogin ? (
                <Link
                  href="/login"
                  className="rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-800"
                >
                  ログインの画面へ
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void send(question)}
                  className="rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-800"
                >
                  もう一度送る
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
