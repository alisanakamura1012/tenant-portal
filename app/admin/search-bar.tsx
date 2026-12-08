// 質問と回答の検索バー。action のページを、?q=言葉 を付けて開き直す
export function SearchBar({ action, keyword }: { action: string; keyword: string }) {
  return (
    <form role="search" action={action} className="mt-6 flex gap-2">
      <label htmlFor="q" className="sr-only">質問と回答を検索</label>
      {/* key：別の言葉で開き直したとき、欄の中身も入れ替える */}
      <input
        key={keyword}
        id="q"
        name="q"
        type="search"
        maxLength={100}
        defaultValue={keyword}
        placeholder="質問と回答を検索（例：空調）"
        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-brand-600"
      />
      <button
        type="submit"
        className="shrink-0 rounded-md bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
      >
        検索
      </button>
    </form>
  );
}
