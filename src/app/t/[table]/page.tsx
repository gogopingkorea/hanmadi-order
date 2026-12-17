import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isValidTable } from "@/lib/order-rules";
import GuestApp from "./guest-app";

export const metadata = { title: "Wansanbeol Yeontan — Order" };

// 손님 화면 (/t/테이블번호). 테이블 QR이 이 주소로 연결된다.
export default function TablePage({ params }: PageProps<"/t/[table]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TableGate params={params} />
    </Suspense>
  );
}

async function TableGate({ params }: { params: PageProps<"/t/[table]">["params"] }) {
  const { table } = await params;
  if (!isValidTable(table)) notFound();
  return <GuestApp table={table} />;
}
