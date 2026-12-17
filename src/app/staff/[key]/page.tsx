import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ipFromHeaders } from "@/lib/rate-limit";
import { checkStaffAccess } from "@/lib/staff-auth";
import StaffBoard from "./staff-board";

export const metadata = { title: "주문서 — 한마디 오더", robots: { index: false } };

// 직원 화면 (홀·주방 공용, 한국어). 주소의 비밀 값이 .env의 STAFF_KEY와 같을 때만 열린다.
export default function StaffPage({ params }: PageProps<"/staff/[key]">) {
  return (
    <Suspense fallback={<p className="p-8 text-lg">주문서를 불러오는 중…</p>}>
      <StaffGate params={params} />
    </Suspense>
  );
}

async function StaffGate({ params }: { params: PageProps<"/staff/[key]">["params"] }) {
  const { key } = await params;
  // 틀리거나(추측 시도 포함) 막힌 경우 모두 없는 주소처럼 보여 준다
  if (checkStaffAccess(key, ipFromHeaders(await headers())) !== "ok") notFound();
  return <StaffBoard staffKey={key} />;
}
