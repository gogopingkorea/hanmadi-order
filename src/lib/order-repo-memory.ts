// 시험(vitest)용 저장소 — 서버 메모리에 보관한다. 실제 앱은 order-db.ts(Supabase)를 쓴다.
// Supabase와 똑같이 움직이도록: 복사본을 주고받고, 버전이 다르면 저장하지 않고,
// 한 테이블에 확정 전 주문서는 한 장만 받는다.
import type { OrderRepo, Ticket } from "./order-store";

export function createMemoryRepo(): OrderRepo {
  const tickets = new Map<string, Ticket>();
  const visits = new Map<string, number>();
  const isOpen = (t: Ticket) => t.status === "pending" || t.status === "returned";

  return {
    async listTickets({ since, table, limit }) {
      return [...tickets.values()]
        .filter((t) => t.createdAt >= since && (table === undefined || t.table === table))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit)
        .map((t) => structuredClone(t));
    },
    async getTicket(id, since) {
      const t = tickets.get(id);
      return t && t.createdAt >= since ? structuredClone(t) : null;
    },
    async countTickets(since) {
      return [...tickets.values()].filter((t) => t.createdAt >= since).length;
    },
    async insertTicket(ticket) {
      if ([...tickets.values()].some((t) => t.table === ticket.table && isOpen(t))) return false;
      tickets.set(ticket.id, structuredClone(ticket));
      return true;
    },
    async updateTicket(ticket, readVersion) {
      if (tickets.get(ticket.id)?.version !== readVersion) return false;
      tickets.set(ticket.id, structuredClone(ticket));
      return true;
    },
    async getVisit(table, since) {
      const at = visits.get(table);
      return at !== undefined && at >= since ? at : null;
    },
    async setVisit(table, at) {
      visits.set(table, at);
    },
    async clearVisit(table) {
      visits.delete(table);
    },
  };
}
