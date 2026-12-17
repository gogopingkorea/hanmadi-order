import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryRepo } from "./order-repo-memory";
import {
  createOrderStore,
  MAX_PHONES_PER_TICKET,
  RETENTION_MS,
  StoreLimitError,
  toGuestView,
  toStaffView,
  VISIT_TTL_MS,
  type OrderStore,
  type Ticket,
} from "./order-store";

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

/** 상태 바꾸기가 성공해야 하는 곳에서 쓴다 */
function ok(result: Ticket | null | "stale"): Ticket {
  if (result === null || result === "stale") throw new Error(`바뀌지 않음: ${result}`);
  return result;
}
/** 저장소에 지금 저장된 주문서 */
async function saved(id: string): Promise<Ticket> {
  const t = (await store.list()).find((x) => x.id === id);
  if (!t) throw new Error("저장된 주문서가 없음");
  return t;
}

beforeEach(() => {
  clock = 1_000_000;
  store = createOrderStore(createMemoryRepo(), () => clock);
});

describe("주문 보관함", () => {
  it("확정 전 같은 테이블의 휴대폰 2대 주문은 주문서 하나로 합친다", async () => {
    await store.submit(order("phone-a", "samgyeopsal", 2));
    await store.submit(order("phone-b", "samgyeopsal", 1));
    const list = await store.list();
    expect(list).toHaveLength(1);
    const view = toStaffView(list[0]);
    expect(view.items).toEqual([{ menuId: "samgyeopsal", nameKo: "삼겹살", qty: 3, price: 15000 }]);
    expect(view.phoneCount).toBe(2);
  });

  it("되돌려 보내면 손님이 고쳐 다시 보낼 수 있고, 같은 휴대폰 주문은 새 내용으로 바뀐다", async () => {
    const t = await store.submit(order("phone-a", "samgyeopsal", 2));
    const returned = ok(await store.sendBack(t.id));
    expect(returned.status).toBe("returned");
    expect(toGuestView(returned, "phone-a").mine?.items).toEqual([{ menuId: "samgyeopsal", qty: 2 }]);
    await store.submit(order("phone-a", "moksal", 1));
    const again = await saved(t.id);
    expect(again.status).toBe("pending");
    expect(again.submissions).toHaveLength(1);
    expect(again.submissions[0].items).toEqual([{ menuId: "moksal", qty: 1 }]);
  });

  it("확정 뒤에 또 주문하면 '추가 주문' 주문서가 따로 생긴다", async () => {
    const first = await store.submit(order("phone-a"));
    expect(ok(await store.confirm(first.id)).status).toBe("confirmed");
    const second = await store.submit(order("phone-a"));
    expect(second.id).not.toBe(first.id);
    expect(second.isAddition).toBe(true);
    expect((await saved(first.id)).isAddition).toBe(false);
  });

  it("확인 대기 중인 주문서만 확정·되돌림할 수 있다", async () => {
    const t = await store.submit(order("phone-a"));
    await store.confirm(t.id);
    expect(await store.confirm(t.id)).toBeNull();
    expect(await store.sendBack(t.id)).toBeNull();
    expect(await store.confirm("없는-주문서")).toBeNull();
  });

  it("QR 첫 접속부터 직원 확정까지 걸린 시간을 기록한다", async () => {
    await store.recordVisit("3");
    clock += 60_000;
    await store.recordVisit("3"); // 다시 열어도 첫 시각은 그대로
    clock += 60_000;
    const t = await store.submit(order("phone-a"));
    clock += 60_000;
    expect(toStaffView(ok(await store.confirm(t.id))).elapsedMs).toBe(180_000);
  });

  it("24시간이 지난 주문은 보이지 않고 바꿀 수도 없다", async () => {
    const t = await store.submit(order("phone-a"));
    clock += RETENTION_MS + 1;
    expect(await store.list()).toHaveLength(0);
    expect(await store.latestForTable("3")).toBeUndefined();
    expect(await store.confirm(t.id)).toBeNull();
  });
});

describe("주문서 닫기", () => {
  it("닫은 주문서에는 다음 손님 주문이 합쳐지지 않고 새 주문서가 생긴다", async () => {
    const left = await store.submit(order("old-guest", "moksal", 3));
    expect(ok(await store.close(left.id)).status).toBe("closed");
    const next = await store.submit(order("new-guest", "samgyeopsal", 1));
    expect(next.id).not.toBe(left.id);
    expect(next.submissions.map((s) => s.clientId)).toEqual(["new-guest"]);
  });

  it("되돌린 주문서도 닫을 수 있고, 확정·닫힌 주문서는 다시 닫거나 확정할 수 없다", async () => {
    const t = await store.submit(order("phone-a"));
    await store.sendBack(t.id);
    expect(ok(await store.close(t.id)).status).toBe("closed");
    expect(await store.close(t.id)).toBeNull();
    expect(await store.confirm(t.id)).toBeNull();
    const c = await store.submit(order("phone-a"));
    await store.confirm(c.id);
    expect(await store.close(c.id)).toBeNull();
  });
});

