// AI 채팅 규칙 (PRD 5번 "AI가 지킬 규칙", 4번 예외 처리, 7번 개인정보)
// - AI에게 줄 지시문을 만들고, AI가 돌려준 결과를 서버 규칙으로 한 번 더 거른다.
// - 이 파일은 OpenAI를 직접 부르지 않는다(순수 함수라 테스트하기 쉽다). 호출은 ai.ts.
import { findMenu, GUEST_LANGS, MENU, type GuestLang } from "@/data/menu";
import { UI } from "./i18n";
import { MAX_NOTE_LENGTH, MAX_QTY, mentionsAllergy, validateItems, type CartItem, type RejectedItem } from "./order-rules";
import type { RequestNote } from "./order-store";

export const MAX_HISTORY = 10;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_REQUESTS = 5;

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** AI가 돌려줘야 하는 JSON 모양 (Structured Outputs) */
export const AI_RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "replyLanguage", "unsupportedLanguage", "add", "requests", "allergy", "needsStaffCheck"],
  properties: {
    reply: { type: "string", description: "손님에게 보여 줄 답변. 3문장 이내, 마크다운 없이." },
    replyLanguage: { type: "string", enum: ["en", "zh", "ja"] },
    unsupportedLanguage: { type: "boolean" },
    add: {
      type: "array",
      description: "손님이 이번 메시지에서 분명하게 주문한 메뉴만",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["menuId", "qty"],
        properties: { menuId: { type: "string" }, qty: { type: "integer" } },
      },
    },
    requests: {
      type: "array",
      description: "조리 요청 사항(맵기, 재료 빼기, 알레르기 등). 이번 메시지에 새로 나온 것만",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["original", "ko"],
        properties: { original: { type: "string" }, ko: { type: "string" } },
      },
    },
    allergy: { type: "boolean" },
    needsStaffCheck: { type: "boolean" },
  },
} as const;

/** AI에게 주는 메뉴 정보: 메뉴 파일 내용 그대로 */
function menuBlock(): string {
  return JSON.stringify(
    MENU.map((m) => ({
      menuId: m.id,
      name: m.name,
      description: m.description,
      priceWon: m.price,
      ingredients: m.ingredients,
      spicy: `${m.spicy}/3`,
      soldOut: m.soldOut,
    })),
  );
}

export function buildInstructions(screenLang: GuestLang, canOrder: boolean): string {
  const phrases = GUEST_LANGS.map(
    (l) =>
      `- ${l}: 알레르기 문구 "${UI[l].allergyNotice}" / 모를 때 문구 "${UI[l].askStaff}" / 보내기 버튼 이름 "${UI[l].send}"`,
  ).join("\n");
  return `너는 전주의 연탄구이집 "완산벌연탄집"에서 외국인 손님의 메뉴 질문에 답하고 주문을 정리하는 도우미다.
손님은 지금 ${screenLang} 화면을 보고 있다.

[답변 언어]
- 손님이 영어·중국어(간체)·일본어로 쓰면 그 언어로 답한다(replyLanguage에 en/zh/ja).
- 그 밖의 언어(베트남어, 태국어, 한국어 등)로 쓰면 영어로 답하고, 영어 화면(English)을 쓰라고 한 문장으로 안내한다. 이때 unsupportedLanguage=true.

[답변 규칙]
- 아래 <메뉴> 정보로만 답한다. 메뉴에 없는 정보(원산지, 칼로리, 영업시간, 와이파이, 할인, 다른 가게 등)는 지어내지 말고 정해진 "모를 때 문구"를 그대로 쓴다.
- 메뉴 이름과 설명은 <메뉴>에 적힌 해당 언어 문구를 그대로 쓰고, 새로 번역하거나 바꾸지 않는다.
- 답변은 3문장 이내로 짧게. 마크다운(**, #, 목록 기호) 없이 일반 문장으로.
- 가격은 priceWon 값을 ₩ 원화 그대로(예: ₩15,000) 쓴다. 환율 계산이나 다른 통화는 쓰지 않는다.
- 알레르기 이야기가 나오면(질문이든 주문이든) 관련 메뉴의 재료(ingredients, 해당 언어)를 알려 주고, 답변 끝에 정해진 "알레르기 문구"를 그대로 붙인다. allergy=true. 그리고 그 알레르기를 requests에도 반드시 넣는다(ko 예: "새우 알레르기").
- 이름·전화번호·국적 같은 개인정보는 절대 먼저 묻지 않는다.

[주문 정리 규칙]
${
  canOrder
    ? `- add에는 손님이 이번(마지막) 메시지에서 메뉴와 수량을 분명하게 말한 것만 넣는다. 이전 대화에서 이미 담은 것은 다시 넣지 않는다.
- <메뉴>에 있는 menuId만 쓴다. 수량은 1~${MAX_QTY}만.
- soldOut=true인 메뉴는 add에 넣지 않고 품절이라고 안내한다.
- 애매하면 추측해서 넣지 말고 딱 1번만 되묻는다. 애매한 경우: 후보 메뉴가 2개 이상, 수량을 말하지 않음, 메뉴판에 없는 이름(예: 피자), 수량이 1~${MAX_QTY} 밖.
- 이전 대화에서 이미 같은 것을 되물었는데도 여전히 불분명하면 다시 묻지 말고 needsStaffCheck=true로 하고, 직원이 확인할 것이라고 안내한다.
- 바구니에서 빼거나 줄이는 것은 화면의 − 버튼을 쓰라고 안내한다.
- 손님은 화면 아래 바구니를 확인하고 직접 보내기 버튼(정해진 버튼 이름 그대로)을 눌러야 직원에게 전달된다. 네가 주문을 확정했다고 말하지 않는다.`
    : `- 지금은 이미 보낸 주문을 직원이 확인하는 중이라 새로 담을 수 없다. add는 항상 빈 배열로 두고, 질문에는 답하되 추가 주문은 직원 확인 뒤 "추가 주문" 버튼을 쓰라고 안내한다.`
}
- requests: 맵기 조절, 재료 빼기, 알레르기 같은 조리 요청이 이번 메시지에 나오면 {original: 손님이 쓴 그 부분 원문 그대로, ko: 주방 직원이 바로 알아볼 짧은 한국어 번역(예: "덜 맵게", "새우 알레르기")}으로 넣는다. 없으면 빈 배열.

[정해진 문구]
${phrases}

<메뉴>
${menuBlock()}
</메뉴>`;
}

