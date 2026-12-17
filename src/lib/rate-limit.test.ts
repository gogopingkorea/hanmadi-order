import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

describe("요청 횟수 제한", () => {
  it("한도까지는 통과하고, 넘으면 막고, 시간이 지나면 다시 통과한다", () => {
    let clock = 0;
    const rl = createRateLimiter(() => clock);
    const lim = { limit: 3, windowMs: 1000 };
    expect([1, 2, 3].map(() => rl.hit("ip-a", lim))).toEqual([true, true, true]);
    expect(rl.hit("ip-a", lim)).toBe(false);
    expect(rl.hit("ip-b", lim)).toBe(true); // 다른 IP는 따로 센다
    clock += 1001;
    expect(rl.hit("ip-a", lim)).toBe(true);
  });
});

describe("실패만 세는 차단 (직원 주소 추측 막기용)", () => {
  it("record로 센 횟수가 한도에 닿으면 blocked, 시간이 지나면 풀린다", () => {
    let clock = 0;
    const rl = createRateLimiter(() => clock);
    const lim = { limit: 2, windowMs: 1000 };
    expect(rl.blocked("x", lim)).toBe(false);
    rl.record("x", lim);
    rl.record("x", lim);
    expect(rl.blocked("x", lim)).toBe(true);
    clock += 1001;
    expect(rl.blocked("x", lim)).toBe(false);
  });
});
