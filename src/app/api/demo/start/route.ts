import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PUBLIC_PAGES } from "@/config/content";
import {
  SESSION_COOKIE,
  createParticipantSession,
  deleteSession,
  findSessionByToken,
} from "@/lib/session";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 12,
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    group?: unknown;
  } | null;
  const group = Number(body?.group);
  if (!Number.isInteger(group) || group < 1 || group > 8) {
    return NextResponse.json(
      { ok: false, error: "请选择有效的演示组别。" },
      { status: 400 }
    );
  }

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const existing = token ? await findSessionByToken(token) : null;
  if (existing) {
    if (existing.mode !== "demo") {
      return NextResponse.json(
        {
          ok: false,
          error: "当前浏览器已有未提交的正式或测试会话，请先退出后再进入演示。",
        },
        { status: 409 }
      );
    }
    await deleteSession(existing.id);
  }

  const created = await createParticipantSession({
    mode: "demo",
    groupOverride: group,
  });
  const response = NextResponse.json({
    ok: true,
    nextUrl: PUBLIC_PAGES.consent,
  });
  response.cookies.set(SESSION_COOKIE, created.token, COOKIE_OPTIONS);
  return response;
}
