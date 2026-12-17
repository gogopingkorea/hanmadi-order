import { getOrderStore, toStaffView } from "@/lib/order-store";
import { clientIp } from "@/lib/rate-limit";
import { checkStaffAccess, staffDenied } from "@/lib/staff-auth";

// 직원이 주문서를 "확정"(주방 전달됨), "되돌려 보내기", "주문서 닫기"(확정하지 않고 끝냄) 한다.
export async function POST(request: Request, ctx: RouteContext<"/api/staff/[key]/orders/[id]">) {
  const { key, id } = await ctx.params;
  const access = checkStaffAccess(key, clientIp(request));
  if (access !== "ok") return staffDenied(access);

  const body = await request.json().catch(() => null);
  const store = getOrderStore();
  const actions = { confirm: store.confirm, return: store.sendBack, close: store.close } as const;
  const name: unknown = body?.action;
  const action = name === "confirm" || name === "return" || name === "close" ? actions[name] : undefined;
  if (!action) {
    return Response.json({ error: "action은 confirm, return, close 중 하나여야 합니다." }, { status: 400 });
  }
  // 확정은 직원이 본 내용(version) 그대로일 때만. 그사이 다른 휴대폰 주문이 합쳐졌으면 다시 보게 한다.
  if (name === "confirm" && typeof body?.version === "number") {
    const current = store.get(id);
    if (current && current.version !== body.version) {
      return Response.json(
        { error: "그사이 주문서가 바뀌었습니다. 바뀐 내용을 확인한 뒤 다시 확정하세요.", stale: true },
        { status: 409 },
      );
    }
  }
  const ticket = action(id);
  if (ticket === null) {
    return Response.json({ error: "지금 상태에서는 할 수 없는 동작입니다." }, { status: 409 });
  }
  return Response.json({ ticket: toStaffView(ticket) });
}
