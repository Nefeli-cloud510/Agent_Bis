import { NextResponse } from "next/server";
import { MATERIAL_VERSION } from "@/config/content";
import { getPool } from "@/lib/db";
import { requireAdminForApi } from "@/lib/admin-guard";
import {
  RAW_EXPORT_COLUMNS,
  RAW_EXPORT_DB_COLUMNS,
  buildWhereSql,
  toAdminFilters,
  toRawExportRow,
} from "@/lib/admin-data";
import { toCsvWithHeaders } from "@/lib/csv";

export async function GET(request: Request) {
  if (!(await requireAdminForApi())) {
    return NextResponse.json(
      { ok: false, error: "需要管理员登录。" },
      { status: 401 }
    );
  }
  const url = new URL(request.url);
  const filters = toAdminFilters(Object.fromEntries(url.searchParams));
  if (!url.searchParams.get("version")) {
    filters.material_version = MATERIAL_VERSION;
  }
  const { where, params } = buildWhereSql(filters);
  const result = await getPool().query(
    `SELECT ${RAW_EXPORT_DB_COLUMNS.join(", ")}
     FROM submissions ${where}
     ORDER BY submitted_at, participant_id`,
    params
  );
  const rows = result.rows.map((row) => toRawExportRow(row));
  const suffix = [filters.mode, filters.material_version]
    .filter(Boolean)
    .join("_");
  const filename = `study_raw_data${suffix ? `_${suffix}` : ""}.csv`;

  return new NextResponse(toCsvWithHeaders(rows, RAW_EXPORT_COLUMNS), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        `attachment; filename="${filename}"; ` +
        `filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
