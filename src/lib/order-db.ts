import "server-only";
// 실제 주문 저장소 — Supabase. 테이블 정의는 supabase/migrations/ 에 있다.
// 비밀 키(SUPABASE_SECRET_KEY)는 서버에서만 쓴다. 공개 키로는 이 테이블을 읽거나 쓸 수 없다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createOrderStore, type OrderRepo, type OrderStore, type Submission, type Ticket } from "./order-store";

const TIMEOUT_MS = 8000;
/** Postgres: 겹치면 안 되는 값이 겹침(같은 테이블에 확정 전 주문서가 이미 있음) */
const UNIQUE_VIOLATION = "23505";

type TicketRow = {
  id: string;
  table_no: string;
  status: Ticket["status"];
  is_addition: boolean;
  submissions: Submission[];
  version: number;
  first_visit_at: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
};

const iso = (ms: number) => new Date(ms).toISOString();

const toRow = (t: Ticket): TicketRow => ({
  id: t.id,
  table_no: t.table,
  status: t.status,
  is_addition: t.isAddition,
  submissions: t.submissions,
  version: t.version,
  first_visit_at: iso(t.firstVisitAt),
  created_at: iso(t.createdAt),
  updated_at: iso(t.updatedAt),
  confirmed_at: t.confirmedAt === null ? null : iso(t.confirmedAt),
});

const toTicket = (r: TicketRow): Ticket => ({
  id: r.id,
  table: r.table_no,
  status: r.status,
  isAddition: r.is_addition,
  submissions: r.submissions,
  version: r.version,
  firstVisitAt: Date.parse(r.first_visit_at),
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
  confirmedAt: r.confirmed_at === null ? null : Date.parse(r.confirmed_at),
});

/** 저장소 오류. 손님 주문 내용이 기록에 남지 않게 코드와 메시지만 남긴다 */
function fail(what: string, error: { code?: string; message: string }): never {
  throw new Error(`주문 저장소 오류(${what}): ${error.code ?? ""} ${error.message}`);
}

export function createSupabaseRepo(db: SupabaseClient): OrderRepo {
  const tickets = () => db.from("order_tickets");
  const visits = () => db.from("table_visits");

  return {
    async listTickets({ since, table, limit }) {
      let query = tickets().select("*").gte("created_at", iso(since)).order("created_at", { ascending: false });
      if (table !== undefined) query = query.eq("table_no", table);
      if (limit !== undefined) query = query.limit(limit);
      const { data, error } = await query;
      if (error) fail("목록", error);
      return (data as TicketRow[]).map(toTicket);
    },
    async getTicket(id, since) {
      const { data, error } = await tickets().select("*").eq("id", id).gte("created_at", iso(since)).maybeSingle();
      if (error) fail("조회", error);
      return data ? toTicket(data as TicketRow) : null;
    },
    async countTickets(since) {
      const { count, error } = await tickets()
        .select("id", { count: "exact", head: true })
        .gte("created_at", iso(since));
      if (error) fail("개수", error);
      return count ?? 0;
    },
    async insertTicket(ticket) {
      const { error } = await tickets().insert(toRow(ticket));
      if (error?.code === UNIQUE_VIOLATION) return false;
      if (error) fail("새 주문서", error);
      return true;
    },
    async updateTicket(ticket, readVersion) {
      const { data, error } = await tickets()
        .update(toRow(ticket))
        .eq("id", ticket.id)
        .eq("version", readVersion)
        .select("id");
      if (error) fail("주문서 수정", error);
      return data.length === 1;
    },
    async getVisit(table, since) {
      const { data, error } = await visits()
        .select("first_visit_at")
        .eq("table_no", table)
        .gte("first_visit_at", iso(since))
        .maybeSingle();
      if (error) fail("접속 시각 조회", error);
      return data ? Date.parse(data.first_visit_at) : null;
    },
    async setVisit(table, at) {
      const { error } = await visits().upsert({ table_no: table, first_visit_at: iso(at) });
      if (error) fail("접속 시각 저장", error);
    },
    async clearVisit(table) {
      const { error } = await visits().delete().eq("table_no", table);
      if (error) fail("접속 시각 삭제", error);
    },
  };
}

let store: OrderStore | undefined;

/** 앱이 쓰는 주문 보관함. 설정이 없으면 조용히 메모리로 돌아가지 않고 오류를 낸다(주문이 사라지는 것을 막기 위해) */
export function getOrderStore(): OrderStore {
  if (store) return store;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SECRET_KEY를 .env(배포는 Vercel 환경변수)에 넣어 주세요.");
  }
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) }),
    },
  });
  store = createOrderStore(createSupabaseRepo(db));
  return store;
}
