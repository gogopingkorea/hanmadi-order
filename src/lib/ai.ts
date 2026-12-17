import "server-only";
import type { GuestLang } from "@/data/menu";
import { AI_RESULT_SCHEMA, buildInstructions, sanitizeAiResult, type ChatResult, type ChatTurn } from "./ai-order";
import { CHAT_MODEL, getOpenAI } from "./openai";
import type { CartItem } from "./order-rules";
import { allow, LIMITS } from "./rate-limit";

// 모든 OpenAI 호출에 store: false를 붙여 대화가 OpenAI 쪽에 저장되지 않게 한다.
// (기본값은 저장. PRD 7번: 알레르기 같은 건강 정보가 담긴 대화 전체는 저장하지 않는다)
const NO_STORE = { store: false } as const;

/** 매장 전체 OpenAI 호출 한도(채팅·번역 모두 셈)를 넘었을 때 */
export class AiBudgetError extends Error {}

/** OpenAI를 부르기 직전에 한 번 센다. 한도를 넘으면 부르지 않는다(AI 비용 상한). */
function spendAiCall() {
  if (!allow(["ai:all", LIMITS.aiCallsTotal])) throw new AiBudgetError("AI 호출 한도를 넘었습니다.");
}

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
  spendAiCall();
  const response = await getOpenAI().responses.create({
    ...NO_STORE,
    model: CHAT_MODEL,
    instructions: `${buildInstructions(input.screenLang, input.canOrder)}\n\n현재 손님 바구니: ${cartText}`,
    input: [...input.history, { role: "user", content: input.message }],
    text: {
      format: { type: "json_schema", name: "menu_assistant_reply", strict: true, schema: AI_RESULT_SCHEMA },
    },
  });
  const result = sanitizeAiResult(JSON.parse(response.output_text), {
    screenLang: input.screenLang,
    userMessage: input.message,
    cart: input.cart,
    canOrder: input.canOrder,
  });

  // 한국어 번역이 빠진 요청 사항(예: AI가 놓친 알레르기 원문)은 여기서 번역해 채운다.
  // 번역이 실패해도 원문은 그대로 남아 주문서에 전달된다.
  result.requests = await Promise.all(
    result.requests.map(async (q) => (q.ko ? q : { ...q, ko: (await translateRequest(q.original))?.ko ?? "" })),
  );
  return result;
}

const TRANSLATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ko", "allergy"],
  properties: { ko: { type: "string" }, allergy: { type: "boolean" } },
} as const;

/** 손님이 쓴 요청 사항을 주방용 한국어로 번역한다. 실패하면 null(원문만 보여 줌). */
export async function translateRequest(original: string): Promise<{ ko: string; allergy: boolean } | null> {
  try {
    spendAiCall(); // 한도를 넘으면 번역 없이 원문만 전달된다
    const response = await getOpenAI().responses.create({
      ...NO_STORE,
      model: CHAT_MODEL,
      instructions:
        "식당 손님이 쓴 조리 요청 사항을 주방 직원이 바로 알아볼 짧은 한국어로 번역한다. 뜻을 더하거나 빼지 않는다. 알레르기가 있으면 무엇에 대한 알레르기인지 꼭 남긴다(예: 새우 알레르기). 알레르기 언급이 있으면 allergy=true.",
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
