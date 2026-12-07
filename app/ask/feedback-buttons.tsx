"use client";

import { useState } from "react";
import { Icon } from "../icon-set";

const CHOICES = [
  {
    resolved: true,
    label: "解決した",
    icon: "check",
    pressed: "aria-pressed:border-green-300 aria-pressed:bg-green-50 aria-pressed:text-green-800",
  },
  {
    resolved: false,
    label: "解決しなかった",
    icon: "x",
    pressed: "aria-pressed:border-brand-200 aria-pressed:bg-brand-50 aria-pressed:text-brand-800",
  },
] as const;

// 結果を送る。うまくいけば空の文字、いかなければ画面に出す文を返す
async function sendFeedback(inquiryId: number, resolved: boolean): Promise<string> {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inquiry_id: inquiryId, resolved }),
    });
    if (res.ok) return "";
    return ((await res.json()) as { error: { message: string } }).error.message;
  } catch {
    return "送れませんでした。通信の状態を確かめて、もう一度お試しください。";
  }
}

// 「解決した」「解決しなかった」のボタンと、押したあとの案内
export function FeedbackButtons({ inquiryId, centerPhone }: { inquiryId: number; centerPhone: string | null }) {
  const [choice, setChoice] = useState<boolean | null>(null); // 押したボタン
  const [locked, setLocked] = useState(false); // 送っている間と、記録したあとは、押せなくする
  const [error, setError] = useState("");

  async function handleClick(resolved: boolean) {
    setChoice(resolved);
    setLocked(true);
    setError("");
    const message = await sendFeedback(inquiryId, resolved);
    if (message) {
      setError(message);
      setLocked(false);
    }
  }

  return (
    <footer className="border-t border-slate-100 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium text-slate-700">解決しましたか？</p>
        <div className="flex flex-wrap gap-2">
          {CHOICES.map(({ resolved, label, icon, pressed }) => (
            <button
              key={label}
              type="button"
              disabled={locked}
              aria-pressed={choice === resolved}
              onClick={() => void handleClick(resolved)}
              className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:opacity-100 ${pressed}`}
            >
              <Icon name={icon} className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-800">{error}</p>}
      {choice === true && locked && (
        <p className="mt-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-800">
          <Icon name="check" className="size-4" />
          ご回答ありがとうございました。
        </p>
      )}
      {/* 記録に失敗しても、次にすることの案内は出す */}
      {choice === false && (
        <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          管理センター
          {centerPhone && (
            <>
              （
              <a
                href={`tel:${centerPhone.replaceAll("-", "")}`}
                className="font-semibold text-brand-700 underline underline-offset-2"
              >
                {centerPhone}
              </a>
              ）
            </>
          )}
          にお問い合わせください。
        </p>
      )}
    </footer>
  );
}
