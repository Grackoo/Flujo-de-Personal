import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  AttendanceRecord,
  AuditLogEntry,
  Employee,
  FullBackupSnapshot,
  IncidentPermission,
  LftSettings,
  OvertimeRecord,
  PayrollAdjustment,
  SyncQueueItem,
} from "@/types";
import { createSeedData, DEFAULT_LFT_SETTINGS } from "./defaults";

interface LaCienegaDB extends DBSchema {
  employees: {
    key: string;
    value: Employee;
    indexes: { "by-code": string; "by-status": string };
  };
  attendance: {
    key: string;
    value: AttendanceRecord;
    indexes: { "by-employee": string; "by-date": string };
  };
  incidents: {
    key: string;
    value: IncidentPermission;
    indexes: { "by-employee": string; "by-date": string };
  };
  overtime: {
    key: string;
    value: OvertimeRecord;
    indexes: { "by-employee": string; "by-date": string; "by-status": string };
  };
  adjustments: {
    key: string;
    value: PayrollAdjustment;
    indexes: { "by-employee": string; "by-date": string };
  };
  auditLogs: {
    key: string;
    value: AuditLogEntry;
  };
  settings: {
    key: string;
    value: LftSettings;
  };
  syncQueue: {
    key: string;
    value: SyncQueueItem;
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
}

const DB_NAME = "la-cienega-rh-db";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LaCienegaDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<LaCienegaDB>> {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB solo está disponible en el navegador.");
  }
  if (!dbPromise) {
    dbPromise = openDB<LaCienegaDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("employees")) {
          const emp = db.createObjectStore("employees", { keyPath: "id" });
          emp.createIndex("by-code", "employeeCode", { unique: true });
          emp.createIndex("by-status", "status");
        }
        if (!db.objectStoreNames.contains("attendance")) {
          const att = db.createObjectStore("attendance", { keyPath: "id" });
          att.createIndex("by-employee", "employeeId");
          att.createIndex("by-date", "date");
        }
        if (!db.objectStoreNames.contains("incidents")) {
          const inc = db.createObjectStore("incidents", { keyPath: "id" });
          inc.createIndex("by-employee", "employeeId");
          inc.createIndex("by-date", "date");
        }
        if (!db.objectStoreNames.contains("overtime")) {
          const ot = db.createObjectStore("overtime", { keyPath: "id" });
          ot.createIndex("by-employee", "employeeId");
          ot.createIndex("by-date", "date");
          ot.createIndex("by-status", "status");
        }
        if (!db.objectStoreNames.contains("adjustments")) {
          const adj = db.createObjectStore("adjustments", { keyPath: "id" });
          adj.createIndex("by-employee", "employeeId");
          adj.createIndex("by-date", "date");
        }
        if (!db.objectStoreNames.contains("auditLogs")) {
          db.createObjectStore("auditLogs", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("syncQueue")) {
          db.createObjectStore("syncQueue", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function enqueueSync(
  db: IDBPDatabase<LaCienegaDB>,
  table: string,
  operation: "upsert" | "delete",
  recordId: string
) {
  await db.put("syncQueue", {
    id: generateId("sync"),
    table,
    operation,
    recordId,
    timestamp: new Date().toISOString(),
  });
}

export async function ensureSeeded(): Promise<void> {
  const db = await getDb();
  const initialized = await db.get("meta", "seeded_v1");
  if (initialized) return;

  const seed = createSeedData();
  const tx = db.transaction(
    [
      "employees",
      "attendance",
      "incidents",
      "overtime",
      "adjustments",
      "auditLogs",
      "settings",
      "meta",
    ],
    "readwrite"
  );

  for (const e of seed.employees) await tx.objectStore("employees").put(e);
  for (const a of seed.attendance) await tx.objectStore("attendance").put(a);
  for (const i of seed.incidents) await tx.objectStore("incidents").put(i);
  for (const o of seed.overtime) await tx.objectStore("overtime").put(o);
  for (const adj of seed.adjustments) await tx.objectStore("adjustments").put(adj);
  for (const log of seed.auditLogs) await tx.objectStore("auditLogs").put(log);
  await tx.objectStore("settings").put(seed.settings);
  await tx.objectStore("meta").put({ key: "seeded_v1", value: new Date().toISOString() });
  await tx.done;
}

export const IndexedDbStore = {
  async init(): Promise<void> {
    await ensureSeeded();
  },

  // Employees
  async getEmployees(): Promise<Employee[]> {
    const db = await getDb();
    const list = await db.getAll("employees");
    return list.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  },

  async saveEmployee(employee: Employee, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const existing = await db.get("employees", employee.id);
    await db.put("employees", { ...employee, updatedAt: new Date().toISOString() });
    await enqueueSync(db, "employees", "upsert", employee.id);
    await this.addAuditLog({
      actor,
      action: existing ? "Actualización de empleado" : "Alta de empleado",
      entity: "empleado",
      details: `${employee.employeeCode} · ${employee.fullName} (${employee.role}) · Salario diario $${employee.dailySalary.toFixed(2)}`,
    });
  },

  async deleteEmployee(id: string, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const existing = await db.get("employees", id);
    await db.delete("employees", id);
    await enqueueSync(db, "employees", "delete", id);
    if (existing) {
      await this.addAuditLog({
        actor,
        action: "Baja definitiva de empleado",
        entity: "empleado",
        details: `Se eliminó ${existing.employeeCode} · ${existing.fullName}`,
      });
    }
  },

  // Attendance
  async getAttendance(): Promise<AttendanceRecord[]> {
    const db = await getDb();
    const list = await db.getAll("attendance");
    return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },

  async addAttendance(record: AttendanceRecord): Promise<void> {
    const db = await getDb();
    await db.put("attendance", record);
    await enqueueSync(db, "attendance", "upsert", record.id);
  },

  async deleteAttendance(id: string, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const existing = await db.get("attendance", id);
    await db.delete("attendance", id);
    await enqueueSync(db, "attendance", "delete", id);
    if (existing) {
      await this.addAuditLog({
        actor,
        action: "Eliminación manual de checada",
        entity: "asistencia",
        details: `Checada ${existing.eventType} del ${existing.date} (${existing.employeeId}) eliminada.`,
      });
    }
  },

  // Incidents / Permissions
  async getIncidents(): Promise<IncidentPermission[]> {
    const db = await getDb();
    const list = await db.getAll("incidents");
    return list.sort((a, b) => b.date.localeCompare(a.date));
  },

  async saveIncident(incident: IncidentPermission): Promise<void> {
    const db = await getDb();
    await db.put("incidents", incident);
    await enqueueSync(db, "incidents", "upsert", incident.id);
    await this.addAuditLog({
      actor: incident.authorizedBy,
      action: `Registro de incidencia (${incident.type})`,
      entity: "permiso",
      details: `Fecha ${incident.date} · Motivo: ${incident.reason}`,
    });
  },

  async deleteIncident(id: string, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const existing = await db.get("incidents", id);
    await db.delete("incidents", id);
    await enqueueSync(db, "incidents", "delete", id);
    if (existing) {
      await this.addAuditLog({
        actor,
        action: "Eliminación de incidencia",
        entity: "permiso",
        details: `Se revocó ${existing.type} del ${existing.date}`,
      });
    }
  },

  // Overtime
  async getOvertime(): Promise<OvertimeRecord[]> {
    const db = await getDb();
    const list = await db.getAll("overtime");
    return list.sort((a, b) => b.date.localeCompare(a.date));
  },

  async saveOvertime(record: OvertimeRecord, actor?: string): Promise<void> {
    const db = await getDb();
    await db.put("overtime", record);
    await enqueueSync(db, "overtime", "upsert", record.id);
    if (actor) {
      await this.addAuditLog({
        actor,
        action: `Horas extras ${record.status}`,
        entity: "hora_extra",
        details: `Fecha ${record.date} · Detectadas: ${(record.detectedMinutes / 60).toFixed(2)}h · Aprobadas: ${(record.approvedMinutes / 60).toFixed(2)}h · ${record.reason || "Sin comentario"}`,
      });
    }
  },

  async deleteOvertime(id: string): Promise<void> {
    const db = await getDb();
    await db.delete("overtime", id);
    await enqueueSync(db, "overtime", "delete", id);
  },

  // Payroll Adjustments (bonuses / loans / deductions)
  async getAdjustments(): Promise<PayrollAdjustment[]> {
    const db = await getDb();
    const list = await db.getAll("adjustments");
    return list.sort((a, b) => b.date.localeCompare(a.date));
  },

  async saveAdjustment(adj: PayrollAdjustment): Promise<void> {
    const db = await getDb();
    await db.put("adjustments", adj);
    await enqueueSync(db, "adjustments", "upsert", adj.id);
    await this.addAuditLog({
      actor: adj.createdBy,
      action: `Ajuste de nómina (${adj.kind})`,
      entity: "nomina",
      details: `${adj.concept} por $${adj.amount.toFixed(2)} (${adj.date})`,
    });
  },

  async deleteAdjustment(id: string, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const existing = await db.get("adjustments", id);
    await db.delete("adjustments", id);
    await enqueueSync(db, "adjustments", "delete", id);
    if (existing) {
      await this.addAuditLog({
        actor,
        action: "Eliminación de ajuste de nómina",
        entity: "nomina",
        details: `${existing.kind}: ${existing.concept} ($${existing.amount.toFixed(2)})`,
      });
    }
  },

  // Audit Logs
  async getAuditLogs(): Promise<AuditLogEntry[]> {
    const db = await getDb();
    const list = await db.getAll("auditLogs");
    return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 200);
  },

  async addAuditLog(entry: Omit<AuditLogEntry, "id" | "timestamp">): Promise<void> {
    const db = await getDb();
    await db.put("auditLogs", {
      id: generateId("aud"),
      timestamp: new Date().toISOString(),
      ...entry,
    });
  },

  // Settings
  async getSettings(): Promise<LftSettings> {
    const db = await getDb();
    const s = await db.get("settings", "singleton");
    return s || DEFAULT_LFT_SETTINGS;
  },

  async saveSettings(settings: LftSettings, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    await db.put("settings", {
      ...settings,
      id: "singleton",
      updatedAt: new Date().toISOString(),
    });
    await enqueueSync(db, "settings", "upsert", "singleton");
    await this.addAuditLog({
      actor,
      action: "Actualización de parámetros LFT/Sistema",
      entity: "configuracion",
      details: `UMA $${settings.umaDiaria} · SMG $${settings.salarioMinimoGeneral} · Jornada ${settings.jornadaMaxSemanal}h · Dobles máx ${settings.limiteHorasDoblesSemanal}h`,
    });
  },

  // Sync Queue
  async getPendingSyncCount(): Promise<number> {
    const db = await getDb();
    return db.count("syncQueue");
  },

  async clearSyncQueue(): Promise<void> {
    const db = await getDb();
    await db.clear("syncQueue");
  },

  // Full Backup Export / Import / Reset
  async exportSnapshot(): Promise<FullBackupSnapshot> {
    const [employees, attendance, incidents, overtime, adjustments, auditLogs, settings] =
      await Promise.all([
        this.getEmployees(),
        this.getAttendance(),
        this.getIncidents(),
        this.getOvertime(),
        this.getAdjustments(),
        this.getAuditLogs(),
        this.getSettings(),
      ]);

    return {
      version: "1.0.0",
      exportedAt: new Date().toISOString(),
      source: "local-indexeddb",
      employees,
      attendance,
      incidents,
      overtime,
      adjustments,
      auditLogs,
      settings,
    };
  },

  async importSnapshot(snapshot: FullBackupSnapshot, actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(
      [
        "employees",
        "attendance",
        "incidents",
        "overtime",
        "adjustments",
        "auditLogs",
        "settings",
        "meta",
      ],
      "readwrite"
    );

    await Promise.all([
      tx.objectStore("employees").clear(),
      tx.objectStore("attendance").clear(),
      tx.objectStore("incidents").clear(),
      tx.objectStore("overtime").clear(),
      tx.objectStore("adjustments").clear(),
      tx.objectStore("auditLogs").clear(),
    ]);

    for (const e of snapshot.employees || []) await tx.objectStore("employees").put(e);
    for (const a of snapshot.attendance || []) await tx.objectStore("attendance").put(a);
    for (const i of snapshot.incidents || []) await tx.objectStore("incidents").put(i);
    for (const o of snapshot.overtime || []) await tx.objectStore("overtime").put(o);
    for (const adj of snapshot.adjustments || []) await tx.objectStore("adjustments").put(adj);
    for (const log of snapshot.auditLogs || []) await tx.objectStore("auditLogs").put(log);
    if (snapshot.settings) {
      await tx.objectStore("settings").put({ ...snapshot.settings, id: "singleton" });
    }
    await tx.objectStore("meta").put({ key: "seeded_v1", value: new Date().toISOString() });
    await tx.done;

    await this.addAuditLog({
      actor,
      action: "Restauración de respaldo",
      entity: "respaldo",
      details: `Se importaron ${snapshot.employees?.length || 0} empleados y ${snapshot.attendance?.length || 0} checadas.`,
    });
  },

  async clearAllDataClean(actor = "Administrador"): Promise<void> {
    const db = await getDb();
    const currentSettings = await this.getSettings();
    const tx = db.transaction(
      [
        "employees",
        "attendance",
        "incidents",
        "overtime",
        "adjustments",
        "auditLogs",
        "syncQueue",
        "settings",
        "meta",
      ],
      "readwrite"
    );
    await Promise.all([
      tx.objectStore("employees").clear(),
      tx.objectStore("attendance").clear(),
      tx.objectStore("incidents").clear(),
      tx.objectStore("overtime").clear(),
      tx.objectStore("adjustments").clear(),
      tx.objectStore("auditLogs").clear(),
      tx.objectStore("syncQueue").clear(),
    ]);
    await tx.objectStore("settings").put(currentSettings);
    await tx.objectStore("meta").put({ key: "seeded_v1", value: "clean-" + new Date().toISOString() });
    await tx.done;

    await this.addAuditLog({
      actor,
      action: "Limpieza de datos de prueba",
      entity: "configuracion",
      details: "Base local vaciada para iniciar operación real de La Ciénega.",
    });
  },

  async restoreDemoData(): Promise<void> {
    const db = await getDb();
    await db.delete("meta", "seeded_v1");
    await this.clearAllDataClean("Sistema");
    await db.delete("meta", "seeded_v1");
    await ensureSeeded();
  },
};
