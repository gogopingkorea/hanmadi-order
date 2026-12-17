"use client";

import { useCallback, useEffect, useState } from "react";
import { formatWon } from "@/data/menu";
import type { StaffTicketView } from "@/lib/order-store";

const POLL_MS = 2000;

/** 4분 12초 형식 */
function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

/** 오후 7:42 형식 */
function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
}

export default function StaffBoard({ staffKey }: { staffKey: string }) {
  const [tickets, setTickets] = useState<StaffTicketView[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  /** 주문서별 안내(확정 실패 등) */
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(staffKey)}/orders`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data: { tickets: StaffTicketView[] } = await res.json();
      setTickets(data.tickets);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [staffKey]);

  // 2초마다 서버에서 주문서 목록을 새로 읽어 온다 (PRD 6번)
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  async function act(id: string, action: "confirm" | "return" | "close", version?: number) {
    // 닫으면 주방에 가지 않으므로 한 번 더 묻는다
    if (action === "close" && !window.confirm("이 주문서를 확정하지 않고 닫을까요? 주방에 전달되지 않습니다.")) return;
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(staffKey)}/orders/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // 확정할 때는 직원이 보고 있는 주문서 버전을 함께 보낸다
        body: JSON.stringify({ action, version }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setNotice({ id, text: data?.error ?? "처리하지 못했습니다. 다시 시도하세요." });
      }
      await load();
    } catch {
      setNotice({ id, text: "서버와 연결이 끊겨 처리하지 못했습니다. 인터넷을 확인하세요." });
    } finally {
      setBusyId(null);
    }
  }

  const waiting = tickets?.filter((t) => t.status === "pending") ?? [];
  const returned = tickets?.filter((t) => t.status === "returned") ?? [];
  const sent = tickets?.filter((t) => t.status === "confirmed") ?? [];
  const closed = tickets?.filter((t) => t.status === "closed") ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-coal pb-4">
        <div>
          <h1 className="sign text-4xl sm:text-5xl">주문서</h1>
          <p className="mt-1 text-base text-coal/70">외국인 손님 주문. 손님과 한 번 더 확인한 뒤 확정하세요.</p>
        </div>
        <p className={`text-sm ${offline ? "font-semibold text-ember-dark" : "text-coal/60"}`} aria-live="polite">
          {offline ? "서버와 연결이 끊겼습니다. 인터넷을 확인하세요." : "2초마다 자동으로 새로 고칩니다"}
        </p>
      </header>

      {tickets === null ? (
        <p className="py-16 text-lg">주문서를 불러오는 중…</p>
      ) : tickets.length === 0 ? (
        <div className="py-20 text-center">
          <p className="sign text-3xl">아직 들어온 주문이 없습니다</p>
          <p className="mt-2 text-coal/70">손님이 휴대폰에서 주문을 보내면 여기에 바로 뜹니다.</p>
        </div>
      ) : (
        <>
          <Section title="확인 대기" count={waiting.length}>
            {waiting.map((t) => (
              <TicketSlip key={t.id} t={t}>
                {t.awaitingFixCount > 0 && (
                  <p className="mt-4 rounded-md border-2 border-ember px-3 py-2 text-sm font-semibold">
                    휴대폰 {t.awaitingFixCount}대가 아직 고쳐 보내지 않았습니다. 그 몫은 되돌리기 전 주문 그대로입니다.
                  </p>
                )}
                {notice?.id === t.id && (
                  <p role="alert" className="mt-4 rounded-md bg-ember px-3 py-2 text-sm font-semibold text-white">
                    {notice.text}
                  </p>
                )}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => act(t.id, "confirm", t.version)}
                    className="h-14 rounded-md bg-soju text-lg font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    확정
                  </button>
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => act(t.id, "return")}
                    className="h-14 rounded-md border-2 border-coal px-4 font-semibold hover:bg-coal hover:text-slip disabled:opacity-50"
                  >
                    되돌려 보내기
                  </button>
                </div>
                <CloseButton disabled={busyId === t.id} onClick={() => act(t.id, "close")} />
              </TicketSlip>
            ))}
          </Section>

          {returned.length > 0 && (
            <Section title="손님이 고치는 중" count={returned.length}>
              {returned.map((t) => (
                <TicketSlip key={t.id} t={t} muted>
                  <p className="mt-4 rounded-md bg-steel px-3 py-2 text-sm">
                    되돌려 보냈습니다. 손님이 고쳐서 다시 보내면 확인 대기로 올라옵니다.
                  </p>
                  <CloseButton disabled={busyId === t.id} onClick={() => act(t.id, "close")} />
                </TicketSlip>
              ))}
            </Section>
          )}

          {sent.length > 0 && (
            <Section title="주방 전달됨" count={sent.length}>
              {sent.map((t) => (
                <TicketSlip key={t.id} t={t} muted>
                  <p className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-dashed border-ash pt-3">
                    <span className="sign text-2xl text-soju">주방 전달됨</span>
                    {t.elapsedMs !== null && (
                      <span className="text-sm text-coal/70">QR 접속부터 확정까지 {formatDuration(t.elapsedMs)}</span>
                    )}
                  </p>
                </TicketSlip>
              ))}
            </Section>
          )}

          {closed.length > 0 && (
            <Section title="닫은 주문서" count={closed.length}>
              {closed.map((t) => (
                <TicketSlip key={t.id} t={t} muted>
                  <p className="mt-4 border-t border-dashed border-ash pt-3 font-semibold text-coal/70">
                    확정하지 않고 닫음. 주방에 전달되지 않았습니다.
                  </p>
                </TicketSlip>
              ))}
            </Section>
          )}
        </>
      )}
    </div>
  );
}

/** 손님이 떠났거나 고치지 않을 때 확정하지 않고 끝내는 버튼 */
function CloseButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="mt-3 w-full py-2 text-sm font-semibold text-coal/70 underline underline-offset-4 hover:text-coal disabled:opacity-50"
    >
      주문서 닫기 (확정하지 않음)
    </button>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-bold">
        {title} <span className="font-normal text-coal/60">{count}건</span>
      </h2>
      {count === 0 ? (
        <p className="text-coal/60">없음</p>
      ) : (
        <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
      )}
    </section>
  );
}

/** 주문 전표 한 장 */
function TicketSlip({ t, muted, children }: { t: StaffTicketView; muted?: boolean; children: React.ReactNode }) {
  return (
    <article
      className={`slip-edge rounded-b-md px-5 pt-5 pb-5 shadow-[0_10px_24px_-16px_rgb(34_32_30/0.7)] ${muted ? "opacity-80" : ""}`}
    >
      {/* 맨 위 표시: 알레르기 → 직원 확인 필요 → 추가 주문 (PRD 5번) */}
      {(t.allergy || t.needsStaffCheck || t.isAddition) && (
        <div className="mb-3 flex flex-wrap gap-2">
          {t.allergy && <span className="rounded bg-ember px-2.5 py-1 text-base font-bold text-white">[알레르기]</span>}
          {t.needsStaffCheck && (
            <span className="rounded border-2 border-ember px-2 py-0.5 font-bold text-ember-dark">[직원 확인 필요]</span>
          )}
          {t.isAddition && <span className="rounded bg-coal px-2.5 py-1 font-bold text-slip">[추가 주문]</span>}
        </div>
      )}

      <div className="flex items-baseline justify-between gap-3">
        <p className="sign text-5xl">{t.table}번</p>
        <p className="text-right text-sm text-coal/70">
          {formatClock(t.createdAt)} 접수
          {t.phoneCount > 1 && <span className="block">휴대폰 {t.phoneCount}대 주문 합침</span>}
        </p>
      </div>

      <ul className="mt-4 divide-y divide-dashed divide-ash border-y-2 border-coal">
        {t.items.map((it) => (
          <li key={it.menuId} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-xl font-semibold">{it.nameKo}</span>
            <span className="sign text-3xl tabular-nums">{it.qty}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between text-sm text-coal/70">
        <span>합계</span>
        <span className="tabular-nums">{formatWon(t.total)}</span>
      </p>

      {t.notes.length > 0 && (
        <div className="mt-4 rounded-md border-l-4 border-ember bg-steel/60 px-3 py-2">
          <p className="text-sm font-bold">요청 사항</p>
          <ul className="mt-1 space-y-2">
            {t.notes.map((n, i) => (
              <li key={i}>
                {n.ko && <p className="text-lg font-semibold">{n.ko}</p>}
                {n.original && (
                  <p className={n.ko ? "text-sm text-coal/70" : "text-lg"}>
                    {n.ko ? "원문: " : ""}
                    {n.original}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {children}
    </article>
  );
}
