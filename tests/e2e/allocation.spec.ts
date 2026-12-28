import { expect, test, type BrowserContext } from "@playwright/test";
import {
  cleanupSessions,
  getSessionRow,
  pool,
  resetModeAllocation,
} from "./helpers";

test.describe("预试/正式入口的八人平衡分配", () => {
  test("八个全新正式入口编号恰好分配到 G1-G8 各一次", async ({ browser }) => {
    await resetModeAllocation("formal");
    const contexts: BrowserContext[] = [];
    const sessionIds: string[] = [];

    try {
      for (let index = 0; index < 8; index += 1) {
        const context = await browser.newContext();
        contexts.push(context);
        const page = await context.newPage();
        await page.goto("/formal");
        await expect(
          page.getByRole("heading", { name: "实验知情同意书", exact: true })
        ).toBeVisible();
        await page
          .getByRole("button", {
            name: "我已阅读并同意，开始实验",
            exact: true,
          })
          .click();
        await expect(page).toHaveURL(/\/records$/);
        const session = await getSessionRow(context);
        sessionIds.push(String(session.id));
      }

      const result = await pool.query(
        `SELECT participant_id, mode, collection_phase, assignment_group_id,
                remind, scope, goods, block_order
         FROM participant_sessions
         WHERE id = ANY($1::uuid[])
         ORDER BY participant_id`,
        [sessionIds]
      );
      expect(result.rowCount).toBe(8);
      expect(result.rows.map((row) => row.participant_id)).toEqual([
        "F-000001",
        "F-000002",
        "F-000003",
        "F-000004",
        "F-000005",
        "F-000006",
        "F-000007",
        "F-000008",
      ]);
      expect(
        result.rows.map((row) => row.assignment_group_id).sort((a, b) => a - b)
      ).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      for (const row of result.rows) {
        expect(row.mode).toBe("formal");
        expect(row.collection_phase).toBe("formal");
        expect(row.block_order).toMatch(/^(FR|RF)$/);
      }

      const counter = await pool.query(
        "SELECT last_number::int AS last_number FROM participant_counters WHERE mode = 'formal'"
      );
      expect(counter.rows[0]?.last_number).toBe(8);
    } finally {
      await cleanupSessions(sessionIds);
      for (const context of contexts) await context.close();
      await resetModeAllocation("formal");
    }
  });
});
