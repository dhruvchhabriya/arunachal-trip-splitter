import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

const REQUIRED_TABLES = [
  "trips",
  "participants",
  "expenses",
  "expense_items",
  "expense_item_shares",
  "expense_shares",
  "settlements",
];

export async function GET() {
  if (!process.env.DATABASE_URL || process.env.DATABASE_URL.trim() === "") {
    return NextResponse.json(
      {
        ok: false,
        step: "milestone-3",
        runtime: "nodejs",
        database: "postgresql",
        schemaReady: false,
        error: "Database is not configured.",
      },
      { status: 503 }
    );
  }

  try {
    await query("SELECT 1 AS alive");

    const { rows } = await query(
      `
        SELECT
          table_name,
          to_regclass('public.' || table_name) IS NOT NULL AS exists
        FROM unnest($1::text[]) AS table_name;
      `,
      [REQUIRED_TABLES]
    );

    const missingTables = rows
      .filter((row) => !row.exists)
      .map((row) => row.table_name);

    if (missingTables.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          step: "milestone-3",
          runtime: "nodejs",
          database: "postgresql",
          schemaReady: false,
          missingTables,
          error: "Database schema migrations have not been applied.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      step: "milestone-3",
      runtime: "nodejs",
      database: "postgresql",
      schemaReady: true,
    });
  } catch (error) {
    console.error("[health] PostgreSQL check failed:", error?.code || "UNKNOWN");

    return NextResponse.json(
      {
        ok: false,
        step: "milestone-3",
        runtime: "nodejs",
        database: "postgresql",
        schemaReady: false,
        error: "Database connection unavailable.",
      },
      { status: 503 }
    );
  }
}