describe("검토에서 나온 중요 문제", () => {
  it("휴대폰 2대 주문을 되돌렸을 때 A만 고쳐 보내도 B는 계속 '고치는 중'으로 보인다", async () => {
    await store.submit(order("phone-a", "samgyeopsal", 1));
    const { id } = await store.submit(order("phone-b", "moksal", 1));
    await store.sendBack(id);
    await store.submit(order("phone-a", "samgyeopsal", 2));
    const t = await saved(id);
    expect(t.status).toBe("pending");
    expect(toGuestView(t, "phone-a").status).toBe("pending");
    expect(toGuestView(t, "phone-b").status).toBe("returned");
    expect(toStaffView(t).awaitingFixCount).toBe(1);
    await store.submit(order("phone-b", "moksal", 2));
    expect(toStaffView(await saved(id)).awaitingFixCount).toBe(0);
  });

  it("직원이 본 뒤 다른 휴대폰 주문이 합쳐지면 확정하지 않고 다시 보게 한다", async () => {
    const seen = await store.submit(order("phone-a"));
    const merged = await store.submit(order("phone-b"));
    expect(merged.version).toBeGreaterThan(seen.version);
    expect(await store.confirm(seen.id, seen.version)).toBe("stale");
    expect((await saved(seen.id)).status).toBe("pending");
    expect(ok(await store.confirm(seen.id, merged.version)).status).toBe("confirmed");
  });

  it("다른 휴대폰이 기존 주문서에 합쳐 보내면 남은 접속 시각을 지우고, '추가 주문'은 새 시각으로 잰다", async () => {
    const first = await store.submit(order("phone-a"));
    await store.recordVisit("3"); // 휴대폰 B가 화면을 엶
    clock += 60_000;
    await store.submit(order("phone-b")); // 기존 주문서에 합쳐짐 → B의 접속 시각은 쓰인 것으로 보고 지움
    await store.confirm(first.id);
    clock += 10 * 60_000;
    await store.recordVisit("3", true); // "추가 주문" 누름
    clock += 30_000;
    const extra = await store.submit(order("phone-a"));
    clock += 30_000;
    expect(toStaffView(ok(await store.confirm(extra.id))).elapsedMs).toBe(60_000);
  });

  it("화면만 열고 주문하지 않은 접속 시각은 2시간 뒤 버린다", async () => {
    await store.recordVisit("3");
    clock += VISIT_TTL_MS + 1;
    const t = await store.submit(order("phone-a"));
    clock += 5_000;
    expect(toStaffView(ok(await store.confirm(t.id))).elapsedMs).toBe(5_000);
  });

  it("확정된 뒤 같은 테이블의 새 손님(다른 휴대폰) 첫 주문은 '추가 주문'이 아니다", async () => {
    const t = await store.submit(order("party1-phone"));
    await store.confirm(t.id);
    expect((await store.submit(order("party2-phone"))).isAddition).toBe(false);
  });

  it("같은 휴대폰이 앞서 알레르기를 말했으면 추가 주문에도 [알레르기]와 내용이 이어진다", async () => {
    const allergyNote = { original: "エビアレルギー", ko: "새우 알레르기" };
    const t = await store.submit({
      ...order("phone-a"),
      allergy: true,
      notes: [allergyNote, { original: "less spicy", ko: "덜 맵게" }],
    });
    await store.confirm(t.id);
    const extra = await store.submit(order("phone-a", "doenjang", 1));
    expect(extra.isAddition).toBe(true);
    expect(toStaffView(extra).allergy).toBe(true);
    expect(toStaffView(extra).notes).toEqual([allergyNote]);
    // 다른 휴대폰에는 옮겨 가지 않는다
    await store.confirm(extra.id);
    expect(toStaffView(await store.submit(order("phone-z"))).allergy).toBe(false);
  });

  it("한 주문서에 휴대폰은 10대까지만 합친다", async () => {
    for (let i = 0; i < MAX_PHONES_PER_TICKET; i++) await store.submit(order(`p${i}`));
    await expect(store.submit(order("p-extra"))).rejects.toThrow(StoreLimitError);
  });
});

// Vercel은 요청마다 다른 서버가 받을 수 있다. 저장소를 함께 쓰는 서버 여러 대로 흉내 낸다.
describe("서버가 여러 대일 때", () => {
  it("한 서버가 받은 주문을 다른 서버의 직원 화면에서 보고 확정할 수 있다", async () => {
    const repo = createMemoryRepo();
    const serverA = createOrderStore(repo, () => clock);
    const serverB = createOrderStore(repo, () => clock);
    const t = await serverA.submit(order("phone-a"));
    expect((await serverB.list()).map((x) => x.id)).toEqual([t.id]);
    ok(await serverB.confirm(t.id, t.version));
    expect((await serverA.latestForTable("3"))?.status).toBe("confirmed");
  });

  it("휴대폰 8대가 동시에 첫 주문을 보내도 주문서 한 장에 모두 들어간다", async () => {
    const repo = createMemoryRepo();
    const phones = Array.from({ length: 8 }, (_, i) => `phone-${i}`);
    await Promise.all(phones.map((p) => createOrderStore(repo, () => clock).submit(order(p))));
    const list = await createOrderStore(repo, () => clock).list();
    expect(list).toHaveLength(1);
    expect(list[0].submissions.map((s) => s.clientId).sort()).toEqual(phones);
  });
});
