// 주문 규칙 (PRD 5번 Must 2) — 화면·AI·서버 어디서 들어온 주문이든 이 함수로 한 번 더 거른다.
import { findMenu, type MenuItem } from "@/data/menu";

export const MIN_QTY = 1;
export const MAX_QTY = 20;
export const MAX_NOTE_LENGTH = 300;

export type CartItem = { menuId: string; qty: number };

export type RejectReason = "unknown" | "soldOut" | "qty";
export type RejectedItem = { menuId: string; qty: number; reason: RejectReason };

/**
 * 주문 항목을 규칙으로 거른다.
 * - 메뉴판에 없는 메뉴, 품절 메뉴, 수량 1~20 밖은 담지 않고 rejected로 돌려준다.
 * - 같은 메뉴가 여러 번 오면 하나로 합친다(합친 수량도 20 이하여야 한다).
 */
export function validateItems(items: unknown): { accepted: CartItem[]; rejected: RejectedItem[] } {
  const accepted = new Map<string, number>();
  const rejected: RejectedItem[] = [];
  if (!Array.isArray(items)) return { accepted: [], rejected };

  for (const raw of items) {
    const menuId = typeof raw?.menuId === "string" ? raw.menuId : "";
    const qty = typeof raw?.qty === "number" ? raw.qty : NaN;
    const menu: MenuItem | undefined = findMenu(menuId);
    if (!menu) {
      rejected.push({ menuId, qty, reason: "unknown" });
    } else if (menu.soldOut) {
      rejected.push({ menuId, qty, reason: "soldOut" });
    } else if (!isValidQty(qty) || !isValidQty((accepted.get(menuId) ?? 0) + qty)) {
      rejected.push({ menuId, qty, reason: "qty" });
    } else {
      accepted.set(menuId, (accepted.get(menuId) ?? 0) + qty);
    }
  }
  return {
    accepted: [...accepted].map(([menuId, qty]) => ({ menuId, qty })),
    rejected,
  };
}

export function isValidQty(qty: number): boolean {
  return Number.isInteger(qty) && qty >= MIN_QTY && qty <= MAX_QTY;
}

/** QR 주소의 테이블 번호: 1~999 숫자만 */
export function isValidTable(table: unknown): table is string {
  return typeof table === "string" && /^[1-9][0-9]{0,2}$/.test(table);
}

/** 요청 사항 글자 정리: 앞뒤 공백 제거, 길이 제한 */
export function cleanNote(note: unknown): string {
  return typeof note === "string" ? note.trim().slice(0, MAX_NOTE_LENGTH) : "";
}

// 알레르기 언급을 찾는 안전장치. AI가 놓쳐도 [알레르기] 표시가 빠지지 않게 한다.
const ALLERGY_WORDS = ["allerg", "알레르기", "알러지", "过敏", "過敏", "アレルギー", "アレルゲン"];

export function mentionsAllergy(text: string): boolean {
  const lower = text.toLowerCase();
  return ALLERGY_WORDS.some((w) => lower.includes(w));
}
