import {
  expect,
  request,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { presentedQuestionIds } from "@/config/content";
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  BASE_URL,
  advanceToQuestionnaire,
  baseAnswers,
  cleanupSessions,
  createPreviewSession,
  fillAndSubmit,
  getSessionRow,
  parseCsv,
  pool,
} from "./helpers";

test.describe("FR/RF 题组顺序与固定题号导出", () => {
  test("FR 和 RF 填入相同固定题号答案后导出完全一致", async ({ browser }) => {
    const selected: Array<{
      order: "FR" | "RF";
      context: BrowserContext;
      page: Page;
      sessionId: string;
    }> = [];
    const sessionIds: string[] = [];

    try {
      for (let attempt = 0; attempt < 40 && selected.length < 2; attempt += 1) {
        const context = await browser.newContext();
        const page = await context.newPage();
        const sessionId = await createPreviewSession(page, 1);
        const session = await getSessionRow(context);
        const order = String(session.block_order) as "FR" | "RF";
        if (!selected.some((item) => item.order === order)) {
          selected.push({ order, context, page, sessionId });
          sessionIds.push(sessionId);
        } else {
          await cleanupSessions([sessionId]);
          await context.close();
        }
      }
      expect(selected.map((item) => item.order).sort()).toEqual(["FR", "RF"]);

      const exportedIds: Record<string, string> = {};
      for (const item of selected) {
        await advanceToQuestionnaire(item.page, 1, "B");
        const domOrder = await item.page
          .locator("[data-question]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute("data-question") ?? "")
          );
        expect(domOrder).toEqual(presentedQuestionIds(item.order));

        const answers = baseAnswers({
          q05: 1,
          q06: 2,
          q03: 5,
          q04: 4,
          q07: 4,
          q12: 0,
          q13: 9,
          q21: 2,
        });
        await fillAndSubmit(item.page, answers);

        const result = await pool.query(
          `SELECT participant_id, block_order, q03, q04, q05, q06, q07,
                  q08, q12, q13, q21
           FROM submissions WHERE session_id = $1`,
          [item.sessionId]
        );
        expect(result.rows[0]).toMatchObject({
          block_order: item.order,
          q03: 5,
          q04: 4,
          q05: 1,
          q06: 2,
          q07: 4,
          q08: null,
          q12: 0,
          q13: 9,
          q21: 2,
        });
        exportedIds[item.order] = String(result.rows[0].participant_id);
      }

      const api = await request.newContext({ baseURL: BASE_URL });
      try {
        const login = await api.post("/api/admin/login", {
          data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
        });
        expect(login.status()).toBe(200);
        const response = await api.get(
          "/api/admin/export/raw?mode=test&version=flow-v5"
        );
        expect(response.status()).toBe(200);
        const bytes = await response.body();
        expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
        expect(response.headers()["content-disposition"]).toContain(
          "study_raw_data_test_flow-v5.csv"
        );

        const rows = parseCsv(await response.text());
        const headers = rows[0];
        const column = (name: string) => {
          const index = headers.indexOf(name);
          if (index < 0) throw new Error(`CSV 缺少列 ${name}`);
          return index;
        };
        const idIndex = column("id");
        const q03Index = column("q03");
        const q04Index = column("q04");
        const q05Index = column("q05");
        const q06Index = column("q06");
        const q07Index = column("q07");
        const q08Index = column("q08");
        const q12Index = column("q12");
        const q13Index = column("q13");

        for (const order of ["FR", "RF"] as const) {
          const row = rows.find((candidate) => candidate[idIndex] === exportedIds[order]);
          expect(row, `CSV 中应包含 ${order} 答卷`).toBeDefined();
          expect(row?.[q03Index]).toBe("5");
          expect(row?.[q04Index]).toBe("4");
          expect(row?.[q05Index]).toBe("1");
          expect(row?.[q06Index]).toBe("2");
          expect(row?.[q07Index]).toBe("4");
          expect(row?.[q08Index]).toBe("");
          expect(row?.[q12Index]).toBe("0");
          expect(row?.[q13Index]).toBe("9");
        }
      } finally {
        await api.dispose();
      }
    } finally {
      await cleanupSessions(sessionIds);
      for (const item of selected) await item.context.close();
    }
  });
});
