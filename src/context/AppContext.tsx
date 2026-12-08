"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AttendanceEventType,
  AttendanceRecord,
  AuditLogEntry,
  BiometricMethod,
  Employee,
  FullBackupSnapshot,
  IncidentPermission,
  LftSettings,
  OvertimeRecord,
  PayrollAdjustment,
} from "@/types";
import { DEFAULT_LFT_SETTINGS } from "@/lib/db/defaults";
import { generateId, IndexedDbStore } from "@/lib/db/indexeddb";
import {
  pullFromServerBackup,
  syncLocalToServerBackup,
} from "@/lib/db/repository";
import {
  calculateWorkedMinutes,
  formatDateLocal,
  getShiftHours,
  parseTimeToMinutes,
} from "@/lib/payroll/lft2026";

export type AppTab =
  | "dashboard"
  | "kiosk"
  | "employees"
  | "attendance"
  | "payroll"
  | "settings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
}

interface AppContextValue {
  ready: boolean;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  kioskLocked: boolean;
  setKioskLocked: (locked: boolean) => void;
  isOnline: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  canInstallPwa: boolean;
  installPwa: () => Promise<void>;
  // Data
  employees: Employee[];
  attendance: AttendanceRecord[];
  incidents: IncidentPermission[];
  overtime: OvertimeRecord[];
  adjustments: PayrollAdjustment[];
  auditLogs: AuditLogEntry[];
  settings: LftSettings;
  // Actions
  refreshAll: () => Promise<void>;
  saveEmployee: (emp: Employee) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  registerClockEvent: (params: {
    employee: Employee;
    eventType: AttendanceEventType;
    method: BiometricMethod;
    verifiedScore?: number;
    photoDataUrl?: string;
    notes?: string;
  }) => Promise<{ ok: boolean; message: string; record?: AttendanceRecord }>;
  deleteAttendance: (id: string) => Promise<void>;
  saveIncident: (inc: Omit<IncidentPermission, "id" | "createdAt" | "synced">) => Promise<void>;
  deleteIncident: (id: string) => Promise<void>;
  reviewOvertime: (
    id: string,
    status: "aprobada" | "rechazada",
    approvedMinutes: number,
    reason?: string
  ) => Promise<void>;
  addManualOvertime: (params: {
    employeeId: string;
    date: string;
    minutes: number;
    status: "pendiente" | "aprobada";
    reason: string;
  }) => Promise<void>;
  saveAdjustment: (
    adj: Omit<PayrollAdjustment, "id" | "createdAt" | "synced" | "createdBy">
  ) => Promise<void>;
  deleteAdjustment: (id: string) => Promise<void>;
  saveSettings: (s: LftSettings) => Promise<void>;
  syncNow: () => Promise<void>;
  restoreFromServer: () => Promise<void>;
  exportJsonBackup: () => Promise<void>;
  importJsonBackup: (snapshot: FullBackupSnapshot) => Promise<void>;
  clearDemoData: () => Promise<void>;
  restoreDemoData: () => Promise<void>;
  // Toasts
  toasts: ToastMessage[];
  notify: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [kioskLocked, setKioskLocked] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentPermission[]>([]);
  const [overtime, setOvertime] = useState<OvertimeRecord[]>([]);
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [settings, setSettings] = useState<LftSettings>(DEFAULT_LFT_SETTINGS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = generateId("toast");
    setToasts((prev) => [...prev.slice(-3), { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    const [emps, att, incs, ots, adjs, logs, cfg, syncCnt] = await Promise.all([
      IndexedDbStore.getEmployees(),
      IndexedDbStore.getAttendance(),
      IndexedDbStore.getIncidents(),
      IndexedDbStore.getOvertime(),
      IndexedDbStore.getAdjustments(),
      IndexedDbStore.getAuditLogs(),
      IndexedDbStore.getSettings(),
      IndexedDbStore.getPendingSyncCount(),
    ]);
    setEmployees(emps);
    setAttendance(att);
    setIncidents(incs);
    setOvertime(ots);
    setAdjustments(adjs);
    setAuditLogs(logs);
    setSettings(cfg);
    setPendingSyncCount(syncCnt);
  }, []);

  // Init DB + Service Worker + Online/Offline + PWA install prompt
  useEffect(() => {
    let mounted = true;

    async function boot() {
      try {
        await IndexedDbStore.init();
        if (mounted) {
          await refreshAll();
          setReady(true);
        }
      } catch (err) {
        console.error("Error inicializando IndexedDB:", err);
        if (mounted) setReady(true);
      }
    }

    boot();

    if (typeof window !== "undefined") {
      setIsOnline(navigator.onLine);

      const handleOnline = () => {
        setIsOnline(true);
        notify({
          type: "info",
          title: "Conexión restablecida",
          description: "Ya puedes sincronizar tu respaldo local con el servidor.",
        });
      };
      const handleOffline = () => {
        setIsOnline(false);
        notify({
          type: "warning",
          title: "Modo sin internet activo",
          description:
            "Todas las checadas y cambios se guardarán internamente en este dispositivo.",
        });
      };
      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        setInstallPrompt(e as BeforeInstallPromptEvent);
      };

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      window.addEventListener("beforeinstallprompt", handleBeforeInstall);

      // Register Service Worker for offline PWA support
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }

      return () => {
        mounted = false;
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }

    return () => {
      mounted = false;
    };
  }, [refreshAll, notify]);

  const installPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      notify({
        type: "success",
        title: "Aplicación instalada",
        description: "La Ciénega RH ya funciona como app independiente con soporte offline.",
      });
    }
    setInstallPrompt(null);
  }, [installPrompt, notify]);

  const saveEmployee = useCallback(
    async (emp: Employee) => {
      await IndexedDbStore.saveEmployee(emp, settings.adminName);
      await refreshAll();
      notify({
        type: "success",
        title: "Empleado guardado",
        description: `${emp.fullName} (${emp.employeeCode}) actualizado localmente.`,
      });
    },
    [refreshAll, settings.adminName, notify]
  );

  const deleteEmployee = useCallback(
    async (id: string) => {
      await IndexedDbStore.deleteEmployee(id, settings.adminName);
      await refreshAll();
      notify({
        type: "info",
        title: "Empleado eliminado",
        description: "El registro fue dado de baja y quedó en bitácora de auditoría.",
      });
    },
    [refreshAll, settings.adminName, notify]
  );

  const registerClockEvent = useCallback(
    async (params: {
      employee: Employee;
      eventType: AttendanceEventType;
      method: BiometricMethod;
      verifiedScore?: number;
      photoDataUrl?: string;
      notes?: string;
    }) => {
      const { employee, eventType, method, verifiedScore, photoDataUrl, notes } =
        params;
      const now = new Date();
      const today = formatDateLocal(now);

      // 1. Candado anti-duplicado (evita doble checada accidental en pocos minutos)
      const latestForEmp = attendance
        .filter((a) => a.employeeId === employee.id && a.date === today)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];

      if (latestForEmp) {
        const diffMin =
          (now.getTime() - new Date(latestForEmp.timestamp).getTime()) / 60000;
        if (
          latestForEmp.eventType === eventType &&
          diffMin < settings.candadoAntiDuplicadoMin
        ) {
          const msg = `Candado anti-duplicado: ${employee.fullName} ya registró "${eventType}" hace ${Math.max(
            1,
            Math.round(diffMin)
          )} min.`;
          notify({ type: "warning", title: "Checada duplicada bloqueada", description: msg });
          return { ok: false, message: msg };
        }
      }

      // 2. Cálculo automático de retardo en entrada
      let isLate = false;
      let lateMinutes = 0;
      if (eventType === "entrada") {
        const scheduledMins = parseTimeToMinutes(employee.scheduledStart);
        const actualMins = now.getHours() * 60 + now.getMinutes();
        const delta = actualMins - scheduledMins;
        if (delta > settings.toleranciaRetardoMin) {
          isLate = true;
          lateMinutes = delta;
        }
      }

      const record: AttendanceRecord = {
        id: generateId("att"),
        employeeId: employee.id,
        date: today,
        timestamp: now.toISOString(),
        eventType,
        method,
        verifiedScore: verifiedScore ?? 99,
        isLate,
        lateMinutes,
        photoDataUrl,
        deviceLabel:
          typeof navigator !== "undefined"
            ? navigator.userAgent.includes("Mobile")
              ? "Dispositivo Móvil"
              : "Terminal PC/Tablet"
            : "Terminal",
        offlineCreated: typeof navigator !== "undefined" ? !navigator.onLine : false,
        synced: false,
        notes,
      };

      await IndexedDbStore.addAttendance(record);

      // 3. Si es "salida", verificar automáticamente si generó tiempo extra (>= 15 min) y enviarlo a aprobación del Admin
      if (eventType === "salida") {
        const todayRecords = [
          ...attendance.filter((a) => a.employeeId === employee.id && a.date === today),
          record,
        ].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

        const entrada = todayRecords.find((r) => r.eventType === "entrada");
        const salidaComida = todayRecords.find((r) => r.eventType === "salida_comida");
        const regresoComida = todayRecords.find((r) => r.eventType === "regreso_comida");

        const workedMins = calculateWorkedMinutes(
          employee,
          entrada,
          salidaComida,
          regresoComida,
          record
        );
        const scheduledMins = getShiftHours(employee.shiftType) * 60;
        const extraMins = workedMins - scheduledMins;

        if (extraMins >= 15) {
          const existingOt = overtime.find(
            (o) => o.employeeId === employee.id && o.date === today
          );
          await IndexedDbStore.saveOvertime({
            id: existingOt?.id || generateId("ot"),
            employeeId: employee.id,
            date: today,
            detectedMinutes: extraMins,
            approvedMinutes: existingOt?.status === "aprobada" ? existingOt.approvedMinutes : 0,
            status: existingOt?.status || "pendiente",
            reason:
              existingOt?.reason ||
              "Tiempo extra detectado automáticamente por checador biométrico (requiere validación).",
            createdAt: existingOt?.createdAt || now.toISOString(),
            synced: false,
          });
        }
      }

      await refreshAll();
      return {
        ok: true,
        message: isLate
          ? `Entrada registrada con retardo de ${lateMinutes} min.`
          : "Asistencia registrada correctamente.",
        record,
      };
    },
    [attendance, overtime, settings, refreshAll, notify]
  );

  const deleteAttendance = useCallback(
    async (id: string) => {
      await IndexedDbStore.deleteAttendance(id, settings.adminName);
      await refreshAll();
      notify({ type: "info", title: "Registro de checada eliminado" });
    },
    [refreshAll, settings.adminName, notify]
  );

  const saveIncident = useCallback(
    async (inc: Omit<IncidentPermission, "id" | "createdAt" | "synced">) => {
      const full: IncidentPermission = {
        ...inc,
        id: generateId("inc"),
        createdAt: new Date().toISOString(),
        synced: false,
      };
      await IndexedDbStore.saveIncident(full);
      await refreshAll();
      notify({
        type: "success",
        title: "Incidencia registrada con auditoría",
        description: `Autorizada por ${full.authorizedBy}.`,
      });
    },
    [refreshAll, notify]
  );

  const deleteIncident = useCallback(
    async (id: string) => {
      await IndexedDbStore.deleteIncident(id, settings.adminName);
      await refreshAll();
      notify({ type: "info", title: "Incidencia eliminada" });
    },
    [refreshAll, settings.adminName, notify]
  );

  const reviewOvertime = useCallback(
    async (
      id: string,
      status: "aprobada" | "rechazada",
      approvedMinutes: number,
      reason?: string
    ) => {
      const target = overtime.find((o) => o.id === id);
      if (!target) return;
      await IndexedDbStore.saveOvertime(
        {
          ...target,
          status,
          approvedMinutes: status === "aprobada" ? approvedMinutes : 0,
          reason: reason ?? target.reason,
          reviewedBy: settings.adminName,
          reviewedAt: new Date().toISOString(),
          synced: false,
        },
        settings.adminName
      );
      await refreshAll();
      notify({
        type: status === "aprobada" ? "success" : "info",
        title:
          status === "aprobada"
            ? "Horas extras aprobadas para nómina"
            : "Horas extras rechazadas",
        description:
          status === "aprobada"
            ? `${(approvedMinutes / 60).toFixed(2)} h integradas al cálculo LFT 2026.`
            : "No se pagarán en la pre-nómina.",
      });
    },
    [overtime, settings.adminName, refreshAll, notify]
  );

  const addManualOvertime = useCallback(
    async (params: {
      employeeId: string;
      date: string;
      minutes: number;
      status: "pendiente" | "aprobada";
      reason: string;
    }) => {
      const nowIso = new Date().toISOString();
      await IndexedDbStore.saveOvertime(
        {
          id: generateId("ot"),
          employeeId: params.employeeId,
          date: params.date,
          detectedMinutes: params.minutes,
          approvedMinutes: params.status === "aprobada" ? params.minutes : 0,
          status: params.status,
          reason: params.reason,
          reviewedBy: params.status === "aprobada" ? settings.adminName : undefined,
          reviewedAt: params.status === "aprobada" ? nowIso : undefined,
          createdAt: nowIso,
          synced: false,
        },
        settings.adminName
      );
      await refreshAll();
      notify({
        type: "success",
        title: "Tiempo extra registrado",
        description: `${(params.minutes / 60).toFixed(2)} h (${params.status}).`,
      });
    },
    [settings.adminName, refreshAll, notify]
  );

  const saveAdjustment = useCallback(
    async (
      adj: Omit<PayrollAdjustment, "id" | "createdAt" | "synced" | "createdBy">
    ) => {
      await IndexedDbStore.saveAdjustment({
        ...adj,
        id: generateId("adj"),
        createdBy: settings.adminName,
        createdAt: new Date().toISOString(),
        synced: false,
      });
      await refreshAll();
      notify({
        type: "success",
        title: "Movimiento de nómina guardado",
        description: `${adj.concept} ($${adj.amount.toFixed(2)})`,
      });
    },
    [settings.adminName, refreshAll, notify]
  );

  const deleteAdjustment = useCallback(
    async (id: string) => {
      await IndexedDbStore.deleteAdjustment(id, settings.adminName);
      await refreshAll();
      notify({ type: "info", title: "Movimiento eliminado" });
    },
    [settings.adminName, refreshAll, notify]
  );

  const saveSettings = useCallback(
    async (s: LftSettings) => {
      await IndexedDbStore.saveSettings(s, s.adminName);
      await refreshAll();
      notify({
        type: "success",
        title: "Configuración LFT actualizada",
        description: "Los cálculos de nómina y reglas del checador se actualizaron al instante.",
      });
    },
    [refreshAll, notify]
  );

  const syncNow = useCallback(async () => {
    const res = await syncLocalToServerBackup();
    await refreshAll();
    if (res.ok) {
      setLastSyncedAt(res.syncedAt || new Date().toISOString());
      notify({
        type: "success",
        title: "Respaldo sincronizado",
        description: res.message,
      });
    } else {
      notify({
        type: "warning",
        title: "Sincronización pendiente",
        description: res.message,
      });
    }
  }, [refreshAll, notify]);

  const restoreFromServer = useCallback(async () => {
    const res = await pullFromServerBackup();
    if (res.ok && res.snapshot) {
      await IndexedDbStore.importSnapshot(res.snapshot, settings.adminName);
      await refreshAll();
      notify({
        type: "success",
        title: "Datos recuperados del servidor",
        description: res.message,
      });
    } else {
      notify({
        type: "warning",
        title: "Sin respaldo en servidor",
        description: res.message,
      });
    }
  }, [refreshAll, settings.adminName, notify]);

  const exportJsonBackup = useCallback(async () => {
    const snapshot = await IndexedDbStore.exportSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LaCienega_Respaldo_${formatDateLocal(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify({
      type: "success",
      title: "Respaldo JSON descargado",
      description: "Guárdalo como copia de seguridad o para importar en otro dispositivo.",
    });
  }, [notify]);

  const importJsonBackup = useCallback(
    async (snapshot: FullBackupSnapshot) => {
      await IndexedDbStore.importSnapshot(snapshot, settings.adminName);
      await refreshAll();
      notify({
        type: "success",
        title: "Respaldo restaurado",
        description: `Se cargaron ${snapshot.employees.length} empleados correctamente.`,
      });
    },
    [refreshAll, settings.adminName, notify]
  );

  const clearDemoData = useCallback(async () => {
    await IndexedDbStore.clearAllDataClean(settings.adminName);
    await refreshAll();
    notify({
      type: "info",
      title: "Base limpia lista para producción",
      description: "Se eliminaron los datos de ejemplo de La Ciénega.",
    });
  }, [refreshAll, settings.adminName, notify]);

  const restoreDemoData = useCallback(async () => {
    await IndexedDbStore.restoreDemoData();
    await refreshAll();
    notify({
      type: "success",
      title: "Datos de demostración restaurados",
      description: "Se cargaron los 5 empleados y la semana de prueba de La Ciénega.",
    });
  }, [refreshAll, notify]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      activeTab,
      setActiveTab,
      kioskLocked,
      setKioskLocked,
      isOnline,
      pendingSyncCount,
      lastSyncedAt,
      canInstallPwa: Boolean(installPrompt),
      installPwa,
      employees,
      attendance,
      incidents,
      overtime,
      adjustments,
      auditLogs,
      settings,
      refreshAll,
      saveEmployee,
      deleteEmployee,
      registerClockEvent,
      deleteAttendance,
      saveIncident,
      deleteIncident,
      reviewOvertime,
      addManualOvertime,
      saveAdjustment,
      deleteAdjustment,
      saveSettings,
      syncNow,
      restoreFromServer,
      exportJsonBackup,
      importJsonBackup,
      clearDemoData,
      restoreDemoData,
      toasts,
      notify,
      dismissToast,
    }),
    [
      ready,
      activeTab,
      kioskLocked,
      isOnline,
      pendingSyncCount,
      lastSyncedAt,
      installPrompt,
      installPwa,
      employees,
      attendance,
      incidents,
      overtime,
      adjustments,
      auditLogs,
      settings,
      refreshAll,
      saveEmployee,
      deleteEmployee,
      registerClockEvent,
      deleteAttendance,
      saveIncident,
      deleteIncident,
      reviewOvertime,
      addManualOvertime,
      saveAdjustment,
      deleteAdjustment,
      saveSettings,
      syncNow,
      restoreFromServer,
      exportJsonBackup,
      importJsonBackup,
      clearDemoData,
      restoreDemoData,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp debe usarse dentro de AppProvider");
  return ctx;
}
