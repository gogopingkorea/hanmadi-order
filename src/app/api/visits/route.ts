import { isValidTable } from "@/lib/order-rules";
import { getOrderStore } from "@/lib/order-db";
import { allow, clientIp, LIMITS, TOO_MANY } from "@/lib/rate-limit";

// 손님 화면이 처음 열릴 때(또는 "추가 주문"을 누를 때) 테이블별 첫 접속 시각을 기록한다.
// "추가 주문"일 때는 reset: true로 새 시각을 기록한다.
export async function POST(request: Request) {
  if (!allow([`order:${clientIp(request)}`, LIMITS.orderPerIp])) return TOO_MANY();
  const body = await request.json().catch(() => null);
  if (!isValidTable(body?.table)) {
    return Response.json({ error: "테이블 번호가 올바르지 않습니다." }, { status: 400 });
  }
  await getOrderStore().recordVisit(body.table, body.reset === true);
  return Response.json({ ok: true });
}
