import type { Metadata } from "next";
import { TvBoard } from "./TvBoard";

export const metadata: Metadata = { title: "شاشة العرض", referrer: "no-referrer" };

// الرمز في جزء # من الرابط فلا يُرسل إلى الخادم ولا يُسجَّل في سجلات الطلبات
export default function TvPage() {
  return <TvBoard />;
}
