import { describe, expect, it } from "vitest";
import {
  GROUP_IDS,
  GROUP_MAP,
  MATERIAL_VERSION,
  QUESTIONNAIRE_VERSION,
} from "@/config/content";
import {
  getGroupAssignment,
  groupToDbCodes,
  randomGroup,
  shuffledGroupBlock,
} from "@/lib/group";

describe("eight group mapping", () => {
  it("matches G1-G8 exactly", () => {
    expect(GROUP_IDS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(GROUP_MAP).toEqual({
      1: { id: "G1", remind: 1, scope: "recent", goods: "laptop" },
      2: { id: "G2", remind: 1, scope: "recent", goods: "bag" },
      3: { id: "G3", remind: 1, scope: "all", goods: "laptop" },
      4: { id: "G4", remind: 1, scope: "all", goods: "bag" },
      5: { id: "G5", remind: 0, scope: "recent", goods: "laptop" },
      6: { id: "G6", remind: 0, scope: "recent", goods: "bag" },
      7: { id: "G7", remind: 0, scope: "all", goods: "laptop" },
      8: { id: "G8", remind: 0, scope: "all", goods: "bag" },
    });
  });

  it("converts the config to DB codes without deriving conditions from answers", () => {
    for (const groupId of GROUP_IDS) {
      const assignment = getGroupAssignment(groupId);
      expect(groupToDbCodes(groupId)).toEqual({
        remind: assignment.remind,
        scope: assignment.scope === "recent" ? 1 : 2,
        goods: assignment.goods === "laptop" ? 1 : 2,
      });
    }
    expect(() => getGroupAssignment(0)).toThrow();
    expect(() => getGroupAssignment(9)).toThrow();
  });

  it("keeps G5/G7 identical except for scope", () => {
    const g5 = getGroupAssignment(5);
    const g7 = getGroupAssignment(7);
    expect(g5.remind).toBe(g7.remind);
    expect(g5.goods).toBe(g7.goods);
    expect(g5.scope).toBe("recent");
    expect(g7.scope).toBe("all");
  });

  it("keeps random helpers within 1..8", () => {
    for (let index = 0; index < 200; index += 1) {
      expect(GROUP_IDS).toContain(randomGroup());
    }
    for (let block = 0; block < 20; block += 1) {
      const shuffled = shuffledGroupBlock();
      expect([...shuffled].sort((a, b) => a - b)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8,
      ]);
    }
  });

  it("exposes the fixed versions", () => {
    expect(MATERIAL_VERSION).toBe("flow-v4");
    expect(QUESTIONNAIRE_VERSION).toBe("flow-21-v1");
  });
});
