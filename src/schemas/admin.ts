import { z } from "zod";

// 「すべて」のページの検索の言葉（URL の ?q=）。形が違うときや、長すぎるときは、検索しない
export const SearchSchema = z.string().trim().max(100).catch("");
