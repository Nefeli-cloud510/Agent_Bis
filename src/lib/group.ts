import {
  GROUP_IDS,
  GROUP_MAP,
  type GroupAssignment,
  type GroupId,
} from "@/config/content";

export function getGroupAssignment(groupId: number): GroupAssignment {
  const numeric = Number(groupId);
  if (!GROUP_IDS.includes(numeric as GroupId)) {
    throw new Error(`无效的组别编号: ${groupId}`);
  }
  return GROUP_MAP[String(numeric) as keyof typeof GROUP_MAP];
}

export function randomGroup(): GroupId {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return GROUP_IDS[values[0] % GROUP_IDS.length];
}

export function shuffledGroupBlock(): GroupId[] {
  const groups = [...GROUP_IDS];
  const random = new Uint32Array(1);
  for (let index = groups.length - 1; index > 0; index -= 1) {
    globalThis.crypto.getRandomValues(random);
    const target = random[0] % (index + 1);
    [groups[index], groups[target]] = [groups[target], groups[index]];
  }
  return groups;
}

export function groupToDbCodes(groupId: number): {
  remind: 0 | 1;
  scope: 1 | 2;
  goods: 1 | 2;
} {
  const assignment = getGroupAssignment(groupId);
  return {
    remind: assignment.remind,
    scope: assignment.scope === "recent" ? 1 : 2,
    goods: assignment.goods === "laptop" ? 1 : 2,
  };
}
