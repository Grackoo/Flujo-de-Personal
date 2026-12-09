export type ShiftType = "diurna" | "nocturna" | "mixta";
export type PayFrequency = "semanal" | "quincenal";
export type EmployeeStatus = "activo" | "inactivo";

export type BiometricMethod =
  | "webauthn"
  | "simulador"
  | "usb_lector"
  | "facial"
  | "pin";

export interface FaceProfile {
  enrolled: boolean;
  descriptor: number[]; // Vector biométrico 128-D (almacenado localmente y listo para Supabase)
  samplesCount: number;
  thumbnailDataUrl?: string;
  enrolledAt: string;
}

export interface BiometricProfile {
  enrolled: boolean;
  method: BiometricMethod;
  credentialId?: string;
  templateHash: string; // Huella encriptada/hash único para identificación
  fingerLabel: string; // ej. "Índice Derecho"
  enrolledAt: string;
}

export interface Employee {
  id: string;
  employeeCode: string; // ej. "LC-001"
  fullName: string;
  role: string; // Cargo / puesto
  department: string; // Área en La Ciénega (Selección, Quebrado, Empaque, Logística, Admin)
  phone: string;
  pin: string; // 4 dígitos de respaldo
  hireDate: string; // YYYY-MM-DD
  dailySalary: number; // Salario diario MXN
  shiftType: ShiftType;
  scheduledStart: string; // "08:00"
  scheduledEnd: string; // "17:00"
  mealMinutes: number; // 60 min por defecto
  restDayOfWeek: number; // 0 = Domingo ... 6 = Sábado
  payFrequency: PayFrequency;
  // Datos fiscales para el Contador Público
  rfc?: string;
  curp?: string;
  nss?: string;
  status: EmployeeStatus;
  biometric?: BiometricProfile;
  faceProfile?: FaceProfile;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceEventType =
  | "entrada"
  | "salida_comida"
  | "regreso_comida"
  | "salida";

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD (fecha laboral local)
  timestamp: string; // ISO string
  eventType: AttendanceEventType;
  method: BiometricMethod;
  verifiedScore?: number; // % coincidencia biométrica (95-100%)
  isLate: boolean;
  lateMinutes: number;
  photoDataUrl?: string; // Evidencia fotográfica opcional (base64 comprimido)
  deviceLabel?: string;
  offlineCreated: boolean;
  synced: boolean;
  notes?: string;
}

export type IncidentType =
  | "permiso_con_goce"
  | "permiso_sin_goce"
  | "falta_injustificada"
  | "incapacidad_imss"
  | "vacaciones";

export interface IncidentPermission {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  type: IncidentType;
  reason: string;
  authorizedBy: string; // Nombre del administrador que autorizó (auditoría)
  folioImss?: string;
  createdAt: string;
  synced: boolean;
}

export type OvertimeStatus = "pendiente" | "aprobada" | "rechazada";

export interface OvertimeRecord {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  detectedMinutes: number; // Minutos extra detectados automáticamente por el checador
  approvedMinutes: number; // Minutos efectivamente aprobados por el admin
  status: OvertimeStatus;
  reason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  synced: boolean;
}

export type AdjustmentKind = "bono" | "adelanto" | "descuento";

export interface PayrollAdjustment {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  kind: AdjustmentKind;
  concept: string; // ej. "Bono puntualidad", "Adelanto de semana", "Préstamo personal"
  amount: number; // Siempre positivo; signo depende de kind
  createdBy: string;
  createdAt: string;
  synced: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  entity: "empleado" | "asistencia" | "permiso" | "hora_extra" | "nomina" | "configuracion" | "respaldo";
  details: string;
}

