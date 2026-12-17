// 손님 화면 문구 (영어·중국어 간체·일본어)
// 메뉴 이름·설명은 src/data/menu.ts의 번역을 쓰고, 여기에는 버튼·안내 문구만 둔다.
import type { GuestLang } from "@/data/menu";

export type UiText = {
  langName: string;
  chooseLanguage: string;
  table: (n: string) => string;
  menuTitle: string;
  soldOut: string;
  spicy: [string, string, string, string];
  addOne: (name: string) => string;
  removeOne: (name: string) => string;
  slipTitle: string;
  slipEmpty: string;
  itemCount: (n: number) => string;
  total: string;
  reviewOrder: string;
  closeSlip: string;
  requestLabel: string;
  requestPlaceholder: string;
  send: string;
  sending: string;
  sendError: string;
  statusPending: string;
  statusPendingHint: string;
  statusReturned: string;
  statusReturnedHint: string;
  statusConfirmed: string;
  statusConfirmedHint: string;
  orderMore: string;
  maxQty: string;
  soldOutNotice: (name: string) => string;
  callStaff: string;
  chatPlaceholder: string;
  chatSend: string;
  chatTitle: string;
  chatThinking: string;
  chatLocked: string;
  added: (list: string) => string;
  allergyNotice: string;
  askStaff: string;
  removeRequest: (text: string) => string;
  staffCheck: string;
};

export const UI: Record<GuestLang, UiText> = {
  en: {
    langName: "English",
    chooseLanguage: "Choose your language",
    table: (n) => `Table ${n}`,
    menuTitle: "Menu",
    soldOut: "Sold out",
    spicy: ["Not spicy", "Mild", "Spicy", "Very spicy"],
    addOne: (name) => `Add one ${name}`,
    removeOne: (name) => `Remove one ${name}`,
    slipTitle: "Your order",
    slipEmpty: "Tap + next to a dish to add it.",
    itemCount: (n) => (n === 1 ? "1 item" : `${n} items`),
    total: "Total",
    reviewOrder: "Review order",
    closeSlip: "Back to menu",
    requestLabel: "Requests for the kitchen",
    requestPlaceholder: "Less spicy, no garlic, allergies…",
    send: "Send order to staff",
    sending: "Sending…",
    sendError: "The order didn't send. Check your connection and try again, or call a staff member.",
    statusPending: "Staff are checking your order",
    statusPendingHint: "A staff member will come to your table to confirm it.",
    statusReturned: "Staff asked you to change your order",
    statusReturnedHint: "Edit your order below, then send it again.",
    statusConfirmed: "Sent to the kitchen",
    statusConfirmedHint: "Your food is being prepared.",
    orderMore: "Order more",
    maxQty: "Up to 20 per dish.",
    soldOutNotice: (name) => `${name} is sold out today.`,
    callStaff: "Please call a staff member.",
    chatPlaceholder: "Ask about the menu or tell us your order",
    chatSend: "Send",
    chatTitle: "Ask about the menu, or type your order",
    chatThinking: "Writing an answer…",
    chatLocked: "You can still ask questions. To add dishes, wait until staff confirm your order, then tap “Order more”.",
    added: (list) => `Added to your order: ${list}`,
    allergyNotice: "For an exact check, please ask a staff member.",
    askStaff: "Please ask a staff member.",
    removeRequest: (text) => `Remove request: ${text}`,
    staffCheck: "A staff member will check this part of your order with you.",
  },
  zh: {
    langName: "中文",
    chooseLanguage: "请选择语言",
    table: (n) => `${n}号桌`,
    menuTitle: "菜单",
    soldOut: "已售罄",
    spicy: ["不辣", "微辣", "中辣", "特辣"],
    addOne: (name) => `加一份${name}`,
    removeOne: (name) => `减一份${name}`,
    slipTitle: "我的点单",
    slipEmpty: "点击菜品旁的 + 即可加入。",
    itemCount: (n) => `${n}份`,
    total: "合计",
    reviewOrder: "查看点单",
    closeSlip: "返回菜单",
    requestLabel: "给厨房的要求",
    requestPlaceholder: "少辣、不要大蒜、过敏等",
    send: "提交给店员",
    sending: "正在提交…",
    sendError: "点单未能提交。请检查网络后重试，或呼叫店员。",
    statusPending: "店员正在确认您的点单",
    statusPendingHint: "店员会到您的桌前再确认一次。",
    statusReturned: "店员请您修改点单",
    statusReturnedHint: "请在下方修改后重新提交。",
    statusConfirmed: "已传达给厨房",
    statusConfirmedHint: "正在为您准备餐点。",
    orderMore: "加点",
    maxQty: "每道菜最多20份。",
    soldOutNotice: (name) => `${name}今天已售罄。`,
    callStaff: "请呼叫店员。",
    chatPlaceholder: "询问菜单或告诉我们您要点什么",
    chatSend: "发送",
    chatTitle: "询问菜单，或直接输入您要点的菜",
    chatThinking: "正在回复…",
    chatLocked: "您仍可以提问。如需加菜，请等店员确认后点击“加点”。",
    added: (list) => `已加入点单：${list}`,
    allergyNotice: "具体情况请向店员确认。",
    askStaff: "请咨询店员。",
    removeRequest: (text) => `删除要求：${text}`,
    staffCheck: "这部分点单将由店员与您当面确认。",
  },
  ja: {
    langName: "日本語",
    chooseLanguage: "言語を選んでください",
    table: (n) => `${n}番テーブル`,
    menuTitle: "メニュー",
    soldOut: "売り切れ",
    spicy: ["辛くない", "ピリ辛", "辛い", "とても辛い"],
    addOne: (name) => `${name}を1つ追加`,
    removeOne: (name) => `${name}を1つ減らす`,
    slipTitle: "ご注文",
    slipEmpty: "料理の横の＋を押すと追加されます。",
    itemCount: (n) => `${n}点`,
    total: "合計",
    reviewOrder: "注文を確認",
    closeSlip: "メニューに戻る",
    requestLabel: "厨房へのご要望",
    requestPlaceholder: "辛さ控えめ、にんにく抜き、アレルギーなど",
    send: "スタッフに注文を送る",
    sending: "送信中…",
    sendError: "注文を送れませんでした。通信を確認してもう一度送るか、スタッフを呼んでください。",
    statusPending: "スタッフが注文を確認しています",
    statusPendingHint: "スタッフがテーブルで内容を確認します。",
    statusReturned: "スタッフから注文の修正をお願いしています",
    statusReturnedHint: "下の注文を直して、もう一度送ってください。",
    statusConfirmed: "厨房に伝えました",
    statusConfirmedHint: "お料理を準備しています。",
    orderMore: "追加で注文する",
    maxQty: "1品につき20個までです。",
    soldOutNotice: (name) => `${name}は本日売り切れです。`,
    callStaff: "スタッフを呼んでください。",
    chatPlaceholder: "メニューの質問やご注文をどうぞ",
    chatSend: "送信",
    chatTitle: "メニューの質問や、ご注文を入力してください",
    chatThinking: "回答を作成中…",
    chatLocked: "質問はこのままできます。料理を追加するには、スタッフの確認後に「追加で注文する」を押してください。",
    added: (list) => `ご注文に追加しました：${list}`,
    allergyNotice: "正確な確認はスタッフにお尋ねください。",
    askStaff: "スタッフにお尋ねください。",
    removeRequest: (text) => `要望を削除：${text}`,
    staffCheck: "この部分の注文はスタッフが直接確認します。",
  },
};
