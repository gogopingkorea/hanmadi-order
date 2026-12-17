"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatWon, GUEST_LANGS, MENU, type GuestLang, type MenuItem } from "@/data/menu";
import { UI, type UiText } from "@/lib/i18n";
import { MAX_QTY } from "@/lib/order-rules";
import type { ChatResult } from "@/lib/ai-order";
import type { GuestTicketView, RequestNote } from "@/lib/order-store";

const POLL_MS = 2000;
const LANG_KEY = "hanmadi-lang";
const CLIENT_KEY = "hanmadi-client";
const STORAGE_EVENT = "hanmadi-storage";

// ───────── 휴대폰에 저장하는 값(언어, 휴대폰 구분용 id) ─────────

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(STORAGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(STORAGE_EVENT, cb);
  };
}

/** 선택한 언어. 서버에서 그릴 때는 undefined(아직 모름) */
function useGuestLang(): [GuestLang | null | undefined, (l: GuestLang) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(LANG_KEY),
    () => undefined,
  );
  const lang = raw === undefined ? undefined : GUEST_LANGS.find((l) => l === raw) ?? null;
  const setLang = useCallback((l: GuestLang) => {
    localStorage.setItem(LANG_KEY, l);
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }, []);
  return [lang, setLang];
}

/** 같은 테이블의 휴대폰을 구분하는 무작위 id (개인정보 아님) */
function getClientId(): string {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

type Cart = Record<string, number>;

/** 채팅 한 줄. 대화는 이 휴대폰 화면에만 있고 서버에 저장하지 않는다. */
type ChatMessage = { role: "user" | "assistant"; content: string; added?: string; error?: boolean };

// ───────── 화면 ─────────

export default function GuestApp({ table }: { table: string }) {
  const [lang, setLang] = useGuestLang();

  // QR로 처음 들어온 시각을 서버에 알린다 (주문 완료까지 걸린 시간 측정용)
  useEffect(() => {
    fetch("/api/visits", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ table }),
    }).catch(() => {});
  }, [table]);

  useEffect(() => {
    if (lang) document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
  }, [lang]);

  if (lang === undefined) return <div className="min-h-dvh" />;
  if (lang === null) return <LanguageChooser table={table} onPick={setLang} />;
  return <OrderScreen table={table} lang={lang} onLang={setLang} />;
}

/** 첫 화면: 언어 선택 */
function LanguageChooser({ table, onPick }: { table: string; onPick: (l: GuestLang) => void }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-10 pb-8">
      <p className="text-sm text-coal/70">완산벌연탄집</p>
      <p className="sign text-2xl">{UI.en.table(table)}</p>

      <Briquette className="mx-auto my-10 w-56" />

      <div className="space-y-1 text-center">
        {GUEST_LANGS.map((l) => (
          <p key={l} lang={l} className={l === "en" ? "sign text-3xl" : "text-lg text-coal/80"}>
            {UI[l].chooseLanguage}
          </p>
        ))}
      </div>

      <div className="mt-auto grid gap-3 pt-10">
        {GUEST_LANGS.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => onPick(l)}
            className="h-16 rounded-md bg-coal text-2xl font-bold text-slip active:bg-ember"
          >
            {UI[l].langName}
          </button>
        ))}
      </div>
    </main>
  );
}

