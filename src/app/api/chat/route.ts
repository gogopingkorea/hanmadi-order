import { GUEST_LANGS, type GuestLang } from "@/data/menu";
import { askMenuAssistant } from "@/lib/ai";
import { cleanHistory, MAX_MESSAGE_LENGTH } from "@/lib/ai-order";
import { validateItems } from "@/lib/order-rules";
import { allow, clientIp, LIMITS, TOO_MANY } from "@/lib/rate-limit";

// 손님 채팅: 메뉴 질문에 답하고, 말한 주문을 바구니에 담을 수 있게 정리해 돌려준다.
// 대화는 서버에 저장하지 않는다(PRD 7번). 손님 화면이 최근 대화만 함께 보낸다.
export async function POST(request: Request) {
  if (!allow([`chat:${clientIp(request)}`, LIMITS.chatPerIp], ["chat:all", LIMITS.chatTotal])) return TOO_MANY();
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, MAX_MESSAGE_LENGTH) : "";
  if (!message) return Response.json({ error: "메시지가 비어 있습니다." }, { status: 400 });

  const screenLang: GuestLang = GUEST_LANGS.includes(body.lang) ? body.lang : "en";
  try {
    const result = await askMenuAssistant({
      screenLang,
      history: cleanHistory(body.history),
      message,
      cart: validateItems(body.cart).accepted,
      canOrder: body.canOrder !== false,
    });
    return Response.json(result);
  } catch (error) {
    // 인터넷 끊김·사용 한도 초과 등: 손님 화면이 "직원을 불러 주세요"를 보여 준다 (PRD 4번)
    console.error("chat 실패", error);
    return Response.json({ error: "AI 응답 실패" }, { status: 503 });
  }
}
