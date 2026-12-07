import { beforeEach, expect, it, vi } from "vitest";
import { getDb } from "@/src/lib/db";
import { searchManual } from "@/src/lib/manual";
import { createFakeDb } from "./fake-db";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));

const YURAKU = 1;
const OTEMACHI = 2;
const MARUNOUCHI = 3;

// 見本のデータ（npm run seed で作るもの）から抜き出したページ
const PAGES: [buildingId: number, page: number, title: string, content: string][] = [
  [YURAKU, 1, "1.建物概要", "1.建物概要\n用途 事務所・店舗"],
  [YURAKU, 2, "開館時間(玄関の開閉時間)", "■開館時間(玄関の開閉時間)\n・土曜日 8:00~22:30"],
  [YURAKU, 3, "空調時間", "■空調時間\n<事務所>\n・土曜日 9:00~15:00\n・日曜日 なし\n※水冷式の個別空調を設置することも可能です"],
  [YURAKU, 8, "賃貸借室扉", "■賃貸借室扉\n・鍵の追加複製、取り替えは全て当社にご依頼下さい。\n・万一紛失された際は至急当方までご連絡下さい。"],
  [YURAKU, 9, "全館停電", "■全館停電\n実施日には全ての電気設備・水道その他設備を停止させて頂きます。(毎年概ね12月第4土曜日、日曜日を予定)"],
  [YURAKU, 10, "設備点検", "■設備点検\n・空調機の点検を行います。"],
  [YURAKU, 13, "搬出入", "■搬出入\n・荷物の搬出、搬入は事前にお届け下さい。"],
  [YURAKU, 16, "ゴミ・廃棄物", "■ゴミ・廃棄物\n・地下2階に塵芥処理室がございますので、直接お持ち下さい。"],
  [OTEMACHI, 13, "8-1 駐車場について", "8-1 駐車場について\n全館停電の日は、駐車場を利用できません。"],
  [OTEMACHI, 23, "11-2 ゴミ分別のお願い", "11-2 ゴミ分別のお願い\nゴミは分別して、ゴミ処理室に出して下さい。"],
  [OTEMACHI, 24, "13-1 定期停電の作業内容", "13-1 定期停電の作業内容\n高圧受電設備の定期点検(1年に1回全館停電)が必要となります。"],
  [MARUNOUCHI, 20, "7−1 ビル標準仕様について", "7−1 ビル標準仕様について\n全館停電のときは、停電の前にお知らせします。"],
];

beforeEach(() => {
  const { sqlite } = createFakeDb();
  sqlite.exec(
    "INSERT INTO buildings (id, name, access_code_hash, center_phone) VALUES (3, '丸の内Aビル', 'marunouchi', '03-8888-8888')",
  );
  const addPage = sqlite.prepare(
    "INSERT INTO manual_pages (building_id, page, title, content) VALUES (?, ?, ?, ?)",
  );
  for (const page of PAGES) addPage.run(...page);

  // D1 の書き方のうち、何行も読む all をまねる
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number)[]) => ({
        all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
      }),
    }),
  };
  vi.mocked(getDb).mockReturnValue(d1 as unknown as D1Database);
});

it.each([
  ["有楽町Aビル", YURAKU, "土曜日も空調は使えますか？", 3, "空調時間"],
  ["有楽町Aビル", YURAKU, "ゴミはどこに出せばいいですか？", 16, "ゴミ・廃棄物"],
  ["大手町Aビル", OTEMACHI, "全館停電はいつありますか？", 24, "13-1 定期停電の作業内容"],
])("%s（id %i）で「%s」と質問すると、p.%i %s を1番目に選ぶ", async (_name, buildingId, question, page, title) => {
  const pages = await searchManual(buildingId, question);

  expect(pages[0]).toMatchObject({ page, title });
});

it("ページの番号と題と本文を返す", async () => {
  const pages = await searchManual(YURAKU, "ゴミはどこに出せばいいですか？");

  expect(pages).toEqual([
    {
      page: 16,
      title: "ゴミ・廃棄物",
      content: "■ゴミ・廃棄物\n・地下2階に塵芥処理室がございますので、直接お持ち下さい。",
    },
  ]);
});

it("ほかのビルのページは選ばない", async () => {
  const pages = await searchManual(OTEMACHI, "全館停電はいつありますか？");

  // 有楽町Aビルの p.9 と丸の内Aビルの p.20 にも「全館停電」があるが、入らない
  expect(pages.map((p) => p.page)).toEqual([24, 13]);
});

it("近いページが4つ以上あっても、3つまでにする", async () => {
  // 「土曜日」か「空調」は、p.2、p.3、p.9、p.10 の4ページにある
  const pages = await searchManual(YURAKU, "土曜日も空調は使えますか？");

  expect(pages.map((p) => p.page)).toEqual([3, 2, 9]);
});

it("「鍵」のような漢字1文字の言葉でも選ぶ", async () => {
  const pages = await searchManual(YURAKU, "鍵をなくして事務所に入れません");

  expect(pages.map((p) => p.page)).toContain(8);
});

it("漢字1文字が別の言葉の一部にあるだけのページは選ばない", async () => {
  // 「水」は、p.3 の「水冷式」と p.9 の「水道」の中にだけある
  expect(await searchManual(YURAKU, "天井から水が漏れています")).toEqual([]);
});

it("半角のカタカナで書いた質問でも選ぶ", async () => {
  const pages = await searchManual(YURAKU, "ｺﾞﾐはどこ？");

  expect(pages.map((p) => p.page)).toEqual([16]);
});

it.each(["近くのおすすめのランチは？", "？？？", "' OR 1=1 --"])(
  "マニュアルと同じ言葉がない「%s」なら、1つも選ばない",
  async (question) => {
    expect(await searchManual(YURAKU, question)).toEqual([]);
  },
);
