"use client";

import { Icon } from "./icon-set";

// 画面を作れなかったとき（データベースにつながらないなど）の表示。くわしい原因は見せない
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="px-4 py-12">
      <div role="alert" className="mx-auto max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-xs">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-red-50 text-red-700">
          <Icon name="alert" />
        </span>
        <h1 className="mt-4 text-lg font-semibold">画面を読み込めませんでした</h1>
        <p className="mt-1 text-sm text-slate-500">通信の状態を確かめて、もう一度お試しください。</p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-5 inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          <Icon name="refresh" />
          再読み込み
        </button>
      </div>
    </main>
  );
}
