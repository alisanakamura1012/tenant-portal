// 個人情報を伏せる処理と、元に戻す処理。決まりは docs/masking.md（章の番号を、下のコメントに書く）。
// 決まりにない語や条件を、ここで足さない

// 記号（[電話番号1] など）→ 元の値。1回のリクエストの間だけ使い、保存もログへの書き出しもしない
export type Replacements = Map<string, string>;

const KINDS = [
  "カード番号",
  "マイナンバー",
  "電話番号",
  "メール",
  "部屋番号",
  "車のナンバー",
  "暗証番号",
  "社員番号",
  "口座番号",
  "会社名",
  "氏名",
] as const;
type Kind = (typeof KINDS)[number];

const HAN = "\\p{Script=Han}"; // 漢字
const NAME_CHAR = `[${HAN}ァ-ヺーA-Za-z0-9]`; // 会社名に使う、漢字・カタカナ・半角英数字

// 3-1：前後に（ハイフンやスペースをはさんでも）数字が続かない、14〜16桁
const CARD = /(?<!\d[- ]*)\d(?:[- ]*\d){13,15}(?![- ]*\d)/g;
// 3-2
const MY_NUMBER = /(?<!\d)(?:\d{12}|\d{4}[- ]\d{4}[- ]\d{4})(?!\d)/g;
// 3-3：10桁でも11桁でもよいときは、数字の続きの途中で切れないほうを選ぶ（次の番号の頭の 0 を取らないため）
const PHONE = /0(?:[-() ]*\d){9,10}(?!\d)|0(?:[-() ]*\d){9,10}/g;
// 3-4
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// 3-5：3つ目は、言葉を残して数字だけを置き換える（Q6-3）
const ROOMS = [/\d{1,4}号室/g, /\d{1,2}階\d{3,4}/g, /(?<=(?:部屋番号|部屋|ルーム)[は: ]*)(?<!\d)\d{1,4}/g];
// 3-6
const CAR = new RegExp(`${HAN}{1,4} *\\d{1,3} *[ぁ-ん] *\\d{1,2}-\\d{2}`, "gu");
// 3-7：文の区切り。半角の英数字・記号にはさまれた ! ? は、パスワードの一部とみて区切らない（Q6-9）
const SENTENCE_END = /(?<=[。\n])|(?<=[!?])(?<![!-~][!?])|(?<=[!?])(?![!-~])/;
const KEYWORD_RULES: { keyword: RegExp; target: RegExp; kind: Kind }[] = [
  {
    keyword: /暗証番号|暗証|パスワード|パスコード|解錠番号|キーボックス|セキュリティコード/,
    target: /(?=[!-~]*\d)[!-~]{3,}/g,
    kind: "暗証番号",
  },
  { keyword: /社員番号|社員ID|従業員番号/, target: /(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{3,}/g, kind: "社員番号" },
  { keyword: /口座/, target: /(?<!\d)\d{7}(?!\d)/g, kind: "口座番号" },
];
// 3-8：(a)→(b)→(c) の順。(a) は、前か後ろに1文字もなければ置き換えない（Q6-4）
const CORPORATION =
  "(?:株式会社|有限会社|合同会社|合資会社|合名会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|" +
  "医療法人|学校法人|社会福祉法人|特定非営利活動法人|NPO法人|\\(株\\)|\\(有\\)|\\(同\\))";
const COMPANIES = [
  new RegExp(`${NAME_CHAR}{1,15}${CORPORATION}${NAME_CHAR}{0,15}|${CORPORATION}${NAME_CHAR}{1,15}`, "gu"),
  /[A-Za-z0-9 &.-]{1,30}(?:Inc\.|Co\., Ltd\.|Ltd\.|Corp\.|LLC)/g,
  new RegExp(`${NAME_CHAR}{1,10}(?:商事|物産|商会|商店|工業|興業|製作所|ホールディングス)(?!${HAN})`, "gu"),
];
// 3-9：名前と敬称をまとめて置き換える（Q6-2）
const PERSON = new RegExp(`([${HAN}ァ-ヺー]{2,5})(?:さん|さま|(?:様|殿|氏)(?!${HAN}))`, "gu");
const NOT_PERSON =
  /(?:管理人|警備員|清掃員|業者|担当者|担当|運転手|大家|受付|店員|職人|社員|苦労|世話|テナント|オーナー|スタッフ|ドライバー|メーカー)$/;

// 2章：見た目の違う同じ文字をそろえる
function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[〇一二三四五六七八九](?:[-‐‑‒–—―−ーｰ－ ]*[〇一二三四五六七八九]){9,}/g, (run) =>
      run.replace(/[〇一二三四五六七八九]/g, (c) => String("〇一二三四五六七八九".indexOf(c))),
    )
    .replace(/(?<=\d)[‐‑‒–—―−ーｰ－](?=\d)/g, "-");
}

// 個人情報を記号に置き換える。AI に送ってよいのは、返した text だけ
export function maskPersonalInfo(text: string): { text: string; replacements: Replacements } {
  const replacements: Replacements = new Map();
  const symbols: string[] = [];

  // 置き換えた部分は、ほかの決まりに当たらない1文字（私用領域の文字）にしておき、最後に記号に直す。
  // すぐに [氏名1] と書くと、あとの決まりが、記号の中の「氏」や「1」に当たってしまうため
  const hide = (kind: Kind, value: string): string => {
    let symbol = [...replacements].find(([s, v]) => v === value && s.startsWith(`[${kind}`))?.[0];
    if (!symbol) {
      const count = symbols.filter((s) => s.startsWith(`[${kind}`)).length;
      symbol = `[${kind}${count + 1}]`;
      symbols.push(symbol);
      replacements.set(symbol, value);
    }
    return String.fromCharCode(0xe000 + symbols.indexOf(symbol));
  };

  // 3章の順番どおりに置き換える
  let masked = normalize(text);
  const apply = (kind: Kind, pattern: RegExp) => {
    masked = masked.replace(pattern, (value) => hide(kind, value));
  };
  apply("カード番号", CARD);
  apply("マイナンバー", MY_NUMBER);
  apply("電話番号", PHONE);
  apply("メール", EMAIL);
  for (const pattern of ROOMS) apply("部屋番号", pattern);
  apply("車のナンバー", CAR);
  for (const { keyword, target, kind } of KEYWORD_RULES) {
    masked = masked
      .split(SENTENCE_END)
      .map((sentence) => (keyword.test(sentence) ? sentence.replace(target, (value) => hide(kind, value)) : sentence))
      .join("");
  }
  for (const pattern of COMPANIES) apply("会社名", pattern);
  masked = masked.replace(PERSON, (value, name: string) => (NOT_PERSON.test(name) ? value : hide("氏名", value)));

  return {
    text: masked.replace(/[-]/g, (c) => symbols[c.charCodeAt(0) - 0xe000] ?? c),
    replacements,
  };
}

// 5章：AI の回答の中の記号を、元の値に戻す。対応表にない記号や、形が崩れた記号は、そのまま残す
export function restorePersonalInfo(text: string, replacements: Replacements): string {
  return text.replace(new RegExp(`[[［]\\s*(${KINDS.join("|")})[\\s0-9０-９]*[\\]］]`, "g"), (symbol, kind: string) => {
    const value = replacements.get(symbol);
    if (value === undefined) console.warn("元に戻せない記号がありました", { kind });
    return value ?? symbol;
  });
}
