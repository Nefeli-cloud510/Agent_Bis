import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PUBLIC_PAGES, type PublicStep } from "@/config/content";
import {
  SESSION_COOKIE,
  createParticipantSession,
  defaultModeForPhase,
  findSessionByToken,
  updateSessionStep,
} from "@/lib/session";
import { pageForStep } from "@/lib/study-guard";
import { consentBodySchema } from "@/lib/validation";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 12,
};

export async function POST(request: Request) {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const existing = await findSessionByToken(token);
    if (existing) {
      if (existing.current_step === "consent") {
        await updateSessionStep(existing.id, "history");
        return NextResponse.json({ ok: true, nextUrl: PUBLIC_PAGES.history });
      }
      const target =
        existing.current_step === "done"
          ? PUBLIC_PAGES.done
          : pageForStep(existing.current_step as PublicStep);
      return NextResponse.json({ ok: true, nextUrl: target });
    }
  }

  const parsed = consentBodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "请求参数无效，请返回入口重试。" },
      { status: 400 }
    );
  }

  const mode = parsed.data.mode ?? defaultModeForPhase();
  if ((mode === "test" || mode === "demo") && parsed.data.group === undefined) {
    return NextResponse.json(
      { ok: false, error: "请先选择演示或测试组别。" },
      { status: 400 }
    );
  }

  const created = await createParticipantSession({
    mode,
    groupOverride:
      mode === "test" || mode === "demo" ? parsed.data.group : undefined,
    idempotencyKey: parsed.data.idempotencyKey,
  });
  await updateSessionStep(created.row.id, "history");

  const response = NextResponse.json({
    ok: true,
    nextUrl: PUBLIC_PAGES.history,
  });
  response.cookies.set(SESSION_COOKIE, created.token, COOKIE_OPTIONS);
  return response;
}
