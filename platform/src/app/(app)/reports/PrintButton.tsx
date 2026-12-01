"use client";

/** PDF عبر «حفظ بصيغة PDF» في نافذة الطباعة، بتنسيق مخصص للطباعة */
export function PrintButton() {
  return <button className="btn" onClick={() => window.print()}>PDF / طباعة</button>;
}
