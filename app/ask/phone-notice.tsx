"use client";

import { useEffect, useRef } from "react";
import type { EmergencyNumber } from "@/src/lib/emergency";
import { Icon } from "../icon-set";

const LABELS: Record<EmergencyNumber, string> = { "119": "消防・救急", "110": "警察" };
const telHref = (phone: string) => `tel:${phone.replaceAll("-", "")}`;

// 緊急のときの、大きな電話番号。numbers は、管理センターとあわせて出す番号
export function EmergencyNotice({
  buildingName,
  centerPhone,
  numbers,
}: {
  buildingName: string;
  centerPhone: string | null;
  numbers: EmergencyNumber[];
}) {
  // スマートフォンでは質問の欄の下に出るので、見える位置まで動かす
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    notice.current?.scrollIntoView({ block: "nearest" });
  }, []);

  const phones = numbers.map((number) => ({ label: LABELS[number], phone: number as string }));
  if (centerPhone) phones.push({ label: `${buildingName} 管理センター`, phone: centerPhone });

  return (
    <div ref={notice} role="alert" className="scroll-mt-18 scroll-mb-4 rounded-lg border-2 border-red-600 bg-red-50 p-5">
      <p className="flex items-center gap-2 text-base font-bold text-red-800">
        <Icon name="alert" />
        緊急：すぐに電話してください
      </p>
      {phones.map(({ label, phone }) => (
        <a
          key={phone}
          href={telHref(phone)}
          className="mt-3 flex items-center justify-between gap-3 rounded-md border border-red-300 bg-white px-4 py-3 hover:bg-red-100/40"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-red-800">{label}</span>
            <span className="block whitespace-nowrap text-3xl font-bold tracking-wide text-red-700 tabular-nums sm:text-4xl">{phone}</span>
          </span>
          <span className="hidden size-11 shrink-0 place-items-center rounded-full bg-red-100 text-red-700 sm:grid">
            <Icon name="phone" />
          </span>
        </a>
      ))}
      {centerPhone && <p className="mt-3 text-sm text-red-800">管理センターは、夜間・休日も同じ番号です。</p>}
    </div>
  );
}

// 緊急ではないが急ぎのときの、ふつうの大きさの電話番号
export function UrgentNotice({ centerPhone }: { centerPhone: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-300 bg-white px-5 py-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Icon name="clock" className="size-5 text-slate-600" />
        急ぎの用件は、管理センターへ
      </p>
      <a
        href={telHref(centerPhone)}
        className="inline-flex items-center gap-1.5 text-lg font-semibold text-brand-800 tabular-nums underline-offset-2 hover:underline"
      >
        <Icon name="phone" />
        {centerPhone}
      </a>
    </div>
  );
}
