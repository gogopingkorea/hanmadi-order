import { describe, expect, it } from "vitest";
import { isValidTable, mentionsAllergy, validateItems } from "./order-rules";

describe("주문 규칙", () => {
  it("메뉴판에 있는 메뉴만, 수량 1~20만 담는다", () => {
    const { accepted, rejected } = validateItems([
      { menuId: "samgyeopsal", qty: 2 },
      { menuId: "pizza", qty: 1 },
      { menuId: "moksal", qty: 30 },
      { menuId: "moksal", qty: 0 },
    ]);
    expect(accepted).toEqual([{ menuId: "samgyeopsal", qty: 2 }]);
    expect(rejected.map((r) => r.reason)).toEqual(["unknown", "qty", "qty"]);
  });

  it("품절 메뉴는 담지 않는다", () => {
    const { accepted, rejected } = validateItems([{ menuId: "galbi", qty: 1 }]);
    expect(accepted).toEqual([]);
    expect(rejected[0].reason).toBe("soldOut");
  });

  it("같은 메뉴는 합치되 합계가 20을 넘으면 넘치는 부분은 거른다", () => {
    const { accepted, rejected } = validateItems([
      { menuId: "bulgogi", qty: 15 },
      { menuId: "bulgogi", qty: 5 },
      { menuId: "bulgogi", qty: 1 },
    ]);
    expect(accepted).toEqual([{ menuId: "bulgogi", qty: 20 }]);
    expect(rejected).toHaveLength(1);
  });

  it("테이블 번호와 알레르기 언급을 알아본다", () => {
    expect(isValidTable("3")).toBe(true);
    expect(isValidTable("0")).toBe(false);
    expect(isValidTable("3; drop")).toBe(false);
    expect(mentionsAllergy("I'm allergic to shrimp")).toBe(true);
    expect(mentionsAllergy("エビアレルギーがあります")).toBe(true);
    expect(mentionsAllergy("我对虾过敏")).toBe(true);
    expect(mentionsAllergy("less spicy please")).toBe(false);
  });
});
