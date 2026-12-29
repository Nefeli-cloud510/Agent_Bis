INSERT INTO material_versions (id, description)
VALUES (
  'flow-v5',
  '问卷结构更新版：Q01–Q07 替换原 Q01–Q11，Q12–Q21 保持不变；八组与材料流程不变'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO questionnaire_versions (id, description)
VALUES (
  'flow-17-v2',
  '17 题固定题号问卷：Q01–Q07 与 Q12–Q21，Q08–Q11 为旧 flow-21-v1 保留字段'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE submissions ALTER COLUMN q08 DROP NOT NULL;
ALTER TABLE submissions ALTER COLUMN q09 DROP NOT NULL;
ALTER TABLE submissions ALTER COLUMN q10 DROP NOT NULL;
ALTER TABLE submissions ALTER COLUMN q11 DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_q12_v5_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_q12_v5_check
        CHECK (material_version <> 'flow-v5' OR q12 IN (0, 1, 9)) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_q13_v5_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_q13_v5_check
        CHECK (material_version <> 'flow-v5' OR q13 IN (1, 2, 9)) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_v5_scales_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_v5_scales_check
        CHECK (
          material_version <> 'flow-v5' OR (
            q01 BETWEEN 1 AND 5 AND q02 BETWEEN 1 AND 5 AND
            q03 BETWEEN 1 AND 5 AND q04 BETWEEN 1 AND 5 AND
            q05 BETWEEN 1 AND 5 AND q06 BETWEEN 1 AND 5 AND
            q07 BETWEEN 1 AND 5 AND
            q14 BETWEEN 1 AND 5 AND q15 BETWEEN 1 AND 5 AND
            q16 BETWEEN 1 AND 5 AND q17 BETWEEN 1 AND 5 AND
            q18 BETWEEN 1 AND 5 AND q19 BETWEEN 1 AND 5 AND
            q20 BETWEEN 1 AND 5 AND q21 BETWEEN 1 AND 5
          )
        ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_flow_v5_permission_shown_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_flow_v5_permission_shown_check
        CHECK (material_version <> 'flow-v5' OR permission_page_shown = true) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_flow_v5_complete_fields_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_flow_v5_complete_fields_check
        CHECK (
          material_version <> 'flow-v5' OR (
            mode IN ('test', 'pilot', 'formal') AND
            choice IS NOT NULL AND
            block_order IS NOT NULL AND
            started_at IS NOT NULL AND
            duration_s IS NOT NULL AND
            q01 IS NOT NULL AND q02 IS NOT NULL AND q03 IS NOT NULL AND
            q04 IS NOT NULL AND q05 IS NOT NULL AND q06 IS NOT NULL AND
            q07 IS NOT NULL AND
            q12 IS NOT NULL AND q13 IS NOT NULL AND q14 IS NOT NULL AND
            q15 IS NOT NULL AND q16 IS NOT NULL AND q17 IS NOT NULL AND
            q18 IS NOT NULL AND q19 IS NOT NULL AND q20 IS NOT NULL AND
            q21 IS NOT NULL
          )
        ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'submissions_flow_v5_removed_columns_check'
  ) THEN
    ALTER TABLE submissions
      ADD CONSTRAINT submissions_flow_v5_removed_columns_check
        CHECK (
          material_version <> 'flow-v5' OR (
            q08 IS NULL AND q09 IS NULL AND q10 IS NULL AND q11 IS NULL
          )
        ) NOT VALID;
  END IF;
END $$;
