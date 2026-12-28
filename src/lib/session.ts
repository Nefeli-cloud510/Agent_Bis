import { createHash, randomBytes, randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import type {
  BlockOrder,
  PublicStep,
  StudyMode,
} from "@/config/content";
import { getPool } from "./db";
import { getCollectionPhase } from "./env";
import { getGroupAssignment, groupToDbCodes, randomGroup, shuffledGroupBlock } from "./group";

export const SESSION_COOKIE = "ds_session";

export type ActiveStudyMode = Exclude<StudyMode, "legacy">;

export type SessionRow = {
  id: string;
  participant_id: string | null;
  mode: StudyMode;
  assignment_group_id: number;
  remind: number;
  scope: number;
  goods: number;
  collection_phase: "dev" | "pilot" | "formal";
  current_step: string;
  preview_group: number | null;
  idempotency_key: string | null;
  block_order: BlockOrder | null;
  started_at: string | Date | null;
  submitted_at: string | Date | null;
};

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function defaultModeForPhase(
  phase: "dev" | "pilot" | "formal" = getCollectionPhase()
): ActiveStudyMode {
  if (phase === "pilot") return "pilot";
  if (phase === "formal") return "formal";
  return "test";
}

function collectionPhaseForMode(
  mode: ActiveStudyMode
): "dev" | "pilot" | "formal" {
  if (mode === "pilot") return "pilot";
  if (mode === "formal") return "formal";
  return "dev";
}

function participantIdPrefix(mode: StudyMode): string {
  switch (mode) {
    case "formal":
      return "F";
    case "pilot":
      return "P";
    case "test":
      return "T";
    case "demo":
      return "D";
    default:
      return "L";
  }
}

function randomBlockOrder(): BlockOrder {
  return randomInt(2) === 0 ? "FR" : "RF";
}

async function nextParticipantId(
  client: PoolClient,
  mode: StudyMode
): Promise<string> {
  const result = await client.query(
    `INSERT INTO participant_counters (mode, last_number)
     VALUES ($1, 1)
     ON CONFLICT (mode) DO UPDATE
       SET last_number = participant_counters.last_number + 1
     RETURNING last_number`,
    [mode]
  );
  const number = String(result.rows[0]?.last_number ?? "0").padStart(6, "0");
  return `${participantIdPrefix(mode)}-${number}`;
}

export async function findSessionByToken(
  token: string | undefined
): Promise<SessionRow | null> {
  if (!token) return null;
  const result = await getPool().query(
    "SELECT * FROM participant_sessions WHERE token_hash = $1",
    [hashSessionToken(token)]
  );
  return (result.rows[0] as SessionRow | undefined) ?? null;
}

async function allocateBalancedGroup(
  client: PoolClient,
  mode: "pilot" | "formal"
): Promise<{ slotId: string; groupId: number }> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    `agent-bis:group-balance:${mode}`,
  ]);

  let pending = await client.query(
    `SELECT id, group_id
     FROM group_assignment_slots
     WHERE mode = $1 AND assigned_at IS NULL
     ORDER BY block_number, position
     LIMIT 1
     FOR UPDATE`,
    [mode]
  );

  if (!pending.rowCount) {
    const nextBlock = await client.query(
      `SELECT COALESCE(MAX(block_number), 0) + 1 AS next_block
       FROM group_assignment_slots
       WHERE mode = $1`,
      [mode]
    );
    const blockNumber = Number(nextBlock.rows[0]?.next_block ?? 1);
    for (const [position, groupId] of shuffledGroupBlock().entries()) {
      await client.query(
        `INSERT INTO group_assignment_slots
           (mode, block_number, position, group_id)
         VALUES ($1, $2, $3, $4)`,
        [mode, blockNumber, position, groupId]
      );
    }
    pending = await client.query(
      `SELECT id, group_id
       FROM group_assignment_slots
       WHERE mode = $1 AND assigned_at IS NULL
       ORDER BY block_number, position
       LIMIT 1
       FOR UPDATE`,
      [mode]
    );
  }

  const row = pending.rows[0] as
    | { id: string; group_id: number }
    | undefined;
  if (!row) throw new Error("未能从分组队列中取得组别");
  return { slotId: row.id, groupId: row.group_id };
}

