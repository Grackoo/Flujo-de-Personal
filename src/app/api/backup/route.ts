import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const BACKUP_FILE = path.join(DATA_DIR, "la-cienega-backup.json");

export async function GET() {
  try {
    const raw = await fs.readFile(BACKUP_FILE, "utf-8");
    const snapshot = JSON.parse(raw);
    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Aún no existe un respaldo guardado en el servidor local." },
      { status: 404 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || !Array.isArray(body.employees)) {
      return NextResponse.json(
        { ok: false, message: "Formato de respaldo inválido." },
        { status: 400 }
      );
    }

    await fs.mkdir(DATA_DIR, { recursive: true });
    const payload = {
      ...body,
      source: "server-file",
      serverSavedAt: new Date().toISOString(),
    };
    await fs.writeFile(BACKUP_FILE, JSON.stringify(payload, null, 2), "utf-8");

    return NextResponse.json({
      ok: true,
      savedAt: payload.serverSavedAt,
      employeesCount: body.employees.length,
      attendanceCount: Array.isArray(body.attendance) ? body.attendance.length : 0,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo escribir el archivo de respaldo local.",
        error: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