export interface LftSettings {
  id: "singleton";
  companyName: string;
  companyLocation: string;
  companyRfc: string;
  adminName: string;
  adminPin: string;
  // Parámetros vigentes México 2026 (editables año con año)
  year: number;
  umaDiaria: number; // $117.31 MXN (2026)
  salarioMinimoGeneral: number; // $315.04 MXN (2026 Hidalgo)
  jornadaMaxSemanal: number; // 48 h en 2026 (transición gradual 46/44/42/40)
  limiteHorasDoblesSemanal: number; // 9 h (Arts. 66-68 LFT)
  limiteHorasExtrasDiario: number; // 3-4 h diarias (alerta legal)
  primaDominicalPct: number; // 25% (Art. 71 LFT)
  toleranciaRetardoMin: number; // 10 min por defecto
  candadoAntiDuplicadoMin: number; // 5 min entre checadas
  requirePhotoOnKiosk: boolean;
  officialHolidays: string[]; // Lista YYYY-MM-DD de días festivos Art. 74 LFT
  usbScannerUrl: string;
  storageMode: "local" | "supabase";
  updatedAt: string;
}

export interface SyncQueueItem {
  id: string;
  table: string;
  operation: "upsert" | "delete";
  recordId: string;
  timestamp: string;
}

export interface FullBackupSnapshot {
  version: string;
  exportedAt: string;
  source: "local-indexeddb" | "server-file";
  employees: Employee[];
  attendance: AttendanceRecord[];
  incidents: IncidentPermission[];
  overtime: OvertimeRecord[];
  adjustments: PayrollAdjustment[];
  auditLogs: AuditLogEntry[];
  settings: LftSettings;
}

export interface DailyAttendanceSummary {
  date: string;
  employeeId: string;
  entrada?: AttendanceRecord;
  salidaComida?: AttendanceRecord;
  regresoComida?: AttendanceRecord;
  salida?: AttendanceRecord;
  workedMinutes: number;
  scheduledMinutes: number;
  extraMinutes: number;
  isLate: boolean;
  lateMinutes: number;
  isSunday: boolean;
  isHoliday: boolean;
  isRestDay: boolean;
  incident?: IncidentPermission;
  overtimeRecord?: OvertimeRecord;
}

export interface EmployeePayrollLine {
  employee: Employee;
  periodStart: string;
  periodEnd: string;
  shiftHoursPerDay: number;
  hourlyRate: number;
  daysInPeriod: number;
  daysWorked: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  unjustifiedAbsences: number;
  incapacityDays: number;
  lateCount: number;
  totalLateMinutes: number;
  regularWorkedHours: number;
  // Percepciones LFT
  baseSalaryPay: number;
  seventhDayPay: number; // Art. 69 y 72 LFT proporcional
  sundayDaysWorked: number;
  sundayPremiumPay: number; // Prima dominical +25% Art. 71
  holidayDaysWorked: number;
  holidayExtraPay: number; // Pago doble adicional Art. 75 (total triple)
  // Horas extras (solo aprobadas entran a pago; pendientes se muestran en alerta)
  pendingOvertimeHours: number;
  approvedOvertimeHours: number;
  doubleOvertimeHours: number; // Hasta 9h/semana
  tripleOvertimeHours: number; // Excedente de 9h/semana
  doubleOvertimePay: number; // +100% (x2)
  tripleOvertimePay: number; // +200% (x3)
  // Desglose Fiscal para Contador Público (ISR Art. 93 frac. I y LSS)
  isMinimumWageWorker: boolean;
  doubleOvertimeExemptIsr: number; // 50% tope 5 UMAs/sem o 100% si gana SMG
  doubleOvertimeTaxableIsr: number;
  tripleOvertimeTaxableIsr: number; // 100% gravadas
  imssSbcIntegrationAlert: boolean; // True si hay horas triples o excedente legal
  // Ajustes
  bonusesTotal: number;
  advancesTotal: number;
  otherDeductionsTotal: number;
  // Totales
  grossTotal: number; // Total percepciones brutas
  netPayable: number; // Total neto interno a entregar (antes de retenciones definitivas CFDI)
  alerts: string[];
  dailyBreakdown: DailyAttendanceSummary[];
}

export interface PayrollReport {
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  settings: LftSettings;
  lines: EmployeePayrollLine[];
  totals: {
    employeesCount: number;
    baseAndSeventhDay: number;
    overtimeDoublePay: number;
    overtimeTriplePay: number;
    sundayAndHolidayPay: number;
    bonuses: number;
    deductionsAndAdvances: number;
    grossPayroll: number;
    netPayable: number;
    totalPendingOvertimeHours: number;
    totalExemptIsrOvertime: number;
    totalTaxableIsrOvertime: number;
  };
}
