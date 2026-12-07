import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import prompt from "@/prompts/answer.md";
import type { ManualPage } from "@/src/lib/manual";
import { AnswerSchema, type Answer } from "@/src/schemas/answer";

const MODEL = "claude-opus-5-5";
// 画面は15秒で「時間がかかっています」に切り替わるので、その少しあとでやめる
const TIMEOUT_MS = 20_000;

type Input = {
  building: { name: string; center_phone: string | null };
  pages: ManualPage[];
  question: string; // 個人情報を伏せたあとの質問
};

// AI に送る文を作る。マニュアルの本文は書きかえない（docs/masking.md 6章）。
// 質問の < > は全角にして、質問の中に、にせの <manual> を作れないようにする
function buildMessage({ building, pages, question }: Input): string {
  return [
    `<building name="${building.name}" center_phone="${building.center_phone ?? ""}"></building>`,
    ...pages.map((p) => `<manual page="${p.page}" title="${p.title}">\n${p.content}\n</manual>`),
    `<question>\n${question.replaceAll("<", "＜").replaceAll(">", "＞")}\n</question>`,
  ].join("\n");
}

// AI を1回だけ呼び、決めた形の回答を返す。使えないときや、形が読み取れないときは、エラーを投げる
export async function generateAnswer(input: Input): Promise<Answer> {
  const client = new Anthropic({
    apiKey: getCloudflareContext().env.ANTHROPIC_API_KEY,
    maxRetries: 0, // 1回の質問につき、1回だけ呼ぶ
    timeout: TIMEOUT_MS,
  });
  const message = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    // 指示の文は毎回同じなので、提供元に少しの間覚えてもらい、速く安くする
    system: [{ type: "text", text: prompt, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: buildMessage(input) }],
    // effort：考える量。回答を5秒以内に出すため、少なくする
    output_config: { effort: "low", format: zodOutputFormat(AnswerSchema) },
  });
  if (message.stop_reason !== "end_turn" || !message.parsed_output) {
    throw new Error(`AI の回答を読み取れませんでした（${message.stop_reason}）`);
  }
  return message.parsed_output;
}
