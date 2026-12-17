// 요청 횟수 제한 — 누구나 부를 수 있는 공개 API(채팅·주문)를 반복 호출해
// AI 사용량을 소모하거나 서버 메모리를 늘리는 것을 막는다. 서버 메모리에 최근 요청 시각만 둔다.
// 매장 와이파이는 손님들이 같은 IP를 쓰므로, IP별 한도는 넉넉히 잡고 전체 한도를 함께 둔다.

export type Limit = { limit: number; windowMs: number };

export const LIMITS = {
  /** 같은 IP에서 채팅: 1분 30회 */
  chatPerIp: { limit: 30, windowMs: 60_000 },
  /** 매장 전체 채팅: 1시간 600회 (AI 비용 상한) */
  chatTotal: { limit: 600, windowMs: 60 * 60_000 },
  /** 같은 IP에서 주문 보내기·접속 기록: 1분 30회 */
  orderPerIp: { limit: 30, windowMs: 60_000 },
} satisfies Record<string, Limit>;

export function createRateLimiter(now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return {
    /** 허용되면 true(그리고 이번 요청을 센다), 한도를 넘으면 false */
    hit(key: string, { limit, windowMs }: Limit): boolean {
      const from = now() - windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > from);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now());
      hits.set(key, recent);
      // 오래된 키 정리 (메모리 보호)
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (v.every((t) => t <= from)) hits.delete(k);
      }
      return true;
    },
  };
}

const g = globalThis as typeof globalThis & { __hanmadiRateLimiter?: ReturnType<typeof createRateLimiter> };
function limiter() {
  g.__hanmadiRateLimiter ??= createRateLimiter();
  return g.__hanmadiRateLimiter;
}

/** 요청한 쪽 IP (Vercel 등 프록시 뒤에서는 x-forwarded-for의 첫 값) */
export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

/** 한도를 모두 통과하면 true. 하나라도 넘으면 false */
export function allow(...checks: [key: string, limit: Limit][]): boolean {
  const l = limiter();
  return checks.every(([key, lim]) => l.hit(key, lim));
}

export const TOO_MANY = () =>
  Response.json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, { status: 429 });
