import { describe, expect, it } from "vitest";
import { LOCALES, MENU } from "./menu";

describe("메뉴 파일", () => {
  it("메뉴는 6개이고 그중 1개만 품절이다", () => {
    expect(MENU).toHaveLength(6);
    expect(MENU.filter((m) => m.soldOut)).toHaveLength(1);
  });

  it("메뉴 6개 모두 이름·설명·재료의 4개 언어가 빠짐없이 채워져 있다", () => {
    for (const m of MENU) {
      for (const lang of LOCALES) {
        expect(m.name[lang].trim(), `${m.id} 이름 ${lang}`).not.toBe("");
        expect(m.description[lang].trim(), `${m.id} 설명 ${lang}`).not.toBe("");
        for (const ing of m.ingredients) {
          expect(ing[lang].trim(), `${m.id} 재료 ${lang}`).not.toBe("");
        }
      }
    }
  });

  it("id가 겹치지 않고 가격은 양의 정수다", () => {
    expect(new Set(MENU.map((m) => m.id)).size).toBe(MENU.length);
    for (const m of MENU) expect(Number.isInteger(m.price) && m.price > 0).toBe(true);
  });
});
