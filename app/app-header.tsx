import Link from "next/link";
import { Icon } from "./icon-set";
import { LogoutButton } from "./logout-button";

const TENANT_LINKS = [
  { href: "/", label: "ホーム" },
  { href: "/ask", label: "相談する" },
];

export const ADMIN_LINKS = [
  { href: "/admin", label: "未解決" },
  { href: "/admin/resolved", label: "解決済み" },
  { href: "/admin/all", label: "すべて" },
];

type Props = { buildingName: string; current: string; links?: { href: string; label: string }[] };

// ログインのあとの画面で共通の、いちばん上の帯。current は、いま開いている画面。
// links は並べるタブで、左上の印を押すと、その1つ目に移る
export function AppHeader({ buildingName, current, links = TENANT_LINKS }: Props) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link href={links[0].href} aria-label="テナントポータル ホーム" className="flex shrink-0 items-center gap-2.5 rounded-md">
          <span className="grid size-8 place-items-center rounded-md bg-brand-800 text-white">
            <Icon name="building" />
          </span>
          <span className="hidden text-sm font-semibold tracking-wide sm:inline">テナントポータル</span>
        </Link>
        <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 sm:block" />
        <p className="min-w-0 truncate text-sm text-slate-600">{buildingName}</p>
        <nav aria-label="メインメニュー" className="ml-auto flex shrink-0 items-center gap-1">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={href === current ? "page" : undefined}
              className="rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-800 sm:px-3"
            >
              {label}
            </Link>
          ))}
        </nav>
        <LogoutButton />
      </div>
    </header>
  );
}
