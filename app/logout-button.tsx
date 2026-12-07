"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icon-set";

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
    <div className="flex shrink-0 items-center">
      {failed && (
        // 帯の幅が足りなくならないように、帯の下に出す
        <p
          role="alert"
          className="absolute top-full right-4 mt-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          ログアウトできませんでした。もう一度お試しください。
        </p>
      )}
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <Icon name="logout" />
        <span className="sr-only sm:not-sr-only">ログアウト</span>
      </button>
    </div>
  );
}
