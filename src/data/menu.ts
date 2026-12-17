// 완산벌연탄집 메뉴 파일 (샘플)
// 관리자는 이 파일을 직접 고쳐서 메뉴를 관리한다. (PRD 6번: 관리자 화면 없음)
// - 이름·설명·재료는 4개 언어(ko, en, zh, ja)를 모두 채운다. AI는 이 번역을 그대로 쓰고 새로 번역하지 않는다.
// - 가격은 원(₩) 단위 정수. 환율 계산은 하지 않는다.
// - 맵기는 0(안 매움) ~ 3(아주 매움).
// - 품절이면 soldOut을 true로 바꾼다.

export const LOCALES = ["ko", "en", "zh", "ja"] as const;
export type Locale = (typeof LOCALES)[number];

/** 손님 화면에서 고를 수 있는 언어 (한국어는 직원 화면용) */
export const GUEST_LANGS = ["en", "zh", "ja"] as const;
export type GuestLang = (typeof GUEST_LANGS)[number];

export type LocalizedText = Record<Locale, string>;

export type MenuItem = {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  /** 1인분(1개) 가격, 원 */
  price: number;
  ingredients: LocalizedText[];
  /** 0~3 */
  spicy: 0 | 1 | 2 | 3;
  soldOut: boolean;
};

