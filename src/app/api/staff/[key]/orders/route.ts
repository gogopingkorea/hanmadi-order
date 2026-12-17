import { connection } from "next/server";
import { getOrderStore } from "@/lib/order-db";
import { toStaffView } from "@/lib/order-store";
import { clientIp } from "@/lib/rate-limit";
import { checkStaffAccess, staffDenied } from "@/lib/staff-auth";

// 직원 화면이 2초마다 주문서 목록을 읽어 간다. 비밀 값이 틀리면 없는 주소처럼 404.
export async function GET(request: Request, ctx: RouteContext<"/api/staff/[key]/orders">) {
  await connection();
  const { key } = await ctx.params;
  const access = checkStaffAccess(key, clientIp(request));
  if (access !== "ok") return staffDenied(access);
  const tickets = await getOrderStore().list();
  return Response.json({ tickets: tickets.map(toStaffView), now: Date.now() });
}
