import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

// رابط الدعوة من البريد: يتحقق من الرمز ثم يوجّه لتعيين كلمة المرور
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const res = NextResponse.redirect(new URL("/set-password", req.url));

  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
    },
  });

  const { error } = tokenHash && type
    ? await sb.auth.verifyOtp({ token_hash: tokenHash, type })
    : code
      ? await sb.auth.exchangeCodeForSession(code)
      : { error: new Error("missing_token") };

  if (error) return NextResponse.redirect(new URL("/login?e=link", req.url));
  return res;
}
