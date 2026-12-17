import { getOrderStore, toStaffView } from "@/lib/order-store";
import { isStaffKey } from "@/lib/staff-auth";

// 직원이 주문서를 "확정"(주방 전달됨)하거나 "되돌려 보내기" 한다.
export async function POST(request: Request, ctx: RouteContext<"/api/staff/[key]/orders/[id]">) {
  const { key, id } = await ctx.params;
  if (!isStaffKey(key)) return Response.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const store = getOrderStore();
  const ticket =
    body?.action === "confirm" ? store.confirm(id) : body?.action === "return" ? store.sendBack(id) : undefined;
  if (ticket === undefined) {
    return Response.json({ error: "action은 confirm 또는 return이어야 합니다." }, { status: 400 });
  }
  if (ticket === null) {
    return Response.json({ error: "확인 대기 중인 주문서가 아닙니다." }, { status: 409 });
  }
  return Response.json({ ticket: toStaffView(ticket) });
}
