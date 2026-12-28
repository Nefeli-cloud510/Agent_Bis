import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PUBLIC_PAGES } from "@/config/content";
import {
  SESSION_COOKIE,
  findSessionByToken,
  markSessionDone,
} from "@/lib/session";

export async function POST() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token ? await findSessionByToken(token) : null;
  if (!session || session.mode !== "demo") {
    return NextResponse.json(
      { ok: false, error: "当前不是有效的演示会话。" },
      { status: 401 }
    );
  }
  if (session.current_step === "done") {
    return NextResponse.json({ ok: true, nextUrl: PUBLIC_PAGES.done });
  }
  if (session.current_step !== "questionnaire") {
    return NextResponse.json(
      { ok: false, error: "请先完成前面的演示步骤。" },
      { status: 409 }
    );
  }
  await markSessionDone(session.id);
  return NextResponse.json({
    ok: true,
    nextUrl: PUBLIC_PAGES.done,
    persisted: false,
  });
}