function OrderScreen({ table, lang, onLang }: { table: string; lang: GuestLang; onLang: (l: GuestLang) => void }) {
  const t = UI[lang];
  const [cart, setCart] = useState<Cart>({});
  const [note, setNote] = useState("");
  const [ticket, setTicket] = useState<GuestTicketView | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // AI 채팅에서 정리된 요청 사항·표시
  const [requests, setRequests] = useState<RequestNote[]>([]);
  const [allergy, setAllergy] = useState(false);
  const [staffCheck, setStaffCheck] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const prevStatus = useRef<string | null>(null);

  // 2초마다 내 테이블 주문 상태를 읽어 온다
  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/table/${table}?clientId=${encodeURIComponent(getClientId())}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data: { ticket: GuestTicketView | null } = await res.json();
      const next = data.ticket;
      // 직원이 되돌려 보냈으면, 내가 보낸 주문을 바구니에 다시 넣어 고칠 수 있게 한다
      const key = next ? `${next.id}:${next.status}` : null;
      if (next?.status === "returned" && next.mine && prevStatus.current !== key) {
        setCart(Object.fromEntries(next.mine.items.map((i) => [i.menuId, i.qty])));
        setRequests(next.mine.notes.filter((n) => n.original));
        setNote("");
        setAllergy(next.mine.allergy);
        setStaffCheck(next.mine.needsStaffCheck);
        setSlipOpen(true);
      }
      prevStatus.current = key;
      setTicket(next);
    } catch {
      // 연결이 잠깐 끊겨도 다음 차례에 다시 읽는다
    }
  }, [table]);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const timer = setInterval(poll, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [poll]);

  // 내가 보낸 주문서가 진행 중이면 그 상태를 보여 준다
  // 직원이 닫은 주문서는 끝난 것으로 보고 새 주문을 받는다
  const active = ticket && ticket.mine && ticket.status !== "closed" && ticket.id !== dismissedId ? ticket : null;
  const locked = active !== null && active.status !== "returned";

  const cartLines = MENU.filter((m) => (cart[m.id] ?? 0) > 0).map((m) => ({ menu: m, qty: cart[m.id] }));
  const count = cartLines.reduce((n, l) => n + l.qty, 0);
  const total = cartLines.reduce((n, l) => n + l.qty * l.menu.price, 0);

  function change(menu: MenuItem, delta: number) {
    if (menu.soldOut || locked) return;
    setCart((c) => {
      const qty = Math.min(MAX_QTY, Math.max(0, (c[menu.id] ?? 0) + delta));
      const next = { ...c, [menu.id]: qty };
      if (qty === 0) delete next[menu.id];
      return next;
    });
    setError(null);
  }

  async function send() {
    if (count === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          table,
          clientId: getClientId(),
          lang,
          items: cartLines.map((l) => ({ menuId: l.menu.id, qty: l.qty })),
          note,
          requests,
          allergy,
          needsStaffCheck: staffCheck,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: { ticket: GuestTicketView } = await res.json();
      prevStatus.current = `${data.ticket.id}:${data.ticket.status}`;
      setTicket(data.ticket);
      clearOrder();
    } catch {
      setError(t.sendError);
    } finally {
      setSending(false);
    }
  }

  function clearOrder() {
    setCart({});
    setNote("");
    setRequests([]);
    setAllergy(false);
    setStaffCheck(false);
  }

  // 채팅으로 질문하거나 주문을 말한다. AI가 정리한 메뉴는 바구니에 담기고, 요청 사항은 따로 모인다.
  async function ask(message: string) {
    const history = chat.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setChat((c) => [...c, { role: "user", content: message }]);
    setAsking(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lang,
          message,
          history,
          cart: cartLines.map((l) => ({ menuId: l.menu.id, qty: l.qty })),
          canOrder: !locked,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: ChatResult = await res.json();
      if (data.add.length > 0) {
        setCart((c) => {
          const next = { ...c };
          for (const a of data.add) next[a.menuId] = Math.min(MAX_QTY, (next[a.menuId] ?? 0) + a.qty);
          return next;
        });
      }
      if (data.requests.length > 0) {
        setRequests((r) => [...r, ...data.requests.filter((q) => !r.some((x) => x.original === q.original))]);
      }
      if (data.allergy) setAllergy(true);
      if (data.needsStaffCheck) setStaffCheck(true);
      const added = data.add
        .map((a) => `${MENU.find((m) => m.id === a.menuId)?.name[lang] ?? a.menuId} ×${a.qty}`)
        .join(", ");
      setChat((c) => [...c, { role: "assistant", content: data.reply, added: added ? t.added(added) : undefined }]);
    } catch {
      // AI가 응답하지 않으면 직원을 부르도록 안내하고, 메뉴와 버튼 주문은 그대로 쓸 수 있다 (PRD 4번)
      setChat((c) => [...c, { role: "assistant", content: t.callStaff, error: true }]);
    } finally {
      setAsking(false);
    }
  }

  function orderMore() {
    if (active) setDismissedId(active.id);
    clearOrder();
    setSlipOpen(false);
    // 추가 주문의 시작 시각을 새로 기록한다
    fetch("/api/visits", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ table, reset: true }),
    }).catch(() => {});
  }

  return (
    <div className="mx-auto w-full max-w-md pb-40">
      <header className="flex items-start justify-between gap-4 px-5 pt-6 pb-4">
        <div>
          <p className="text-sm text-coal/70">완산벌연탄집</p>
          <p className="sign text-2xl">{t.table(table)}</p>
        </div>
        <nav className="flex rounded-md border-2 border-coal" aria-label="Language">
          {GUEST_LANGS.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              aria-pressed={l === lang}
              onClick={() => onLang(l)}
              className={`px-2.5 py-1.5 text-sm font-semibold ${l === lang ? "bg-coal text-slip" : ""}`}
            >
              {l === "en" ? "EN" : UI[l].langName}
            </button>
          ))}
        </nav>
      </header>

      <main className="px-5">
        <ChatPanel t={t} messages={chat} asking={asking} locked={locked} onAsk={ask} />

        <h1 className="sign border-b-2 border-coal pb-2 text-4xl">{t.menuTitle}</h1>
        <ul className="divide-y divide-dashed divide-ash">
          {MENU.map((m) => (
            <MenuRow
              key={m.id}
              menu={m}
              lang={lang}
              t={t}
              qty={cart[m.id] ?? 0}
              locked={locked}
              onChange={(d) => change(m, d)}
            />
          ))}
        </ul>
      </main>

      <OrderSlip
        t={t}
        open={slipOpen || active !== null}
        onToggle={() => setSlipOpen((o) => !o)}
        active={active}
        lines={cartLines}
        count={count}
        total={total}
        note={note}
        onNote={setNote}
        requests={requests}
        onRemoveRequest={(i) => setRequests((r) => r.filter((_, j) => j !== i))}
        staffCheck={staffCheck}
        onChange={change}
        onSend={send}
        sending={sending}
        error={error}
        onOrderMore={orderMore}
        lang={lang}
      />
    </div>
  );
}

