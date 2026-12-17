import { describe, expect, it } from "vitest";
import { UI } from "./i18n";
import { buildInstructions, sanitizeAiResult } from "./ai-order";

const ctx = { screenLang: "en" as const, userMessage: "", cart: [], canOrder: true };
const base = { reply: "OK.", replyLanguage: "en", unsupportedLanguage: false, add: [], requests: [], allergy: false, needsStaffCheck: false };

describe("AI 결과 다시 거르기", () => {
  it("AI가 담으려는 품절·없는 메뉴·범위 밖 수량은 빼고, 품절은 안내를 붙인다", () => {
    const r = sanitizeAiResult(
      {
        ...base,
        add: [
          { menuId: "samgyeopsal", qty: 2 },
          { menuId: "galbi", qty: 1 },
          { menuId: "pizza", qty: 1 },
          { menuId: "moksal", qty: 30 },
        ],
      },
      ctx,
    );
    expect(r.add).toEqual([{ menuId: "samgyeopsal", qty: 2 }]);
    expect(r.reply).toContain(UI.en.soldOutNotice("Marinated pork ribs"));
    expect(r.reply).toContain(UI.en.maxQty);
  });

  it("바구니에 있는 수량과 합쳐 20을 넘으면 담지 않는다", () => {
    const r = sanitizeAiResult({ ...base, add: [{ menuId: "moksal", qty: 5 }] }, { ...ctx, cart: [{ menuId: "moksal", qty: 18 }] });
    expect(r.add).toEqual([]);
  });

  it("알레르기 언급이 있으면 AI가 빠뜨려도 직원 확인 문구와 표시를 붙인다", () => {
    const r = sanitizeAiResult(
      { ...base, reply: "エビが入っています。", replyLanguage: "ja" },
      { ...ctx, screenLang: "ja", userMessage: "エビアレルギーがあります。チゲの材料は？" },
    );
    expect(r.allergy).toBe(true);
    expect(r.reply).toContain(UI.ja.allergyNotice);
  });

  it("주문을 못 받는 상태(직원 확인 중)에서는 AI가 담으려 해도 담지 않는다", () => {
    const r = sanitizeAiResult({ ...base, add: [{ menuId: "samgyeopsal", qty: 1 }] }, { ...ctx, canOrder: false });
    expect(r.add).toEqual([]);
  });

  it("지시문에 메뉴 파일과 정해진 문구가 들어간다", () => {
    const text = buildInstructions("zh", true);
    expect(text).toContain("samgyeopsal");
    expect(text).toContain(UI.zh.allergyNotice);
    expect(text).toContain(UI.en.askStaff);
  });
});

describe("알레르기 내용 누락 막기", () => {
  it("AI가 알레르기를 requests에 빠뜨리면 손님 원문을 요청 사항으로 넣는다", () => {
    const message = "エビアレルギーがあります。チゲの材料は？";
    const r = sanitizeAiResult(
      { ...base, reply: "エビが入っています。", replyLanguage: "ja", allergy: true, requests: [] },
      { ...ctx, screenLang: "ja", userMessage: message },
    );
    expect(r.requests).toEqual([{ original: message, ko: "" }]);
  });

  it("AI가 알레르기 내용을 이미 넣었으면 중복해서 넣지 않는다", () => {
    const r = sanitizeAiResult(
      { ...base, allergy: true, requests: [{ original: "shrimp allergy", ko: "새우 알레르기" }] },
      { ...ctx, userMessage: "I have a shrimp allergy" },
    );
    expect(r.requests).toHaveLength(1);
  });
});
