import "server-only";
import { timingSafeEqual } from "node:crypto";
import { LIMITS, limiter } from "./rate-limit";

// 직원 화면·직원 API는 .env의 STAFF_KEY와 주소의 비밀 값이 같을 때만 열린다.
// (PRD 7번: 로그인 대신 추측하기 어려운 주소 사용) STAFF_KEY가 비어 있거나 짧으면 항상 닫는다.
// 권장: 32자 이상 무작위 값.
export const MIN_STAFF_KEY_LENGTH = 16;

export function isStaffKey(key: string): boolean {
  const expected = process.env.STAFF_KEY ?? "";
  if (expected.length < MIN_STAFF_KEY_LENGTH) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * 직원 주소 확인 + 추측 막기.
 * 같은 IP에서 틀린 주소가 10분에 20번을 넘으면, 그 IP는 10분 동안 맞는 주소로도 열리지 않는다.
 * (맞혔는지 알려 주지 않아야 계속 바꿔 넣어 맞히는 공격이 통하지 않는다)
 */
export function checkStaffAccess(key: string, ip: string): "ok" | "wrong" | "blocked" {
  const bucket = `staff-fail:${ip}`;
  const l = limiter();
  if (l.blocked(bucket, LIMITS.staffFailPerIp)) return "blocked";
  if (isStaffKey(key)) return "ok";
  l.record(bucket, LIMITS.staffFailPerIp);
  return "wrong";
}

/** 직원 API 공통 응답: 틀리면 없는 주소처럼 404, 막혔으면 429 */
export function staffDenied(result: "wrong" | "blocked"): Response {
  return result === "blocked"
    ? Response.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 429 })
    : Response.json({ error: "Not found" }, { status: 404 });
}