/** 채팅 창: 메뉴 질문과 말로 하는 주문 */
function ChatPanel({
  t,
  messages,
  asking,
  locked,
  onAsk,
}: {
  t: UiText;
  messages: ChatMessage[];
  asking: boolean;
  locked: boolean;
  onAsk: (message: string) => void;
}) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages.length, asking]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || asking) return;
    setText("");
    onAsk(message);
  }

  return (
    <section className="mb-8" aria-label={t.chatTitle}>
      <h2 className="mb-2 font-semibold">{t.chatTitle}</h2>
      {messages.length > 0 && (
        <ol className="mb-3 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <p className="max-w-[85%] rounded-md bg-coal px-3 py-2 text-slip">{m.content}</p>
              ) : (
                <div
                  className={`max-w-[92%] rounded-md px-3 py-2 ${m.error ? "border-2 border-ember bg-slip font-bold text-ember-dark" : "bg-slip"}`}
                  role={m.error ? "alert" : undefined}
                >
                  <p className="leading-relaxed">{m.content}</p>
                  {m.added && <p className="mt-1 text-sm font-semibold text-soju">{m.added}</p>}
                </div>
              )}
            </li>
          ))}
          {asking && <li className="text-sm text-coal/60">{t.chatThinking}</li>}
          <li ref={endRef} aria-hidden />
        </ol>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder={t.chatPlaceholder}
          aria-label={t.chatPlaceholder}
          className="h-12 min-w-0 flex-1 rounded-md border-2 border-coal/30 bg-white px-3 text-base focus:border-coal focus:outline-none"
        />
        <button
          type="submit"
          disabled={asking || !text.trim()}
          className="h-12 shrink-0 rounded-md bg-coal px-4 font-bold text-slip disabled:opacity-40"
        >
          {t.chatSend}
        </button>
      </form>
      {locked && <p className="mt-2 text-sm text-coal/70">{t.chatLocked}</p>}
    </section>
  );
}

/** 19공탄: 가운데 1개 + 안쪽 6개 + 바깥 12개 구멍. 안쪽 구멍에 불씨가 비친다. */
function Briquette({ className }: { className?: string }) {
  const holes: { x: number; y: number; lit: boolean }[] = [{ x: 50, y: 50, lit: true }];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    holes.push({ x: 50 + 17 * Math.cos(a), y: 50 + 17 * Math.sin(a), lit: true });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    holes.push({ x: 50 + 33 * Math.cos(a), y: 50 + 33 * Math.sin(a), lit: false });
  }
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="ember-glow">
          <stop offset="0%" stopColor="#ffb36b" />
          <stop offset="55%" stopColor="#e8451e" />
          <stop offset="100%" stopColor="#7a1d08" />
        </radialGradient>
        <radialGradient id="coal-face" cx="45%" cy="40%">
          <stop offset="0%" stopColor="#3a3633" />
          <stop offset="100%" stopColor="#1a1817" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#coal-face)" />
      <circle cx="50" cy="50" r="48" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="1.2" />
      {holes.map((h, i) => (
        <circle key={i} cx={h.x} cy={h.y} r="5.2" fill={h.lit ? "url(#ember-glow)" : "#0d0c0b"} />
      ))}
    </svg>
  );
}

