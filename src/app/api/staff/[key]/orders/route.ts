import { connection } from "next/server";
import { getOrderStore, toStaffView } from "@/lib/order-store";
import { isStaffKey } from "@/lib/staff-auth";

// 직원 화면이 2초마다 주문서 목록을 읽어 간다. 비밀 값이 틀리면 없는 주소처럼 404.
export async function GET(_request: Request, ctx: RouteContext<"/api/staff/[key]/orders">) {
  await connection();
  const { key } = await ctx.params;
  if (!isStaffKey(key)) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ tickets: getOrderStore().list().map(toStaffView), now: Date.now() });
}
