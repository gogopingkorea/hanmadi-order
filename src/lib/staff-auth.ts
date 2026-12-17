import "server-only";
import { timingSafeEqual } from "node:crypto";

// 직원 화면·직원 API는 .env의 STAFF_KEY와 주소의 비밀 값이 같을 때만 열린다.
// (PRD 7번: 로그인 대신 추측하기 어려운 주소 사용) STAFF_KEY가 비어 있으면 항상 닫는다.
export function isStaffKey(key: string): boolean {
  const expected = process.env.STAFF_KEY ?? "";
  if (expected.length < 8) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
