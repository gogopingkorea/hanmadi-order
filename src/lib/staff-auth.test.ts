import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LIMITS, limiter } from "./rate-limit";
import { checkStaffAccess, isStaffKey } from "./staff-auth";

const KEY = "test-staff-key-0123456789abcdef";

beforeEach(() => {
  process.env.STAFF_KEY = KEY;
});
afterEach(() => {
  delete process.env.STAFF_KEY;
});

describe("직원 주소 확인", () => {
  it("STAFF_KEY가 16자보다 짧으면 맞는 값이어도 열리지 않는다", () => {
    process.env.STAFF_KEY = "short-key-123";
    expect(isStaffKey("short-key-123")).toBe(false);
  });

  it("같은 IP에서 틀린 주소를 계속 넣으면 막히고, 그 뒤에는 맞는 주소도 열리지 않는다", () => {
    const ip = `test-ip-${Math.random()}`;
    expect(checkStaffAccess(KEY, ip)).toBe("ok");
    for (let i = 0; i < LIMITS.staffFailPerIp.limit; i++) expect(checkStaffAccess(`guess-${i}`, ip)).toBe("wrong");
    expect(checkStaffAccess(KEY, ip)).toBe("blocked");
    // 다른 IP(직원 휴대폰 데이터 등)는 영향을 받지 않는다
    expect(checkStaffAccess(KEY, `${ip}-other`)).toBe("ok");
    expect(limiter().blocked(`staff-fail:${ip}`, LIMITS.staffFailPerIp)).toBe(true);
  });
});