/** 맵기: 연탄 구멍 3개 중 불붙은 개수 */
function SpiceHoles({ level, label }: { level: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-coal/80">
      <span className="inline-flex gap-1" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={`size-3 rounded-full ${i <= level ? "bg-ember shadow-[0_0_6px_var(--color-ember)]" : "bg-coal/15 shadow-[inset_0_1px_2px_rgb(0_0_0/0.35)]"}`}
          />
        ))}
      </span>
      {label}
    </span>
  );
}

function MenuRow({
  menu,
  lang,
  t,
  qty,
  locked,
  onChange,
}: {
  menu: MenuItem;
  lang: GuestLang;
  t: UiText;
  qty: number;
  locked: boolean;
  onChange: (delta: number) => void;
}) {
  const name = menu.name[lang];
  return (
    <li className={`py-5 ${menu.soldOut ? "text-coal/50" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={`sign text-[1.7rem] ${menu.soldOut ? "line-through decoration-2" : ""}`}>{name}</h2>
        <p className="shrink-0 text-lg font-semibold tabular-nums">{formatWon(menu.price)}</p>
      </div>
      <p className="text-sm text-coal/60" lang="ko">
        {menu.name.ko}
      </p>
      <p className="mt-2 max-w-prose text-[0.95rem] leading-relaxed">{menu.description[lang]}</p>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <SpiceHoles level={menu.spicy} label={t.spicy[menu.spicy]} />
        {menu.soldOut ? (
          <span className="rounded-md border-2 border-ash px-3 py-1 font-bold text-coal/60">{t.soldOut}</span>
        ) : locked ? null : (
          <Stepper name={name} qty={qty} t={t} onChange={onChange} />
        )}
      </div>
      {qty >= MAX_QTY && <p className="mt-1 text-right text-sm text-ember-dark">{t.maxQty}</p>}
    </li>
  );
}

function Stepper({
  name,
  qty,
  t,
  onChange,
}: {
  name: string;
  qty: number;
  t: UiText;
  onChange: (delta: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {qty > 0 && (
        <>
          <button
            type="button"
            aria-label={t.removeOne(name)}
            onClick={() => onChange(-1)}
            className="grid size-11 place-items-center rounded-md border-2 border-coal text-2xl font-bold"
          >
            −
          </button>
          <span className="sign w-9 text-center text-2xl tabular-nums" aria-live="polite">
            {qty}
          </span>
        </>
      )}
      <button
        type="button"
        aria-label={t.addOne(name)}
        disabled={qty >= MAX_QTY}
        onClick={() => onChange(1)}
        className="grid size-11 place-items-center rounded-md bg-ember text-2xl font-bold text-white active:bg-ember-dark disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

/** 아래쪽 주문 전표: 바구니 + 요청 사항 + 보내기, 보낸 뒤에는 진행 상태 */
function OrderSlip(props: {
  t: UiText;
  lang: GuestLang;
  open: boolean;
  onToggle: () => void;
  active: GuestTicketView | null;
  lines: { menu: MenuItem; qty: number }[];
  count: number;
  total: number;
  note: string;
  onNote: (v: string) => void;
  requests: RequestNote[];
  onRemoveRequest: (index: number) => void;
  staffCheck: boolean;
  onChange: (menu: MenuItem, delta: number) => void;
  onSend: () => void;
  sending: boolean;
  error: string | null;
  onOrderMore: () => void;
}) {
  const { t, lang, active, lines, count, total } = props;

  // 보낸 뒤: 직원 확인 중 / 주방 전달됨
  if (active && active.status !== "returned") {
    const confirmed = active.status === "confirmed";
    const mine = active.mine?.items ?? [];
    return (
      <section className="slip-edge fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md px-5 pt-5 pb-6 shadow-[0_-12px_30px_-18px_rgb(34_32_30/0.7)]">
        <div role="status" aria-live="polite">
          <p className={`sign text-3xl ${confirmed ? "text-soju" : ""}`}>
            {confirmed ? t.statusConfirmed : t.statusPending}
          </p>
          <p className="mt-1 text-coal/80">{confirmed ? t.statusConfirmedHint : t.statusPendingHint}</p>
        </div>
        <ul className="mt-3 border-t-2 border-coal pt-2">
          {mine.map((i) => {
            const menu = MENU.find((m) => m.id === i.menuId);
            return (
              <li key={i.menuId} className="flex justify-between py-1">
                <span>{menu?.name[lang] ?? i.menuId}</span>
                <span className="font-semibold tabular-nums">× {i.qty}</span>
              </li>
            );
          })}
        </ul>
        {confirmed && (
          <button
            type="button"
            onClick={props.onOrderMore}
            className="mt-4 h-14 w-full rounded-md bg-coal text-lg font-bold text-slip"
          >
            {t.orderMore}
          </button>
        )}
      </section>
    );
  }

  const returned = active?.status === "returned";

  return (
    <section className="slip-edge fixed inset-x-0 bottom-0 z-10 mx-auto max-h-[85dvh] max-w-md overflow-y-auto px-5 pt-4 pb-6 shadow-[0_-12px_30px_-18px_rgb(34_32_30/0.7)]">
      {returned && (
        <div role="alert" className="mb-3 rounded-md border-l-4 border-ember bg-steel/70 px-3 py-2">
          <p className="font-bold">{t.statusReturned}</p>
          <p className="text-sm">{t.statusReturnedHint}</p>
        </div>
      )}

      <button
        type="button"
        onClick={props.onToggle}
        aria-expanded={props.open}
        className="flex w-full items-baseline justify-between gap-3 text-left"
      >
        <span className="sign text-2xl">{t.slipTitle}</span>
        <span className="text-coal/80">
          {count > 0 ? (
            <>
              {t.itemCount(count)} <span className="ml-2 text-lg font-bold text-coal tabular-nums">{formatWon(total)}</span>
            </>
          ) : null}
        </span>
      </button>

      {!props.open ? (
        count === 0 ? (
          <p className="mt-1 text-sm text-coal/70">{t.slipEmpty}</p>
        ) : (
          <button
            type="button"
            onClick={props.onToggle}
            className="mt-3 h-13 w-full rounded-md bg-coal py-3 text-lg font-bold text-slip"
          >
            {t.reviewOrder}
          </button>
        )
      ) : (
        <div className="mt-3">
          {count === 0 ? (
            <p className="py-2 text-coal/70">{t.slipEmpty}</p>
          ) : (
            <ul className="divide-y divide-dashed divide-ash border-y-2 border-coal">
              {lines.map(({ menu, qty }) => (
                <li key={menu.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block font-semibold">{menu.name[lang]}</span>
                    <span className="text-sm text-coal/70 tabular-nums">{formatWon(menu.price * qty)}</span>
                  </span>
                  <Stepper name={menu.name[lang]} qty={qty} t={t} onChange={(d) => props.onChange(menu, d)} />
                </li>
              ))}
            </ul>
          )}

          {props.staffCheck && (
            <p className="mt-3 rounded-md bg-steel/70 px-3 py-2 text-sm">{t.staffCheck}</p>
          )}

          <label className="mt-4 block">
            <span className="font-semibold">{t.requestLabel}</span>
            {props.requests.length > 0 && (
              <ul className="mt-1 space-y-1">
                {props.requests.map((q, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 rounded-md bg-steel/60 px-3 py-1.5">
                    <span>{q.original}</span>
                    <button
                      type="button"
                      aria-label={t.removeRequest(q.original)}
                      onClick={() => props.onRemoveRequest(i)}
                      className="shrink-0 px-1 text-lg leading-none text-coal/60"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <textarea
              value={props.note}
              onChange={(e) => props.onNote(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={t.requestPlaceholder}
              className="mt-1 block w-full rounded-md border-2 border-coal/30 bg-white px-3 py-2 text-base focus:border-coal focus:outline-none"
            />
          </label>

          {props.error && (
            <p role="alert" className="mt-3 font-semibold text-ember-dark">
              {props.error}
            </p>
          )}

          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={props.onToggle}
              className="h-14 rounded-md border-2 border-coal px-4 font-semibold"
            >
              {t.closeSlip}
            </button>
            <button
              type="button"
              onClick={props.onSend}
              disabled={count === 0 || props.sending}
              className="h-14 rounded-md bg-ember text-lg font-bold text-white active:bg-ember-dark disabled:opacity-40"
            >
              {props.sending ? t.sending : t.send}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
