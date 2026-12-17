import { GUEST_LANGS, type GuestLang } from "@/data/menu";
import { translateRequest } from "@/lib/ai";
import { cleanRequests, hasAllergyNote } from "@/lib/ai-order";
import { cleanNote, isValidTable, mentionsAllergy, validateItems } from "@/lib/order-rules";
import { getOrderStore } from "@/lib/order-db";
import { StoreLimitError, toGuestView, type RequestNote } from "@/lib/order-store";
import { allow, clientIp, LIMITS, TOO_MANY } from "@/lib/rate-limit";

// 손님이 "확인"을 눌러 주문을 보낸다. 서버가 규칙(메뉴 존재·품절·수량 1~20)으로 한 번 더 거른다.
export async function POST(request: Request) {
  if (!allow([`order:${clientIp(request)}`, LIMITS.orderPerIp])) return TOO_MANY();
  const body = await request.json().catch(() => null);
  if (!isValidTable(body?.table)) {
    return Response.json({ error: "테이블 번호가 올바르지 않습니다." }, { status: 400 });
  }
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
  if (!clientId) {
    return Response.json({ error: "clientId가 필요합니다." }, { status: 400 });
  }
  const lang: GuestLang = GUEST_LANGS.includes(body.lang) ? body.lang : "en";

  const { accepted, rejected } = validateItems(body.items);
  if (accepted.length === 0) {
    return Response.json({ error: "담을 수 있는 메뉴가 없습니다.", rejected }, { status: 422 });
  }

  // 요청 사항: 채팅에서 AI가 정리한 것(원문+한국어) + 바구니 칸에 직접 쓴 것(여기서 번역)
  const notes: RequestNote[] = cleanRequests(body.requests);
  let allergy = body.allergy === true;
  const typed = cleanNote(body.note);
  if (typed) {
    const translated = await translateRequest(typed);
    notes.push({ original: typed, ko: translated?.ko ?? "" });
    if (translated?.allergy) allergy = true;
  }
  // AI가 놓쳐도 알레르기 표시가 빠지지 않게 원문을 한 번 더 살핀다
  if (notes.some((n) => mentionsAllergy(`${n.original} ${n.ko}`))) allergy = true;
  // 알레르기 표시는 있는데 내용이 하나도 없으면, 직원이 반드시 직접 묻도록 주문서에 적어 둔다
  if (allergy && !hasAllergyNote(notes)) {
    notes.unshift({ original: "", ko: "알레르기 있음 — 무엇에 대한 알레르기인지 손님께 직접 확인하세요" });
  }

  let ticket;
  try {
    ticket = await getOrderStore().submit({
      table: body.table,
      clientId,
      lang,
      items: accepted,
      notes,
      allergy,
      needsStaffCheck: body.needsStaffCheck === true,
    });
  } catch (error) {
    if (error instanceof StoreLimitError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
  return Response.json({ ticket: toGuestView(ticket, clientId), rejected });
}
