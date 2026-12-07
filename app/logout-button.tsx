"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// ログアウトして、ログインの画面に移る
export function LogoutButton() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setFailed(false);
    const res = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    router.replace("/login");
    router.refresh(); // ログイン中に開いた画面の控えを捨てる
  }

  return (
    <div className="ml-auto flex items-center gap-3">
      {failed && (
        <p role="alert" className="text-sm text-red-800">
          ログアウトできませんでした。もう一度お試しください。
        </p>
      )}
      <button
        type="button"
        onClick={handleClick}
        className="shrink-0 rounded-md px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        ログアウト
      </button>
    </div>
  );
}
