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
