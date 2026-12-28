INSERT INTO material_versions (id, description)
VALUES (
  'flow-v4',
  '平台优化版：知情说明、统一模拟历史、独立权限文案、对话式推荐与单选、21 题问卷、四种入口模式'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO questionnaire_versions (id, description)
VALUES (
  'flow-21-v1',
  '新版 21 题问卷：Q12/Q13/Q21 为文字单选，其余 18 题为五点评分；使用固定题号保存'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE participant_sessions
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS participant_id TEXT,
  ADD COLUMN IF NOT EXISTS block_order TEXT,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'participant_sessions_mode_check'
  ) THEN
    ALTER TABLE participant_sessions
      ADD CONSTRAINT participant_sessions_mode_check
      CHECK (mode IN ('legacy', 'demo', 'test', 'pilot', 'formal'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'participant_sessions_block_order_check'
  ) THEN
    ALTER TABLE participant_sessions
      ADD CONSTRAINT participant_sessions_block_order_check
      CHECK (block_order IS NULL OR block_order IN ('FR', 'RF'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_participant_sessions_participant_id
  ON participant_sessions (participant_id)
  WHERE participant_id IS NOT NULL;

CREATE SEQUENCE IF NOT EXISTS participant_number_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS participant_counters (
  mode TEXT PRIMARY KEY CHECK (mode IN ('legacy', 'demo', 'test', 'pilot', 'formal')),
  last_number BIGINT NOT NULL DEFAULT 0 CHECK (last_number >= 0)
);

INSERT INTO participant_counters (mode, last_number)
SELECT
  mode,
  COALESCE(
    MAX(NULLIF(substring(participant_id FROM '([0-9]+)$'), '')::bigint),
    0
  )
FROM participant_sessions
WHERE participant_id IS NOT NULL
GROUP BY mode
ON CONFLICT (mode) DO UPDATE
SET last_number = GREATEST(
  participant_counters.last_number,
  EXCLUDED.last_number
);

CREATE TABLE IF NOT EXISTS group_assignment_slots (
  id BIGSERIAL PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('pilot', 'formal')),
  block_number INTEGER NOT NULL CHECK (block_number > 0),
  position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 7),
  group_id SMALLINT NOT NULL CHECK (group_id BETWEEN 1 AND 8),
  session_id UUID REFERENCES participant_sessions(id) ON DELETE SET NULL,
  participant_id TEXT,
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (mode, block_number, position),
  UNIQUE (mode, block_number, group_id)
);

CREATE INDEX IF NOT EXISTS idx_group_assignment_slots_pending
  ON group_assignment_slots (mode, block_number, position)
  WHERE assigned_at IS NULL;

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS choice TEXT,
  ADD COLUMN IF NOT EXISTS block_order TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'complete',
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duration_s INTEGER,
  ADD COLUMN IF NOT EXISTS q16 SMALLINT,
  ADD COLUMN IF NOT EXISTS q17 SMALLINT,
  ADD COLUMN IF NOT EXISTS q18 SMALLINT,
  ADD COLUMN IF NOT EXISTS q19 SMALLINT,
  ADD COLUMN IF NOT EXISTS q20 SMALLINT,
  ADD COLUMN IF NOT EXISTS q21 SMALLINT;

ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_q12_check;
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_q13_check;
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_q12_v4_check;
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_q13_v4_check;
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_q21_check;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_q12_v4_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_q12_v4_check
        CHECK (material_version <> 'flow-v4' OR q12 IN (0, 1, 9)) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_q13_v4_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_q13_v4_check
        CHECK (material_version <> 'flow-v4' OR q13 IN (1, 2, 9)) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_q21_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_q21_check
        CHECK (material_version <> 'flow-v4' OR q21 BETWEEN 1 AND 5) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_mode_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_mode_check
      CHECK (mode IN ('legacy', 'test', 'pilot', 'formal'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_choice_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_choice_check
      CHECK (choice IS NULL OR choice IN ('A', 'B', 'C'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_block_order_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_block_order_check
      CHECK (block_order IS NULL OR block_order IN ('FR', 'RF'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_status_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_status_check
      CHECK (status = 'complete');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_flow_v4_permission_shown_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_flow_v4_permission_shown_check
      CHECK (material_version <> 'flow-v4' OR permission_page_shown = true) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_flow_v4_complete_fields_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_flow_v4_complete_fields_check
      CHECK (
        material_version <> 'flow-v4' OR (
          mode IN ('test', 'pilot', 'formal') AND
          choice IS NOT NULL AND
          block_order IS NOT NULL AND
          started_at IS NOT NULL AND
          duration_s IS NOT NULL AND
          q16 IS NOT NULL AND q17 IS NOT NULL AND q18 IS NOT NULL AND
          q19 IS NOT NULL AND q20 IS NOT NULL AND q21 IS NOT NULL
        )
      ) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_submissions_mode
  ON submissions (mode);
CREATE INDEX IF NOT EXISTS idx_submissions_choice
  ON submissions (choice);
CREATE INDEX IF NOT EXISTS idx_submissions_block_order
  ON submissions (block_order);
