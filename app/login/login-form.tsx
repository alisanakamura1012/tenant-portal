"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

// コードを送り、ログインできたらホームに移る。できなければ、API が返した文言を出す
export function LoginForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    setSending(true);
    setMessage("");
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        router.replace("/");
        router.refresh(); // 前に開いた画面の控えを使わず、いまのログインで作り直す
        return;
      }
      const body = (await res.json()) as { error: { message: string } };
      setMessage(body.error.message);
    } catch {
      setMessage("通信の状態を確かめて、もう一度お試しください。");
    }
    setSending(false);
  }

  return (
    // method="post"：画面のプログラムが動く前に押されても、コードが URL に残らないようにする
    <form method="post" onSubmit={handleSubmit} className="mt-5 space-y-4">
      {message && (
        <p id="login-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {message}
        </p>
      )}
      <div>
        <label htmlFor="code" className="block text-sm font-medium text-slate-700">
          ビルのコード
        </label>
        <input
          id="code"
          name="code"
          type="text"
          required
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={message !== ""}
          aria-describedby={message ? "login-error code-hint" : "code-hint"}
          className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base tracking-wider uppercase focus:border-brand-600 aria-invalid:border-red-400"
        />
        <p id="code-hint" className="mt-1.5 text-xs text-slate-500">
          管理センターからのお知らせに書かれています。
        </p>
      </div>
      <button
        type="submit"
        disabled={sending}
        className="w-full rounded-md bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-80"
      >
        {sending ? "確かめています…" : "ログイン"}
      </button>
    </form>
  );
}