export async function createParticipantSession(options?: {
  mode?: ActiveStudyMode;
  groupOverride?: number;
  phaseOverride?: "dev" | "pilot" | "formal";
  idempotencyKey?: string;
}): Promise<{ token: string; row: SessionRow }> {
  const mode = options?.mode ?? defaultModeForPhase();
  const phase = options?.phaseOverride ?? collectionPhaseForMode(mode);
  const idempotencyKey = options?.idempotencyKey?.trim() || null;
  const token = newSessionToken();
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    if (idempotencyKey) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `agent-bis:consent:${idempotencyKey}`,
      ]);
      const existing = await client.query(
        "SELECT * FROM participant_sessions WHERE idempotency_key = $1 FOR UPDATE",
        [idempotencyKey]
      );
      if (existing.rowCount) {
        const updated = await client.query(
          `UPDATE participant_sessions
           SET token_hash = $2, updated_at = now()
           WHERE id = $1
           RETURNING *`,
          [existing.rows[0].id, hashSessionToken(token)]
        );
        await client.query("COMMIT");
        return { token, row: updated.rows[0] as SessionRow };
      }
    }

    let slotId: string | null = null;
    let groupId: number;
    if (mode === "pilot" || mode === "formal") {
      const allocated = await allocateBalancedGroup(client, mode);
      slotId = allocated.slotId;
      groupId = allocated.groupId;
    } else if (
      options?.groupOverride !== undefined &&
      Number.isInteger(options.groupOverride) &&
      options.groupOverride >= 1 &&
      options.groupOverride <= 8
    ) {
      groupId = options.groupOverride;
    } else {
      groupId = randomGroup();
    }

    getGroupAssignment(groupId);
    const codes = groupToDbCodes(groupId);
    const participantId = await nextParticipantId(client, mode);
    const blockOrder = randomBlockOrder();

    const inserted = await client.query(
      `INSERT INTO participant_sessions
         (token_hash, mode, participant_id, assignment_group_id, remind, scope,
          goods, collection_phase, current_step, preview_group, idempotency_key,
          block_order, started_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'consent', $9, $10, $11, now())
       RETURNING *`,
      [
        hashSessionToken(token),
        mode,
        participantId,
        groupId,
        codes.remind,
        codes.scope,
        codes.goods,
        phase,
        options?.groupOverride ?? null,
        idempotencyKey,
        blockOrder,
      ]
    );

    if (slotId) {
      await client.query(
        `UPDATE group_assignment_slots
         SET assigned_at = now(), session_id = $2, participant_id = $3
         WHERE id = $1 AND assigned_at IS NULL`,
        [slotId, inserted.rows[0].id, participantId]
      );
    }

    await client.query("COMMIT");
    return { token, row: inserted.rows[0] as SessionRow };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSessionStep(sessionId: string, step: PublicStep): Promise<void> {
  await getPool().query(
    "UPDATE participant_sessions SET current_step = $2, updated_at = now() WHERE id = $1",
    [sessionId, step]
  );
}

export async function markSessionDone(sessionId: string): Promise<void> {
  await getPool().query(
    `UPDATE participant_sessions
     SET current_step = 'done', submitted_at = now(), updated_at = now()
     WHERE id = $1`,
    [sessionId]
  );
}

export function nextStepAfter(current: PublicStep): PublicStep {
  switch (current) {
    case "history":
      return "permission";
    case "permission":
      return "task";
    case "task":
      return "recommendation";
    case "recommendation":
      return "questionnaire";
    default:
      throw new Error(`当前步骤不能直接推进: ${current}`);
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  await getPool().query("DELETE FROM participant_sessions WHERE id = $1", [sessionId]);
}
