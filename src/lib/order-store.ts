// 주문 보관함의 규칙 — 합치기, 추가 주문, 알레르기 이어 붙이기, 확정·되돌림·닫기를 정한다.
// 실제 저장은 OrderRepo가 맡는다: 앱은 Supabase(order-db.ts), 시험은 메모리(order-repo-memory.ts).
// 대화 전체는 저장하지 않고, 조리에 필요한 주문·요청 사항만 남긴다. 24시간이 지나면 지운다. (PRD 7번)
import type { GuestLang } from "@/data/menu";
import { findMenu } from "@/data/menu";
import { mentionsAllergy, type CartItem } from "./order-rules";

export const RETENTION_MS = 24 * 60 * 60 * 1000;
/** 화면만 열고 주문하지 않은 첫 접속 시각은 2시간 뒤 버린다(다음 손님 시간에 섞이지 않게) */
export const VISIT_TTL_MS = 2 * 60 * 60 * 1000;
/** 보관 기록이 끝없이 늘지 않게 하는 상한 */
export const MAX_TICKETS = 500;
export const MAX_PHONES_PER_TICKET = 10;

/** 보관함 상한에 걸려 주문을 받을 수 없을 때 */
export class StoreLimitError extends Error {}

/**
 * pending: 손님 확인 후 직원 확인 대기 / returned: 직원이 되돌려 보냄 / confirmed: 직원 확정 = 주방 전달됨
 * closed: 확정하지 않고 직원이 닫음(손님이 떠남 등). 주방에 가지 않고, 다음 주문은 새 주문서로 시작한다.
 */
export type TicketStatus = "pending" | "returned" | "confirmed" | "closed";

/** 요청 사항: 손님 원문 + 한국어 번역 (번역이 없으면 ko는 빈 문자열) */
export type RequestNote = { original: string; ko: string };

/** 휴대폰 한 대가 보낸 주문 */
export type Submission = {
  clientId: string;
  lang: GuestLang;
  items: CartItem[];
  notes: RequestNote[];
  allergy: boolean;
  needsStaffCheck: boolean;
  submittedAt: number;
  /** 직원이 되돌려 보낸 뒤 이 휴대폰이 아직 고쳐 보내지 않음 */
  awaitingFix: boolean;
};

/** 테이블별 주문서. 확정 전인 같은 테이블 주문은 하나의 주문서로 합친다. */
export type Ticket = {
  id: string;
  table: string;
  status: TicketStatus;
  isAddition: boolean;
  submissions: Submission[];
  createdAt: number;
  updatedAt: number;
  /** 바뀔 때마다 1씩 오른다. 직원이 본 내용 그대로 확정하는지 확인하는 데 쓴다 */
  version: number;
  /** QR로 처음 들어온 시각 (추가 주문은 "추가 주문"을 누른 시각) */
  firstVisitAt: number;
  confirmedAt: number | null;
};

export type SubmitInput = Omit<Submission, "submittedAt" | "awaitingFix"> & { table: string };

/**
 * 저장소. Vercel은 서버를 여러 대 띄우므로, 모든 서버가 같은 저장소를 읽고 써야 한다.
 * 동시에 고쳐도 먼저 저장된 내용을 덮어쓰지 않도록, 고칠 때는 읽었을 때의 version을 함께 확인한다.
 */
export interface OrderRepo {
  /** since 이후에 만들어진 주문서. 최근 것이 위로 */
  listTickets(query: { since: number; table?: string; limit?: number }): Promise<Ticket[]>;
  getTicket(id: string, since: number): Promise<Ticket | null>;
  countTickets(since: number): Promise<number>;
  /** 새 주문서 저장. 같은 테이블에 확정 전 주문서가 그사이 생겼으면 저장하지 않고 false */
  insertTicket(ticket: Ticket): Promise<boolean>;
  /** 저장된 version이 readVersion 그대로일 때만 저장. 그사이 바뀌었으면 false */
  updateTicket(ticket: Ticket, readVersion: number): Promise<boolean>;
  getVisit(table: string, since: number): Promise<number | null>;
  setVisit(table: string, at: number): Promise<void>;
  clearVisit(table: string): Promise<void>;
}

/** 다른 휴대폰·직원과 동시에 고쳐 저장하지 못했을 때, 다시 읽어 시도하는 횟수 */
const MAX_ATTEMPTS = 15;
const pause = (attempt: number) => new Promise((r) => setTimeout(r, Math.random() * 20 * (attempt + 1)));

const noteKey = (n: RequestNote) => `${n.original}\u0000${n.ko}`;
const isOpen = (t: Ticket) => t.status === "pending" || t.status === "returned";

