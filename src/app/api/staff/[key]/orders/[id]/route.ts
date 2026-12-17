import { getOrderStore, toStaffView } from "@/lib/order-store";
import { isStaffKey } from "@/lib/staff-auth";

// 직원이 주문서를 "확정"(주방 전달됨), "되돌려 보내기", "주문서 닫기"(확정하지 않고 끝냄) 한다.
export async function POST(request: Request, ctx: RouteContext<"/api/staff/[key]/orders/[id]">) {
  const { key, id } = await ctx.params;
  if (!isStaffKey(key)) return Response.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const store = getOrderStore();
  const actions = { confirm: store.confirm, return: store.sendBack, close: store.close } as const;
  const name: unknown = body?.action;
  const action = name === "confirm" || name === "return" || name === "close" ? actions[name] : undefined;
  if (!action) {
    return Response.json({ error: "action은 confirm, return, close 중 하나여야 합니다." }, { status: 400 });
  }
  const ticket = action(id);
  if (ticket === null) {
    return Response.json({ error: "지금 상태에서는 할 수 없는 동작입니다." }, { status: 409 });
  }
  return Response.json({ ticket: toStaffView(ticket) });
}
