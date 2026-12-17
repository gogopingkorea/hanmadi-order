import "server-only";
import type { GuestLang } from "@/data/menu";
import { AI_RESULT_SCHEMA, buildInstructions, sanitizeAiResult, type ChatResult, type ChatTurn } from "./ai-order";
import { CHAT_MODEL, getOpenAI } from "./openai";
import type { CartItem } from "./order-rules";

/** 손님 채팅 한 번: 메뉴 파일 + AI 규칙과 함께 보내고, 결과를 서버 규칙으로 다시 거른다 */
export async function askMenuAssistant(input: {
  screenLang: GuestLang;
  history: ChatTurn[];
  message: string;
  cart: CartItem[];
  canOrder: boolean;
}): Promise<ChatResult> {
  const cartText = input.cart.length
    ? input.cart.map((c) => `${c.menuId} x${c.qty}`).join(", ")
    : "(비어 있음)";
  const response = await getOpenAI().responses.create({
    model: CHAT_MODEL,
    instructions: `${buildInstructions(input.screenLang, input.canOrder)}\n\n현재 손님 바구니: ${cartText}`,
    input: [...input.history, { role: "user", content: input.message }],
    text: {
      format: { type: "json_schema", name: "menu_assistant_reply", strict: true, schema: AI_RESULT_SCHEMA },
    },
  });
  return sanitizeAiResult(JSON.parse(response.output_text), {
    screenLang: input.screenLang,
    userMessage: input.message,
    cart: input.cart,
    canOrder: input.canOrder,
  });
}

const TRANSLATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ko", "allergy"],
  properties: { ko: { type: "string" }, allergy: { type: "boolean" } },
} as const;

/** 손님이 바구니 칸에 직접 쓴 요청 사항을 주방용 한국어로 번역한다. 실패하면 null(원문만 보여 줌). */
export async function translateRequest(original: string): Promise<{ ko: string; allergy: boolean } | null> {
  try {
    const response = await getOpenAI().responses.create({
      model: CHAT_MODEL,
      instructions:
        "식당 손님이 쓴 조리 요청 사항을 주방 직원이 바로 알아볼 짧은 한국어로 번역한다. 뜻을 더하거나 빼지 않는다. 알레르기 언급이 있으면 allergy=true.",
      input: original,
      text: { format: { type: "json_schema", name: "request_translation", strict: true, schema: TRANSLATE_SCHEMA } },
    });
    const parsed = JSON.parse(response.output_text);
    return { ko: String(parsed.ko ?? "").trim().slice(0, 300), allergy: parsed.allergy === true };
  } catch (error) {
    console.error("translateRequest 실패", error);
    return null;
  }
}