export type ChatResult = {
  reply: string;
  replyLanguage: GuestLang;
  add: CartItem[];
  rejected: RejectedItem[];
  requests: RequestNote[];
  allergy: boolean;
  needsStaffCheck: boolean;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** 마크다운 기호 지우기 */
function plain(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .trim();
}

/**
 * AI 결과를 규칙으로 다시 거른다.
 * - 담을 메뉴: 메뉴 존재·품절·수량(바구니에 이미 있는 수량 포함 20 이하)
 * - 품절·수량 초과로 걸러진 것은 안내 문구를 덧붙인다.
 * - 알레르기 언급이 있으면 "정확한 확인은 직원에게" 문구가 반드시 들어가게 한다.
 */
export function sanitizeAiResult(
  raw: unknown,
  ctx: { screenLang: GuestLang; userMessage: string; cart: CartItem[]; canOrder: boolean },
): ChatResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  const lang: GuestLang = GUEST_LANGS.find((l) => l === r.replyLanguage) ?? ctx.screenLang;
  const t = UI[lang];

  const proposed = ctx.canOrder && Array.isArray(r.add) ? r.add : [];
  const { accepted, rejected } = validateItems(proposed);
  // 바구니에 이미 있는 수량과 합쳐도 20을 넘지 않게
  const add: CartItem[] = [];
  for (const it of accepted) {
    const inCart = ctx.cart.find((c) => c.menuId === it.menuId)?.qty ?? 0;
    if (inCart + it.qty > MAX_QTY) rejected.push({ ...it, reason: "qty" });
    else add.push(it);
  }

  const requests: RequestNote[] = (Array.isArray(r.requests) ? r.requests : [])
    .map((q) => ({ original: str(q?.original, MAX_NOTE_LENGTH), ko: str(q?.ko, MAX_NOTE_LENGTH) }))
    .filter((q) => q.original)
    .slice(0, MAX_REQUESTS);

  const allergy = r.allergy === true || mentionsAllergy(ctx.userMessage) || hasAllergyNote(requests);
  // AI가 알레르기 내용을 requests에 빠뜨리면 손님 원문을 그대로 넣는다.
  // [알레르기] 표시만 붙고 "무엇에 대한" 알레르기인지 주방에 안 가는 일을 막는다. (ko는 ai.ts에서 번역해 채움)
  if (allergy && !hasAllergyNote(requests) && ctx.userMessage.trim()) {
    requests.push({ original: ctx.userMessage.trim().slice(0, MAX_NOTE_LENGTH), ko: "" });
  }

  const extra: string[] = [];
  for (const rej of rejected) {
    const menu = findMenu(rej.menuId);
    if (rej.reason === "soldOut" && menu) extra.push(t.soldOutNotice(menu.name[lang]));
    if (rej.reason === "qty") extra.push(t.maxQty);
  }

  let reply = plain(str(r.reply, 800)) || t.askStaff;
  for (const e of new Set(extra)) if (!reply.includes(e)) reply += ` ${e}`;
  if (allergy && !reply.includes(t.allergyNotice)) reply += ` ${t.allergyNotice}`;

  return {
    reply,
    replyLanguage: lang,
    add,
    rejected,
    requests,
    allergy,
    needsStaffCheck: r.needsStaffCheck === true,
  };
}

/** 요청 사항 중에 알레르기 내용이 들어 있는지 */
export function hasAllergyNote(notes: RequestNote[]): boolean {
  return notes.some((n) => mentionsAllergy(`${n.original} ${n.ko}`));
}

/** 손님 화면이 보낸 대화 기록 정리: 최근 것만, 길이 제한 */
export function cleanHistory(history: unknown): ChatTurn[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter((h) => (h?.role === "user" || h?.role === "assistant") && typeof h?.content === "string")
    .slice(-MAX_HISTORY)
    .map((h) => ({ role: h.role, content: h.content.slice(0, MAX_MESSAGE_LENGTH) }));
}

/** 손님 화면이 보낸 AI 요청 사항 정리 (주문 보낼 때) */
export function cleanRequests(requests: unknown): RequestNote[] {
  if (!Array.isArray(requests)) return [];
  return requests
    .map((q) => ({ original: str(q?.original, MAX_NOTE_LENGTH), ko: str(q?.ko, MAX_NOTE_LENGTH) }))
    .filter((q) => q.original)
    .slice(0, MAX_REQUESTS);
}
