// 주문 보관함 — 서버 메모리에 임시로 보관한다. (PRD 6번: 서버가 다시 켜지면 사라질 수 있음)
// 대화 전체는 저장하지 않고, 조리에 필요한 주문·요청 사항만 남긴다. 24시간이 지나면 지운다. (PRD 7번)
import type { GuestLang } from "@/data/menu";
import { findMenu } from "@/data/menu";
import type { CartItem } from "./order-rules";

export const RETENTION_MS = 24 * 60 * 60 * 1000;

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
  /** QR로 처음 들어온 시각 (추가 주문은 "추가 주문"을 누른 시각) */
  firstVisitAt: number;
  confirmedAt: number | null;
};

export type SubmitInput = Omit<Submission, "submittedAt"> & { table: string };

export function createOrderStore(now: () => number = Date.now) {
  const tickets = new Map<string, Ticket>();
  /** 테이블별, 아직 주문서에 쓰이지 않은 첫 접속 시각 */
  const visits = new Map<string, number>();
  let seq = 0;

  function purge() {
    const limit = now() - RETENTION_MS;
    for (const [id, t] of tickets) if (t.createdAt < limit) tickets.delete(id);
    for (const [table, at] of visits) if (at < limit) visits.delete(table);
  }

  function openTicket(table: string): Ticket | undefined {
    for (const t of tickets.values()) {
      if (t.table === table && (t.status === "pending" || t.status === "returned")) return t;
    }
    return undefined;
  }

  return {
    /** 손님 화면이 열릴 때(또는 "추가 주문"을 누를 때) 호출. 이미 기록된 시각이 있으면 그대로 둔다. */
    recordVisit(table: string) {
      purge();
      if (!visits.has(table)) visits.set(table, now());
    },

    /** 손님이 "확인"을 눌러 주문을 보냄 */
    submit(input: SubmitInput): Ticket {
      purge();
      const { table, ...rest } = input;
      const submission: Submission = { ...rest, submittedAt: now() };
      const open = openTicket(table);
      if (open) {
        // 같은 휴대폰이 다시 보내면 그 휴대폰의 주문을 새 내용으로 바꾼다(되돌림 후 수정 포함).
        const others = open.submissions.filter((s) => s.clientId !== input.clientId);
        open.submissions = [...others, submission];
        open.status = "pending";
        open.updatedAt = now();
        return open;
      }
      const hadConfirmed = [...tickets.values()].some((t) => t.table === table && t.status === "confirmed");
      const ticket: Ticket = {
        id: `${now().toString(36)}-${(++seq).toString(36)}`,
        table,
        status: "pending",
        isAddition: hadConfirmed,
        submissions: [submission],
        createdAt: now(),
        updatedAt: now(),
        firstVisitAt: visits.get(table) ?? now(),
        confirmedAt: null,
      };
      visits.delete(table);
      tickets.set(ticket.id, ticket);
      return ticket;
    },

    /** 직원 화면용: 최근 주문서가 위로 */
    list(): Ticket[] {
      purge();
      return [...tickets.values()].sort((a, b) => b.createdAt - a.createdAt);
    },

    /** 손님 화면용: 이 테이블의 가장 최근 주문서 */
    latestForTable(table: string): Ticket | undefined {
      purge();
      return [...tickets.values()].filter((t) => t.table === table).sort((a, b) => b.createdAt - a.createdAt)[0];
    },

    /** 직원 "확정" → 주방 전달됨. 확인 대기 중인 주문서만 확정할 수 있다. */
    confirm(id: string): Ticket | null {
      purge();
      const t = tickets.get(id);
      if (!t || t.status !== "pending") return null;
      t.status = "confirmed";
      t.confirmedAt = now();
      t.updatedAt = now();
      return t;
    },

    /**
     * 직원 "주문서 닫기" → 확정하지 않고 끝낸다. 확인 대기·고치는 중인 주문서만 닫을 수 있다.
     * 닫힌 주문서에는 더 합쳐지지 않으므로, 같은 테이블 다음 손님 주문이 섞이지 않는다.
     */
    close(id: string): Ticket | null {
      purge();
      const t = tickets.get(id);
      if (!t || (t.status !== "pending" && t.status !== "returned")) return null;
      t.status = "closed";
      t.updatedAt = now();
      return t;
    },

    /** 직원 "되돌려 보내기" → 손님이 고쳐서 다시 보낸다 */
    sendBack(id: string): Ticket | null {
      purge();
      const t = tickets.get(id);
      if (!t || t.status !== "pending") return null;
      t.status = "returned";
      t.updatedAt = now();
      return t;
    },
  };
}

export type OrderStore = ReturnType<typeof createOrderStore>;

// 개발 서버가 코드를 다시 불러와도 보관함이 유지되도록 globalThis에 둔다.
const g = globalThis as typeof globalThis & { __hanmadiOrderStore?: OrderStore };
export function getOrderStore(): OrderStore {
  g.__hanmadiOrderStore ??= createOrderStore();
  return g.__hanmadiOrderStore;
}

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
  createdAt: number;
  updatedAt: number;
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
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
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
    status: t.status,
    isAddition: t.isAddition,
    mine: s ? { items: s.items, notes: s.notes, allergy: s.allergy, needsStaffCheck: s.needsStaffCheck } : null,
  };
}
