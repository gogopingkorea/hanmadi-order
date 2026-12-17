import { isValidTable } from "@/lib/order-rules";
import { getOrderStore } from "@/lib/order-store";

// 손님 화면이 처음 열릴 때(또는 "추가 주문"을 누를 때) 테이블별 첫 접속 시각을 기록한다.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isValidTable(body?.table)) {
    return Response.json({ error: "테이블 번호가 올바르지 않습니다." }, { status: 400 });
  }
  getOrderStore().recordVisit(body.table);
  return Response.json({ ok: true });
}
