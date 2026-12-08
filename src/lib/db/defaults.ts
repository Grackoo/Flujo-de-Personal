import {
  AttendanceRecord,
  AuditLogEntry,
  Employee,
  IncidentPermission,
  LftSettings,
  OvertimeRecord,
  PayrollAdjustment,
} from "@/types";

export const DEFAULT_LFT_SETTINGS: LftSettings = {
  id: "singleton",
  companyName: "La Ciénega",
  companyLocation: "Hidalgo, México",
  companyRfc: "LCI240101HGO",
  adminName: "Administrador General",
  adminPin: "1234",
  year: 2026,
  umaDiaria: 117.31,
  salarioMinimoGeneral: 315.04,
  jornadaMaxSemanal: 48,
  limiteHorasDoblesSemanal: 9,
  limiteHorasExtrasDiario: 4,
  primaDominicalPct: 25,
  toleranciaRetardoMin: 10,
  candadoAntiDuplicadoMin: 5,
  requirePhotoOnKiosk: false,
  officialHolidays: [
    "2026-01-01",
    "2026-02-02",
    "2026-03-16",
    "2026-05-01",
    "2026-09-16",
    "2026-11-16",
    "2026-12-25",
  ],
  usbScannerUrl: "ws://localhost:8765",
  storageMode: "local",
  updatedAt: new Date().toISOString(),
};

