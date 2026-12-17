import { beforeEach, describe, expect, it } from "vitest";
import { createOrderStore, RETENTION_MS, toGuestView, toStaffView, type OrderStore } from "./order-store";

let clock = 0;
let store: OrderStore;

const order = (clientId: string, menuId = "samgyeopsal", qty = 1) => ({
  table: "3",
  clientId,
  lang: "en" as const,
  items: [{ menuId, qty }],
  notes: [],
  allergy: false,
  needsStaffCheck: false,
});

beforeEach(() => {
  clock = 1_000_000;
  store = createOrderStore(() => clock);
});

describe("주문 보관함", () => {
  it("확정 전 같은 테이블의 휴대폰 2대 주문은 주문서 하나로 합친다", () => {
    store.submit(order("phone-a", "samgyeopsal", 2));
    store.submit(order("phone-b", "samgyeopsal", 1));
    expect(store.list()).toHaveLength(1);
    const view = toStaffView(store.list()[0]);
    expect(view.items).toEqual([{ menuId: "samgyeopsal", nameKo: "삼겹살", qty: 3, price: 15000 }]);
    expect(view.phoneCount).toBe(2);
  });

  it("되돌려 보내면 손님이 고쳐 다시 보낼 수 있고, 같은 휴대폰 주문은 새 내용으로 바뀐다", () => {
    const t = store.submit(order("phone-a", "samgyeopsal", 2));
    expect(store.sendBack(t.id)?.status).toBe("returned");
    expect(toGuestView(t, "phone-a").mine?.items).toEqual([{ menuId: "samgyeopsal", qty: 2 }]);
    store.submit(order("phone-a", "moksal", 1));
    const again = store.list()[0];
    expect(again.status).toBe("pending");
    expect(again.submissions).toHaveLength(1);
    expect(again.submissions[0].items).toEqual([{ menuId: "moksal", qty: 1 }]);
  });

  it("확정 뒤에 또 주문하면 '추가 주문' 주문서가 따로 생긴다", () => {
    const first = store.submit(order("phone-a"));
    expect(store.confirm(first.id)?.status).toBe("confirmed");
    const second = store.submit(order("phone-a"));
    expect(second.id).not.toBe(first.id);
    expect(second.isAddition).toBe(true);
    expect(first.isAddition).toBe(false);
  });

  it("확인 대기 중인 주문서만 확정·되돌림할 수 있다", () => {
    const t = store.submit(order("phone-a"));
    store.confirm(t.id);
    expect(store.confirm(t.id)).toBeNull();
    expect(store.sendBack(t.id)).toBeNull();
  });

  it("QR 첫 접속부터 직원 확정까지 걸린 시간을 기록한다", () => {
    store.recordVisit("3");
    clock += 60_000;
    store.recordVisit("3"); // 다시 열어도 첫 시각은 그대로
    clock += 60_000;
    const t = store.submit(order("phone-a"));
    clock += 60_000;
    store.confirm(t.id);
    expect(toStaffView(t).elapsedMs).toBe(180_000);
  });

  it("24시간이 지난 주문은 지운다", () => {
    store.submit(order("phone-a"));
    clock += RETENTION_MS + 1;
    expect(store.list()).toHaveLength(0);
  });
});

describe("주문서 닫기", () => {
  it("닫은 주문서에는 다음 손님 주문이 합쳐지지 않고 새 주문서가 생긴다", () => {
    const left = store.submit(order("old-guest", "moksal", 3));
    expect(store.close(left.id)?.status).toBe("closed");
    const next = store.submit(order("new-guest", "samgyeopsal", 1));
    expect(next.id).not.toBe(left.id);
    expect(next.submissions.map((s) => s.clientId)).toEqual(["new-guest"]);
  });

  it("되돌린 주문서도 닫을 수 있고, 확정·닫힌 주문서는 다시 닫거나 확정할 수 없다", () => {
    const t = store.submit(order("phone-a"));
    store.sendBack(t.id);
    expect(store.close(t.id)?.status).toBe("closed");
    expect(store.close(t.id)).toBeNull();
    expect(store.confirm(t.id)).toBeNull();
    const c = store.submit(order("phone-a"));
    store.confirm(c.id);
    expect(store.close(c.id)).toBeNull();
  });
});
