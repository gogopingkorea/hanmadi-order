import { connection, type NextRequest } from "next/server";
import { isValidTable } from "@/lib/order-rules";
import { getOrderStore } from "@/lib/order-db";
import { toGuestView } from "@/lib/order-store";

// 손님 화면이 2초마다 자기 테이블의 주문 상태를 읽어 간다.
export async function GET(request: NextRequest, ctx: RouteContext<"/api/orders/table/[table]">) {
  await connection(); // 매번 새로 읽어야 하므로 미리 만들어 두지 않는다
  const { table } = await ctx.params;
  if (!isValidTable(table)) {
    return Response.json({ error: "테이블 번호가 올바르지 않습니다." }, { status: 400 });
  }
  const clientId = request.nextUrl.searchParams.get("clientId") ?? "";
  const ticket = await getOrderStore().latestForTable(table);
  return Response.json({ ticket: ticket ? toGuestView(ticket, clientId) : null });
}
