import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

export async function GET() {
  try {
    const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
    const sql = await fs.readFile(schemaPath, "utf-8");
    return new NextResponse(sql, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'inline; filename="la-cienega-supabase-schema.sql"',
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Esquema SQL no encontrado." },
      { status: 404 }
    );
  }
}
