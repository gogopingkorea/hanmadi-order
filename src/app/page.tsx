import Link from "next/link";
import Briquette from "./briquette";

// 첫 화면: 앱 소개. 손님은 테이블 QR(/t/테이블번호)로 바로 들어오므로 이 화면을 거치지 않는다.
// 직원 화면 주소에는 비밀 값이 들어 있으므로 여기에 링크를 두지 않는다.
const STEPS = [
  { who: "손님", what: "테이블 QR을 찍고 영어·중국어·일본어로 메뉴를 묻고 주문합니다." },
  { who: "AI", what: "주문과 요청 사항을 한국어 주문서로 정리합니다. 알레르기는 맨 위에 표시합니다." },
  { who: "직원", what: "주문서를 보고 손님과 한 번 더 확인한 뒤 확정하면 주방에 전달됩니다." },
];

const SCAN_QR = [
  { lang: "en", text: "Dining with us? Scan the QR code on your table to order." },
  { lang: "zh", text: "用餐的客人，请扫描餐桌上的二维码点餐。" },
  { lang: "ja", text: "ご来店のお客様は、テーブルのQRコードを読み取ってご注文ください。" },
];

export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-10 px-6 py-10 md:grid-cols-2 md:items-center md:gap-14">
      <div>
        <Briquette className="mb-8 w-28" />
        <p className="text-sm text-coal/70">완산벌연탄집</p>
        <h1 className="sign mt-1 text-5xl sm:text-6xl">한마디 오더</h1>
        <p className="mt-4 text-lg leading-relaxed break-keep">
          외국인 손님은 자기 언어로 묻고 주문하고, 직원은 한국어 주문서만 보고 확정합니다.
        </p>
        <Link
          href="/t/1"
          className="mt-8 flex h-16 items-center justify-center rounded-md bg-coal px-6 text-xl font-bold text-slip hover:bg-ember-dark active:bg-ember"
        >
          손님 화면 열어 보기
        </Link>
        <p className="mt-3 text-sm text-coal/70">1번 테이블 화면이 열립니다. 직원 화면은 매장 전용 주소로만 들어갈 수 있습니다.</p>
      </div>

      <section className="slip-edge rounded-b-md px-6 pt-6 pb-6 shadow-[0_10px_24px_-16px_rgb(34_32_30/0.7)]">
        <h2 className="text-xl font-bold">주문이 주방에 가기까지</h2>
        <ol className="mt-4 divide-y divide-dashed divide-ash border-y-2 border-coal">
          {STEPS.map((s) => (
            <li key={s.who} className="flex gap-4 py-4">
              <span className="sign w-14 shrink-0 text-2xl">{s.who}</span>
              <span className="leading-relaxed break-keep">{s.what}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 space-y-1.5 text-sm text-coal/80">
          {SCAN_QR.map((g) => (
            <p key={g.lang} lang={g.lang}>
              {g.text}
            </p>
          ))}
        </div>
      </section>
    </main>
  );
}