export function createOrderStore(repo: OrderRepo, now: () => number = Date.now) {
  const since = () => now() - RETENTION_MS;
  const visitSince = () => now() - VISIT_TTL_MS;

  /** 바뀐 내용을 담은 새 주문서(버전 +1) */
  const changed = (t: Ticket, patch: Partial<Ticket>): Ticket => ({
    ...t,
    ...patch,
    updatedAt: now(),
    version: t.version + 1,
  });

  /** 앞서 같은 휴대폰이 알레르기를 말했으면, 추가 주문에도 [알레르기]와 그 내용을 이어 붙인다 */
  function carryAllergy(input: Pick<Submission, "notes" | "allergy">, mineEarlier: Submission[]) {
    if (!mineEarlier.some((s) => s.allergy)) return { notes: input.notes, allergy: input.allergy };
    const seen = new Set(input.notes.map(noteKey));
    const carried = mineEarlier
      .filter((s) => s.allergy)
      .flatMap((s) => s.notes.filter((n) => mentionsAllergy(`${n.original} ${n.ko}`)))
      .filter((n) => !seen.has(noteKey(n)) && seen.add(noteKey(n)));
    return { notes: [...carried, ...input.notes], allergy: true };
  }

  /** 주문서 상태 바꾸기. 할 수 없는 상태면 null, 직원이 본 버전과 다르면 "stale" */
  async function transition(
    id: string,
    from: TicketStatus[],
    patch: (t: Ticket) => Partial<Ticket>,
    expectedVersion?: number,
  ): Promise<Ticket | null | "stale"> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const t = await repo.getTicket(id, since());
      if (!t) return null;
      if (expectedVersion !== undefined && t.version !== expectedVersion) return "stale";
      if (!from.includes(t.status)) return null;
      const next = changed(t, patch(t));
      if (await repo.updateTicket(next, t.version)) return next;
      await pause(attempt);
    }
    throw new StoreLimitError("주문서가 계속 바뀌고 있습니다. 잠시 후 다시 시도해 주세요.");
  }

  const withAwaitingFix = (t: Ticket, awaitingFix: boolean) => t.submissions.map((s) => ({ ...s, awaitingFix }));

  return {
    /**
     * 손님 화면이 열릴 때 호출. 이미 기록된 시각이 있으면 그대로 둔다.
     * "추가 주문"을 누를 때는 reset=true로 새 시각을 기록한다(추가 주문의 시작 시각).
     */
    async recordVisit(table: string, reset = false): Promise<void> {
      if (reset || (await repo.getVisit(table, visitSince())) === null) await repo.setVisit(table, now());
    },

    /** 손님이 "확인"을 눌러 주문을 보냄 */
    async submit(input: SubmitInput): Promise<Ticket> {
      const { table, ...rest } = input;
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const onTable = await repo.listTickets({ since: since(), table });
        const open = onTable.find(isOpen);
        const earlier = onTable.filter((t) => t !== open);
        const mineEarlier = earlier.flatMap((t) => t.submissions.filter((s) => s.clientId === input.clientId));
        const submission: Submission = {
          ...rest,
          ...carryAllergy(rest, mineEarlier),
          submittedAt: now(),
          awaitingFix: false,
        };

        if (open) {
          const others = open.submissions.filter((s) => s.clientId !== input.clientId);
          if (others.length >= MAX_PHONES_PER_TICKET) throw new StoreLimitError("한 주문서에 휴대폰이 너무 많습니다.");
          // 같은 휴대폰이 다시 보내면 그 휴대폰의 주문을 새 내용으로 바꾼다(되돌림 후 수정 포함).
          // 다른 휴대폰의 "고치는 중" 표시는 그대로 두어, 그 휴대폰도 고칠 기회를 잃지 않게 한다.
          const next = changed(open, { submissions: [...others, submission], status: "pending" });
          if (await repo.updateTicket(next, open.version)) {
            // 이 테이블에 남은 첫 접속 시각은 이미 이 주문서에 쓰인 것으로 보고 지운다
            await repo.clearVisit(table);
            return next;
          }
        } else {
          const [count, visitAt] = await Promise.all([
            repo.countTickets(since()),
            repo.getVisit(table, visitSince()),
          ]);
          if (count >= MAX_TICKETS) throw new StoreLimitError("보관 중인 주문서가 너무 많습니다.");
          const at = now();
          const ticket: Ticket = {
            id: `${at.toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
            table,
            status: "pending",
            // 추가 주문: 이 휴대폰이 같은 테이블에서 이미 확정받은 적이 있을 때만.
            // (테이블 기준으로 보면 다음 손님 무리의 첫 주문까지 "추가 주문"이 되어 버린다)
            isAddition: earlier.some(
              (t) => t.status === "confirmed" && t.submissions.some((s) => s.clientId === input.clientId),
            ),
            submissions: [submission],
            createdAt: at,
            updatedAt: at,
            version: 1,
            firstVisitAt: visitAt ?? at,
            confirmedAt: null,
          };
          if (await repo.insertTicket(ticket)) {
            await repo.clearVisit(table);
            return ticket;
          }
        }
        // 그사이 같은 테이블 주문서가 바뀌었다 → 다시 읽어서 합친다
        await pause(attempt);
      }
      throw new StoreLimitError("주문이 몰려 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    },

    /** 직원 화면용: 최근 주문서가 위로 */
    list(): Promise<Ticket[]> {
      return repo.listTickets({ since: since() });
    },

    /** 손님 화면용: 이 테이블의 가장 최근 주문서 */
    async latestForTable(table: string): Promise<Ticket | undefined> {
      return (await repo.listTickets({ since: since(), table, limit: 1 }))[0];
    },

    /**
     * 직원 "확정" → 주방 전달됨. 확인 대기 중인 주문서만 확정할 수 있다.
     * 직원이 본 version을 주면, 그사이 주문서가 바뀌었을 때 확정하지 않고 "stale"을 돌려준다.
     */
    confirm(id: string, expectedVersion?: number) {
      return transition(
        id,
        ["pending"],
        (t) => ({ status: "confirmed", confirmedAt: now(), submissions: withAwaitingFix(t, false) }),
        expectedVersion,
      );
    },

    /**
     * 직원 "주문서 닫기" → 확정하지 않고 끝낸다. 확인 대기·고치는 중인 주문서만 닫을 수 있다.
     * 닫힌 주문서에는 더 합쳐지지 않으므로, 같은 테이블 다음 손님 주문이 섞이지 않는다.
     */
    close(id: string) {
      return transition(id, ["pending", "returned"], (t) => ({
        status: "closed",
        submissions: withAwaitingFix(t, false),
      }));
    },

    /**
     * 직원 "되돌려 보내기" → 손님이 고쳐서 다시 보낸다.
     * 휴대폰마다 "고치는 중"으로 표시하고, 각 휴대폰이 다시 보내면 그 휴대폰 표시만 풀린다.
     */
    sendBack(id: string) {
      return transition(id, ["pending"], (t) => ({ status: "returned", submissions: withAwaitingFix(t, true) }));
    },
  };
}

export type OrderStore = ReturnType<typeof createOrderStore>;

// ───────── 화면에 보낼 모양으로 바꾸기 ─────────

export type StaffTicketView = {
  id: string;
  table: string;
  status: TicketStatus;
  isAddition: boolean;
  allergy: boolean;
  needsStaffCheck: boolean;
  /** 같은 테이블 휴대폰들의 주문을 메뉴별로 합친 것 */
  items: { menuId: string; nameKo: string; qty: number; price: number }[];
  total: number;
  notes: RequestNote[];
  phoneCount: number;
  /** 되돌려 보낸 뒤 아직 고쳐 보내지 않은 휴대폰 수 */
  awaitingFixCount: number;
  createdAt: number;
  updatedAt: number;
  version: number;
  /** QR 접속부터 확정까지 걸린 시간(ms). 확정 전이면 null */
  elapsedMs: number | null;
};

export function toStaffView(t: Ticket): StaffTicketView {
  const qtyById = new Map<string, number>();
  for (const s of t.submissions) {
    for (const it of s.items) qtyById.set(it.menuId, (qtyById.get(it.menuId) ?? 0) + it.qty);
  }
  const items = [...qtyById].map(([menuId, qty]) => {
    const menu = findMenu(menuId);
    return { menuId, nameKo: menu?.name.ko ?? menuId, qty, price: menu?.price ?? 0 };
  });
  return {
    id: t.id,
    table: t.table,
    status: t.status,
    isAddition: t.isAddition,
    allergy: t.submissions.some((s) => s.allergy),
    needsStaffCheck: t.submissions.some((s) => s.needsStaffCheck),
    items,
    total: items.reduce((sum, it) => sum + it.price * it.qty, 0),
    notes: t.submissions.flatMap((s) => s.notes),
    phoneCount: t.submissions.length,
    awaitingFixCount: t.submissions.filter((s) => s.awaitingFix).length,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    version: t.version,
    elapsedMs: t.confirmedAt === null ? null : t.confirmedAt - t.firstVisitAt,
  };
}

export type GuestTicketView = {
  id: string;
  status: TicketStatus;
  isAddition: boolean;
  /** 이 휴대폰이 보낸 주문 (없으면 null) */
  mine: { items: CartItem[]; notes: RequestNote[]; allergy: boolean; needsStaffCheck: boolean } | null;
};

export function toGuestView(t: Ticket, clientId: string): GuestTicketView {
  const s = t.submissions.find((x) => x.clientId === clientId);
  return {
    id: t.id,
    // 다른 휴대폰이 먼저 고쳐 보내 주문서가 "확인 대기"가 되어도, 이 휴대폰이 아직 안 고쳤으면 "고치는 중"으로 보여 준다
    status: s?.awaitingFix ? "returned" : t.status,
    isAddition: t.isAddition,
    mine: s ? { items: s.items, notes: s.notes, allergy: s.allergy, needsStaffCheck: s.needsStaffCheck } : null,
  };
}
