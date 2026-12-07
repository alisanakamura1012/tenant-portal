import { z } from "zod";

// 緊急度。high＝緊急、medium＝急ぎ、low＝どちらでもない
export const URGENCIES = ["high", "medium", "low"] as const;

// 分類。最初の4つは、画面が110番・119番をあわせて出すかどうかにも使う
export const CATEGORIES = [
  "火災・煙",
  "けが・急病",
  "防犯",
  "安否確認",
  "空調",
  "ゴミ",
  "入退館",
  "水回り",
  "照明",
  "その他",
] as const;

// AI から受け取る回答の形（構造化出力）。
// 「根拠は2つまで」「引用は200文字まで」は、ここでは確かめない。
// 少し超えただけで回答の全部が使えなくなるのを防ぐため、サーバが、超えた分だけを外す（docs/api.md）。
// 根拠の title は AI に書かせず、サーバがデータベースから入れる。
export const AnswerSchema = z.object({
  answer: z.string().min(1).describe("利用者に見せる回答の文"),
  urgency: z.enum(URGENCIES).describe("緊急度"),
  category: z.enum(CATEGORIES).describe("質問の分類"),
  source_page: z
    .number()
    .int()
    .nullable()
    .describe("いちばん関係の深い根拠のページ番号。sources の1つ目の page と同じ。根拠がなければ null"),
  sources: z
    .array(
      z.object({
        page: z.number().int().describe("根拠にした manual の page"),
        quote: z
          .string()
          .nullable()
          .describe("そのページの本文からそのまま書き写した、ひと続きの文。200文字まで。なければ null"),
      }),
    )
    .describe("根拠の一覧。関係の深い順に2つまで。根拠がなければ空"),
});

export type Answer = z.infer<typeof AnswerSchema>;