function formatDateOffset(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMondayOfCurrentWeek(today: Date): Date {
  const d = new Date(today);
  const day = d.getDay(); // 0=Dom, 1=Lun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function makeIso(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}:00`).toISOString();
}

export function createSeedData() {
  const now = new Date();
  const nowIso = now.toISOString();
  const monday = getMondayOfCurrentWeek(now);
  const todayStr = formatDateOffset(now, 0);

  const employees: Employee[] = [
    {
      id: "emp-001",
      employeeCode: "LC-001",
      fullName: "María Guadalupe Hernández Cruz",
      role: "Encargada de Selección de Nuez",
      department: "Selección y Limpieza",
      phone: "771-245-8910",
      pin: "1001",
      hireDate: "2024-03-15",
      dailySalary: 385.0,
      shiftType: "diurna",
      scheduledStart: "08:00",
      scheduledEnd: "17:00",
      mealMinutes: 60,
      restDayOfWeek: 0,
      payFrequency: "semanal",
      rfc: "HECM920514HGO",
      curp: "HECM920514MHGNRR01",
      nss: "45129208145",
      status: "activo",
      biometric: {
        enrolled: true,
        method: "simulador",
        templateHash: "FP-LC001-9F8A2C4E7B11",
        fingerLabel: "Índice Derecho",
        enrolledAt: "2026-01-10T09:00:00.000Z",
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "emp-002",
      employeeCode: "LC-002",
      fullName: "José Luis Martínez Bautista",
      role: "Operador de Quebradora",
      department: "Procesamiento",
      phone: "771-319-4421",
      pin: "1002",
      hireDate: "2023-10-02",
      dailySalary: 420.0,
      shiftType: "diurna",
      scheduledStart: "08:00",
      scheduledEnd: "17:00",
      mealMinutes: 60,
      restDayOfWeek: 0,
      payFrequency: "semanal",
      rfc: "MABL880921HGO",
      curp: "MABL880921HHGRTL04",
      nss: "45098817239",
      status: "activo",
      biometric: {
        enrolled: true,
        method: "simulador",
        templateHash: "FP-LC002-3D4E9A1C88F0",
        fingerLabel: "Pulgar Derecho",
        enrolledAt: "2026-01-10T09:15:00.000Z",
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "emp-003",
      employeeCode: "LC-003",
      fullName: "Rosa Elena Trejo Olvera",
      role: "Auxiliar de Empaque",
      department: "Empaque y Etiquetado",
      phone: "771-184-6502",
      pin: "1003",
      hireDate: "2025-02-10",
      dailySalary: 315.04,
      shiftType: "diurna",
      scheduledStart: "08:00",
      scheduledEnd: "17:00",
      mealMinutes: 60,
      restDayOfWeek: 0,
      payFrequency: "semanal",
      rfc: "TEOR971103HGO",
      curp: "TEOR971103MHGRLS09",
      nss: "45189734521",
      status: "activo",
      biometric: {
        enrolled: true,
        method: "simulador",
        templateHash: "FP-LC003-7C11AA05E22D",
        fingerLabel: "Índice Derecho",
        enrolledAt: "2026-01-11T08:30:00.000Z",
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "emp-004",
      employeeCode: "LC-004",
      fullName: "Carlos Alberto Ramírez Lugo",
      role: "Chofer de Reparto y Carga",
      department: "Logística",
      phone: "771-402-7733",
      pin: "1004",
      hireDate: "2024-06-01",
      dailySalary: 460.0,
      shiftType: "diurna",
      scheduledStart: "07:00",
      scheduledEnd: "16:00",
      mealMinutes: 60,
      restDayOfWeek: 0,
      payFrequency: "semanal",
      rfc: "RALC900419HGO",
      curp: "RALC900419HHGRML02",
      nss: "45119048219",
      status: "activo",
      biometric: {
        enrolled: true,
        method: "simulador",
        templateHash: "FP-LC004-A12B99C4D007",
        fingerLabel: "Índice Izquierdo",
        enrolledAt: "2026-01-11T08:45:00.000Z",
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "emp-005",
      employeeCode: "LC-005",
      fullName: "Fernando Morales Chávez",
      role: "Supervisor de Patio y Bodega",
      department: "Almacén",
      phone: "771-528-1904",
      pin: "1005",
      hireDate: "2023-05-20",
      dailySalary: 510.0,
      shiftType: "mixta",
      scheduledStart: "13:00",
      scheduledEnd: "21:30",
      mealMinutes: 60,
      restDayOfWeek: 0,
      payFrequency: "semanal",
      rfc: "MOCF850811HGO",
      curp: "MOCF850811HHGRHN06",
      nss: "45058519283",
      status: "activo",
      biometric: {
        enrolled: false,
        method: "simulador",
        templateHash: "",
        fingerLabel: "Pendiente",
        enrolledAt: "",
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const attendance: AttendanceRecord[] = [];
  const overtime: OvertimeRecord[] = [];
  const incidents: IncidentPermission[] = [];
  const adjustments: PayrollAdjustment[] = [];

  // Generar registros de lunes a hoy (máx hasta sábado) para que la demo tenga datos reales de la semana actual
  for (let i = 0; i < 6; i++) {
    const dStr = formatDateOffset(monday, i);
    if (dStr > todayStr) break;
    const isToday = dStr === todayStr;

    // Emp 1: puntual todos los días, ayer hizo 2h extras aprobadas
    attendance.push({
      id: `att-1-${i}-in`,
      employeeId: "emp-001",
      date: dStr,
      timestamp: makeIso(dStr, "07:56"),
      eventType: "entrada",
      method: "simulador",
      verifiedScore: 99,
      isLate: false,
      lateMinutes: 0,
      offlineCreated: false,
      synced: true,
    });
    if (!isToday) {
      attendance.push(
        {
          id: `att-1-${i}-mc`,
          employeeId: "emp-001",
          date: dStr,
          timestamp: makeIso(dStr, "13:00"),
          eventType: "salida_comida",
          method: "simulador",
          verifiedScore: 99,
          isLate: false,
          lateMinutes: 0,
          offlineCreated: false,
          synced: true,
        },
        {
          id: `att-1-${i}-mr`,
          employeeId: "emp-001",
          date: dStr,
          timestamp: makeIso(dStr, "14:00"),
          eventType: "regreso_comida",
          method: "simulador",
          verifiedScore: 98,
          isLate: false,
          lateMinutes: 0,
          offlineCreated: false,
          synced: true,
        },
        {
          id: `att-1-${i}-out`,
          employeeId: "emp-001",
          date: dStr,
          timestamp: makeIso(dStr, i === 0 ? "19:00" : "17:04"),
          eventType: "salida",
          method: "simulador",
          verifiedScore: 99,
          isLate: false,
          lateMinutes: 0,
          offlineCreated: false,
          synced: true,
        }
      );
      if (i === 0) {
        overtime.push({
          id: `ot-1-${i}`,
          employeeId: "emp-001",
          date: dStr,
          detectedMinutes: 120,
          approvedMinutes: 120,
          status: "aprobada",
          reason: "Cierre de lote de nuez pecanera para envío a Pachuca",
          reviewedBy: "Administrador General",
          reviewedAt: nowIso,
          createdAt: nowIso,
          synced: true,
        });
      }
    }

    // Emp 2: 1 retardo el lunes y horas extras pendientes de aprobar
    const emp2In = i === 0 ? "08:22" : "07:58";
    const emp2Late = i === 0;
    attendance.push({
      id: `att-2-${i}-in`,
      employeeId: "emp-002",
      date: dStr,
      timestamp: makeIso(dStr, emp2In),
      eventType: "entrada",
      method: "simulador",
      verifiedScore: 98,
      isLate: emp2Late,
      lateMinutes: emp2Late ? 22 : 0,
      offlineCreated: false,
      synced: true,
    });
    if (!isToday) {
      attendance.push({
        id: `att-2-${i}-out`,
        employeeId: "emp-002",
        date: dStr,
        timestamp: makeIso(dStr, i === 0 ? "19:30" : "17:05"),
        eventType: "salida",
        method: "simulador",
        verifiedScore: 97,
        isLate: false,
        lateMinutes: 0,
        offlineCreated: false,
        synced: true,
      });
      if (i === 0) {
        overtime.push({
          id: `ot-2-${i}`,
          employeeId: "emp-002",
          date: dStr,
          detectedMinutes: 150,
          approvedMinutes: 0,
          status: "pendiente",
          reason: "Mantenimiento y calibración de quebradora al cierre",
          createdAt: nowIso,
          synced: true,
        });
      }
    }

    // Emp 3 (Salario Mínimo 2026): permiso con goce si i === 1, resto normal
    if (i === 1 && !isToday) {
      incidents.push({
        id: `inc-3-${i}`,
        employeeId: "emp-003",
        date: dStr,
        type: "permiso_con_goce",
        reason: "Consulta médica familiar autorizada con comprobante",
        authorizedBy: "Administrador General",
        createdAt: nowIso,
        synced: true,
      });
    } else {
      attendance.push({
        id: `att-3-${i}-in`,
        employeeId: "emp-003",
        date: dStr,
        timestamp: makeIso(dStr, "07:55"),
        eventType: "entrada",
        method: "simulador",
        verifiedScore: 99,
        isLate: false,
        lateMinutes: 0,
        offlineCreated: false,
        synced: true,
      });
      if (!isToday) {
        attendance.push({
          id: `att-3-${i}-out`,
          employeeId: "emp-003",
          date: dStr,
          timestamp: makeIso(dStr, i === 0 ? "19:00" : "17:00"),
          eventType: "salida",
          method: "simulador",
          verifiedScore: 99,
          isLate: false,
          lateMinutes: 0,
          offlineCreated: false,
          synced: true,
        });
        if (i === 0) {
          overtime.push({
            id: `ot-3-${i}`,
            employeeId: "emp-003",
            date: dStr,
            detectedMinutes: 120,
            approvedMinutes: 120,
            status: "aprobada",
            reason: "Empaque urgente pedido semanal",
            reviewedBy: "Administrador General",
            reviewedAt: nowIso,
            createdAt: nowIso,
            synced: true,
          });
        }
      }
    }

    // Emp 4: Chofer - entra 07:00
    attendance.push({
      id: `att-4-${i}-in`,
      employeeId: "emp-004",
      date: dStr,
      timestamp: makeIso(dStr, "06:57"),
      eventType: "entrada",
      method: "simulador",
      verifiedScore: 97,
      isLate: false,
      lateMinutes: 0,
      offlineCreated: false,
      synced: true,
    });
    if (!isToday) {
      attendance.push({
        id: `att-4-${i}-out`,
        employeeId: "emp-004",
        date: dStr,
        timestamp: makeIso(dStr, "16:10"),
        eventType: "salida",
        method: "simulador",
        verifiedScore: 98,
        isLate: false,
        lateMinutes: 0,
        offlineCreated: false,
        synced: true,
      });
    }
  }

  // Si hoy es lunes y aún no hay días pasados en la semana, generar 1 hora extra pendiente de muestra ayer/hoy para que se vea el flujo
  if (overtime.length === 0) {
    overtime.push({
      id: "ot-demo-pending",
      employeeId: "emp-002",
      date: todayStr,
      detectedMinutes: 120,
      approvedMinutes: 0,
      status: "pendiente",
      reason: "Calibración de quebradora y limpieza de tolva",
      createdAt: nowIso,
      synced: true,
    });
  }

  adjustments.push(
    {
      id: "adj-001",
      employeeId: "emp-001",
      date: todayStr,
      kind: "bono",
      concept: "Bono de puntualidad y asistencia semanal",
      amount: 250,
      createdBy: "Administrador General",
      createdAt: nowIso,
      synced: true,
    },
    {
      id: "adj-002",
      employeeId: "emp-004",
      date: todayStr,
      kind: "adelanto",
      concept: "Vales / adelanto semanal autorizado",
      amount: 500,
      createdBy: "Administrador General",
      createdAt: nowIso,
      synced: true,
    }
  );

  const auditLogs: AuditLogEntry[] = [
    {
      id: "aud-001",
      timestamp: nowIso,
      actor: "Sistema",
      action: "Inicialización",
      entity: "configuracion",
      details:
        "Sistema La Ciénega iniciado en modo local offline-first con parámetros LFT México 2026 (UMA $117.31, SMG $315.04).",
    },
  ];

  return {
    employees,
    attendance,
    incidents,
    overtime,
    adjustments,
    auditLogs,
    settings: DEFAULT_LFT_SETTINGS,
  };
}