export const MENU: MenuItem[] = [
  {
    id: "samgyeopsal",
    name: { ko: "삼겹살", en: "Pork belly", zh: "五花肉", ja: "サムギョプサル（豚バラ）" },
    description: {
      ko: "1인분 180g. 연탄불에 직접 구워 먹는 두툼한 생삼겹살. 쌈채소와 쌈장이 함께 나옵니다.",
      en: "180g per serving. Thick fresh pork belly you grill over the coal briquette fire. Comes with lettuce wraps and ssamjang dip.",
      zh: "每份180克。在蜂窝煤炉上自己烤的厚切鲜五花肉，配生菜和包饭酱。",
      ja: "1人前180g。練炭の火で焼く厚切りの生豚バラ肉。サンチュとサムジャン付き。",
    },
    price: 15000,
    ingredients: [
      { ko: "돼지고기(삼겹살)", en: "Pork (belly)", zh: "猪肉（五花）", ja: "豚肉（バラ）" },
      { ko: "소금", en: "Salt", zh: "盐", ja: "塩" },
      { ko: "쌈채소", en: "Lettuce and leafy greens", zh: "生菜等包饭蔬菜", ja: "サンチュなどの葉野菜" },
      { ko: "마늘", en: "Garlic", zh: "大蒜", ja: "にんにく" },
      { ko: "쌈장(대두)", en: "Ssamjang dip (soybean)", zh: "包饭酱（大豆）", ja: "サムジャン（大豆）" },
    ],
    spicy: 0,
    soldOut: false,
  },
  {
    id: "moksal",
    name: { ko: "목살", en: "Pork neck", zh: "猪颈肉", ja: "モクサル（豚肩ロース）" },
    description: {
      ko: "1인분 180g. 삼겹살보다 기름이 적고 씹는 맛이 좋은 생목살. 쌈채소와 쌈장이 함께 나옵니다.",
      en: "180g per serving. Fresh pork neck, leaner and chewier than pork belly. Comes with lettuce wraps and ssamjang dip.",
      zh: "每份180克。新鲜猪颈肉，比五花肉油脂少、更有嚼劲，配生菜和包饭酱。",
      ja: "1人前180g。豚バラより脂が少なく歯ごたえのある生の肩ロース。サンチュとサムジャン付き。",
    },
    price: 15000,
    ingredients: [
      { ko: "돼지고기(목살)", en: "Pork (neck)", zh: "猪肉（颈肉）", ja: "豚肉（肩ロース）" },
      { ko: "소금", en: "Salt", zh: "盐", ja: "塩" },
      { ko: "쌈채소", en: "Lettuce and leafy greens", zh: "生菜等包饭蔬菜", ja: "サンチュなどの葉野菜" },
      { ko: "마늘", en: "Garlic", zh: "大蒜", ja: "にんにく" },
      { ko: "쌈장(대두)", en: "Ssamjang dip (soybean)", zh: "包饭酱（大豆）", ja: "サムジャン（大豆）" },
    ],
    spicy: 0,
    soldOut: false,
  },
  {
    id: "galbi",
    name: { ko: "양념돼지갈비", en: "Marinated pork ribs", zh: "调味猪排骨", ja: "味付け豚カルビ" },
    description: {
      ko: "1인분 250g. 간장 양념에 하루 재운 돼지갈비. 달콤하고 짭짤합니다.",
      en: "250g per serving. Pork ribs marinated for a day in soy sauce. Sweet and savory.",
      zh: "每份250克。用酱油腌制一天的猪排骨，咸甜口味。",
      ja: "1人前250g。醤油ダレに一日漬け込んだ豚カルビ。甘じょっぱい味。",
    },
    price: 16000,
    ingredients: [
      { ko: "돼지고기(갈비)", en: "Pork (ribs)", zh: "猪肉（排骨）", ja: "豚肉（カルビ）" },
      { ko: "간장(대두, 밀)", en: "Soy sauce (soybean, wheat)", zh: "酱油（大豆、小麦）", ja: "醤油（大豆、小麦）" },
      { ko: "설탕", en: "Sugar", zh: "糖", ja: "砂糖" },
      { ko: "배", en: "Korean pear", zh: "梨", ja: "梨" },
      { ko: "마늘", en: "Garlic", zh: "大蒜", ja: "にんにく" },
      { ko: "참기름", en: "Sesame oil", zh: "香油", ja: "ごま油" },
    ],
    spicy: 0,
    soldOut: true,
  },
  {
    id: "bulgogi",
    name: { ko: "연탄 고추장불고기", en: "Spicy gochujang pork bulgogi", zh: "辣酱烤猪肉", ja: "コチュジャン豚プルコギ" },
    description: {
      ko: "1인분 200g. 고추장 양념 돼지고기를 연탄불에 구워 나옵니다. 불향이 진합니다.",
      en: "200g per serving. Pork in gochujang (red chili paste) sauce, grilled over the briquette fire before serving. Strong smoky flavor.",
      zh: "每份200克。用韩式辣椒酱腌制的猪肉，在蜂窝煤火上烤好后上桌，烟熏味浓。",
      ja: "1人前200g。コチュジャンダレの豚肉を練炭の火で焼いてお出しします。香ばしい炭火の香り。",
    },
    price: 14000,
    ingredients: [
      { ko: "돼지고기(앞다리)", en: "Pork (shoulder)", zh: "猪肉（前腿）", ja: "豚肉（ウデ）" },
      { ko: "고추장(밀, 대두)", en: "Gochujang chili paste (wheat, soybean)", zh: "韩式辣椒酱（小麦、大豆）", ja: "コチュジャン（小麦、大豆）" },
      { ko: "고춧가루", en: "Chili powder", zh: "辣椒粉", ja: "唐辛子粉" },
      { ko: "양파", en: "Onion", zh: "洋葱", ja: "玉ねぎ" },
      { ko: "마늘", en: "Garlic", zh: "大蒜", ja: "にんにく" },
      { ko: "설탕", en: "Sugar", zh: "糖", ja: "砂糖" },
    ],
    spicy: 2,
    soldOut: false,
  },
  {
    id: "doenjang",
    name: { ko: "된장찌개", en: "Soybean paste stew", zh: "大酱汤", ja: "テンジャンチゲ（味噌チゲ）" },
    description: {
      ko: "1인분. 두부와 애호박, 새우를 넣고 끓인 구수한 된장찌개. 고기와 함께 먹기 좋습니다.",
      en: "One serving. Hearty soybean paste stew with tofu, zucchini and shrimp. Goes well with grilled meat.",
      zh: "一人份。加入豆腐、西葫芦和虾熬煮的浓郁大酱汤，适合配烤肉。",
      ja: "1人前。豆腐、ズッキーニ、エビを入れて煮込んだ香ばしい味噌チゲ。焼肉と相性抜群。",
    },
    price: 7000,
    ingredients: [
      { ko: "된장(대두)", en: "Soybean paste (soybean)", zh: "大酱（大豆）", ja: "テンジャン味噌（大豆）" },
      { ko: "두부(대두)", en: "Tofu (soybean)", zh: "豆腐（大豆）", ja: "豆腐（大豆）" },
      { ko: "애호박", en: "Zucchini", zh: "西葫芦", ja: "ズッキーニ" },
      { ko: "새우", en: "Shrimp", zh: "虾", ja: "エビ" },
      { ko: "양파", en: "Onion", zh: "洋葱", ja: "玉ねぎ" },
      { ko: "청양고추", en: "Green chili pepper", zh: "青阳辣椒", ja: "青唐辛子" },
    ],
    spicy: 1,
    soldOut: false,
  },
  {
    id: "naengmyeon",
    name: { ko: "비빔냉면", en: "Spicy cold noodles", zh: "拌冷面", ja: "ビビン冷麺" },
    description: {
      ko: "1인분. 매콤한 양념에 비벼 먹는 차가운 메밀면. 삶은 달걀 반 개가 올라갑니다.",
      en: "One serving. Cold buckwheat noodles mixed with a spicy sauce, topped with half a boiled egg.",
      zh: "一人份。拌入香辣酱汁的冰凉荞麦面，配半个水煮蛋。",
      ja: "1人前。辛いタレで混ぜて食べる冷たいそば粉の麺。ゆで卵半分のせ。",
    },
    price: 8000,
    ingredients: [
      { ko: "메밀면(메밀, 밀)", en: "Buckwheat noodles (buckwheat, wheat)", zh: "荞麦面（荞麦、小麦）", ja: "そば粉の麺（そば、小麦）" },
      { ko: "고추장(밀, 대두)", en: "Gochujang chili paste (wheat, soybean)", zh: "韩式辣椒酱（小麦、大豆）", ja: "コチュジャン（小麦、大豆）" },
      { ko: "달걀", en: "Egg", zh: "鸡蛋", ja: "卵" },
      { ko: "오이", en: "Cucumber", zh: "黄瓜", ja: "きゅうり" },
      { ko: "배", en: "Korean pear", zh: "梨", ja: "梨" },
      { ko: "참깨", en: "Sesame seeds", zh: "芝麻", ja: "ごま" },
    ],
    spicy: 3,
    soldOut: false,
  },
];

export function findMenu(id: string): MenuItem | undefined {
  return MENU.find((m) => m.id === id);
}

/** ₩15,000 형식. 환율 계산 없이 원화 그대로 보여 준다. */
export function formatWon(price: number): string {
  return `₩${price.toLocaleString("en-US")}`;
}
