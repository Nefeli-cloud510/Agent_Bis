import { describe, expect, it } from "vitest";
import { GROUP_IDS, RAW_EXPORT_QUESTION_IDS } from "@/config/content";
import {
  RAW_EXPORT_COLUMNS,
  buildWhereSql,
  isSubmissionUuid,
  toAdminFilters,
  toRawExportRow,
  variableDictionaryRows,
} from "@/lib/admin-data";

describe("admin filters and raw export mapping", () => {
  it("accepts text scope/goods values and maps them to DB codes", () => {
    const filters = toAdminFilters({
      mode: "pilot",
      version: "flow-v5",
      scope: "recent",
      goods: "bag",
      remind: "0",
      group: "6",
    });
    expect(filters).toEqual({
      mode: "pilot",
      collection_phase: undefined,
      material_version: "flow-v5",
      group_id: 6,
      remind: 0,
      scope: "recent",
      goods: "bag",
    });
    const built = buildWhereSql(filters);
    expect(built.where).toContain("mode = $1");
    expect(built.where).toContain("scope = $5");
    expect(built.where).toContain("goods = $6");
    expect(built.params).toEqual(["pilot", "flow-v5", 6, 0, 1, 2]);
  });

  it("exports condition columns from fixed group config rather than answers", () => {
    for (const groupId of GROUP_IDS) {
      const row = toRawExportRow({
        participant_id: `F-00000${groupId}`,
        mode: "formal",
        material_version: "flow-v5",
        questionnaire_version: "flow-17-v2",
        group_id: groupId,
        q01: 1,
        q12: 0,
        q13: 9,
        q21: 5,
        permission_page_shown: true,
        total_active_ms: 42000,
      });
      const expectedRemind = groupId <= 4 ? 1 : 0;
      const expectedScope = [1, 2, 5, 6].includes(groupId) ? "recent" : "all";
      const expectedGoods = groupId % 2 === 1 ? "laptop" : "bag";
      expect(row.group).toBe(`G${groupId}`);
      expect(row.remind).toBe(expectedRemind);
      expect(row.scope).toBe(expectedScope);
      expect(row.goods).toBe(expectedGoods);
      expect(row.q12).toBe(0);
      expect(row.q13).toBe(9);
      expect(row.q21).toBe(5);
      expect(row.duration_s).toBe(42);
    }
  });

  it("uses the required fixed raw column order", () => {
    expect(RAW_EXPORT_COLUMNS.slice(0, 10)).toEqual([
      "id",
      "mode",
      "version",
      "questionnaire_version",
      "group",
      "remind",
      "scope",
      "goods",
      "choice",
      "block_order",
    ]);
    expect(RAW_EXPORT_COLUMNS.slice(10, 31)).toEqual(RAW_EXPORT_QUESTION_IDS);
    expect(RAW_EXPORT_COLUMNS.slice(31, 35)).toEqual([
      "status",
      "started_at",
      "submitted_at",
      "duration_s",
    ]);
  });

  it("documents current 17 questions, removed legacy fields and versions", () => {
    const rows = variableDictionaryRows();
    expect(
      rows.some(
        (row) =>
          row.field === "version" &&
          String(row.note).includes("flow-17-v2")
      )
    ).toBe(true);
    for (const questionId of RAW_EXPORT_QUESTION_IDS) {
      expect(rows.some((row) => row.field === questionId)).toBe(true);
    }
    expect(rows.find((row) => row.field === "q12")?.encoding).toContain("否=0");
    expect(rows.find((row) => row.field === "q13")?.encoding).toContain("记不清=9");
    expect(rows.find((row) => row.field === "q08")?.missing).toContain(
      "仅 flow-21-v1"
    );
    expect(String(rows.find((row) => row.field === "q01")?.note)).toContain(
      "旧 flow-21-v1 为：我信任这份推荐。"
    );
    expect(String(rows.find((row) => row.field === "q12")?.note)).toContain(
      "新旧版本题干相同"
    );
  });

  it("rejects non-UUID sample detail identifiers before querying PostgreSQL", () => {
    expect(isSubmissionUuid("9f3f8c64-8a31-4f8e-b7d7-0a3c9c7e24fd")).toBe(true);
    expect(isSubmissionUuid("T-000124")).toBe(false);
    expect(isSubmissionUuid("../admin")).toBe(false);
  });
});
