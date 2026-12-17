import { GUEST_LANGS, type GuestLang } from "@/data/menu";
import { cleanNote, isValidTable, mentionsAllergy, validateItems } from "@/lib/order-rules";
import { getOrderStore, toGuestView } from "@/lib/order-store";

// 손님이 "확인"을 눌러 주문을 보낸다. 서버가 규칙(메뉴 존재·품절·수량 1~20)으로 한 번 더 거른다.
export async function POST(request: Request) {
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

  const note = cleanNote(body.note);
  // 7번(AI 연결) 전까지 한국어 번역은 비워 둔다. 직원 화면에는 원문이 그대로 보인다.
  const notes = note ? [{ original: note, ko: "" }] : [];

  const ticket = getOrderStore().submit({
    table: body.table,
    clientId,
    lang,
    items: accepted,
    notes,
    allergy: mentionsAllergy(note),
    needsStaffCheck: false,
  });
  return Response.json({ ticket: toGuestView(ticket, clientId), rejected });
}
