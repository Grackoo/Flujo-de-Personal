"use client";

import React, { useMemo } from "react";
import {
  Fingerprint,
  Users,
  Clock,
  AlertCircle,
  ArrowRight,
  Calculator,
  ShieldCheck,
  CheckCircle2,
  UserCheck,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  calculatePayrollReport,
  formatDateLocal,
  getCurrentWeekRange,
} from "@/lib/payroll/lft2026";
import { formatMXN } from "@/lib/payroll/exporters";

export function DashboardView() {
  const {
    employees,
    attendance,
    incidents,
    overtime,
    adjustments,
    settings,
    setActiveTab,
    isOnline,
  } = useApp();

  const todayStr = formatDateLocal(new Date());
  const weekRange = useMemo(() => getCurrentWeekRange(), []);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo"),
    [employees]
  );

  const todayAttendance = useMemo(
    () =>
      attendance
        .filter((a) => a.date === todayStr)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [attendance, todayStr]
  );

  const presentTodayIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of todayAttendance) {
      if (r.eventType === "entrada") ids.add(r.employeeId);
    }
    return ids;
  }, [todayAttendance]);

  const currentlyInPlant = useMemo(() => {
    return activeEmployees.filter((emp) => {
      const empLogs = todayAttendance
        .filter((a) => a.employeeId === emp.id)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      if (empLogs.length === 0) return false;
      const last = empLogs[empLogs.length - 1];
      return last.eventType !== "salida";
    });
  }, [activeEmployees, todayAttendance]);

  const pendingOvertime = useMemo(
    () => overtime.filter((o) => o.status === "pendiente"),
    [overtime]
  );

  const unenrolledBiometrics = useMemo(
    () => activeEmployees.filter((e) => !e.biometric?.enrolled),
    [activeEmployees]
  );

  const enrolledFacesCount = useMemo(
    () => activeEmployees.filter((e) => Boolean(e.faceProfile?.enrolled)).length,
    [activeEmployees]
  );

  const weekPayroll = useMemo(
    () =>
      calculatePayrollReport({
        employees,
        attendance,
        incidents,
        overtime,
        adjustments,
        settings,
        periodStart: weekRange.start,
        periodEnd: weekRange.end,
      }),
    [employees, attendance, incidents, overtime, adjustments, settings, weekRange]
  );

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const lateTodayCount = todayAttendance.filter((a) => a.isLate).length;

  return (
    <div className="space-y-6">
      {/* Hero Banner de La Ciénega */}
      <section className="relative overflow-hidden rounded-3xl bg-[#1F140E] text-[#FAF6F0] p-6 sm:p-8 shadow-xl border border-[#3B281E]">
        <div className="absolute -right-12 -top-12 w-64 h-64 rounded-full bg-[#B35C1E]/20 blur-3xl pointer-events-none" />
        <div className="absolute right-24 -bottom-16 w-56 h-56 rounded-full bg-[#2F5D3A]/25 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-1.5 shadow-lg shrink-0 ring-2 ring-[#B35C1E]/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.jpg"
                alt="La Ciénega"
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#2F5D3A]/35 border border-[#4D8A5B]/40 text-[#A7E6B5] text-[11px] font-semibold mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Control Biométrico Antifraude · LFT México {settings.year}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Planta {settings.companyName}, {settings.companyLocation}
              </h2>
              <p className="text-sm text-[#D6C3B3] mt-1 max-w-xl">
                Supervisa entradas y salidas por huella dactilar en tiempo real, autoriza
                horas extras con control legal y genera la pre-nómina lista para tu Contador
                Público ({isOnline ? "Respaldo en línea disponible" : "Modo offline activo"}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-3 shrink-0">
            <button
              onClick={() => setActiveTab("kiosk")}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#B35C1E] hover:bg-[#9D4E17] text-white text-sm font-semibold shadow-lg shadow-[#B35C1E]/30 transition cursor-pointer"
            >
              <Fingerprint className="w-4 h-4" />
              Abrir Checador
            </button>
            <button
              onClick={() => setActiveTab("payroll")}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#2E2018] hover:bg-[#3A281E] border border-[#4D372A] text-[#F5E7DA] text-sm font-semibold transition cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              Pre-Nómina
            </button>
          </div>
        </div>
      </section>

      {/* Tarjetas KPI */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6DDD0] shadow-xs">
          <div className="flex items-center justify-between text-[#5C493C] mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">
              En Planta Hoy
            </span>
            <div className="p-2 rounded-xl bg-[#E7F1E9] text-[#2F5D3A]">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#231710]">
            {currentlyInPlant.length}
            <span className="text-base font-normal text-[#8A7668]">
              /{activeEmployees.length}
            </span>
          </div>
          <p className="text-xs text-[#5C493C] mt-1">
            {presentTodayIds.size} checaron entrada hoy
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6DDD0] shadow-xs">
          <div className="flex items-center justify-between text-[#5C493C] mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Extras por Aprobar
            </span>
            <div className="p-2 rounded-xl bg-[#F9EDE2] text-[#B35C1E]">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#B35C1E]">
            {pendingOvertime.length}
          </div>
          <button
            onClick={() => setActiveTab("attendance")}
            className="text-xs text-[#B35C1E] hover:underline font-medium mt-1 inline-flex items-center gap-1 cursor-pointer"
          >
            Revisar solicitudes <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6DDD0] shadow-xs">
          <div className="flex items-center justify-between text-[#5C493C] mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Huellas Activas
            </span>
            <div className="p-2 rounded-xl bg-[#F3ECE1] text-[#231710]">
              <Fingerprint className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#231710]">
            {activeEmployees.length - unenrolledBiometrics.length}
            <span className="text-base font-normal text-[#8A7668]">
              /{activeEmployees.length}
            </span>
          </div>
          <p className="text-xs text-[#5C493C] mt-1">
            {enrolledFacesCount} rostro(s) offline ·{" "}
            {unenrolledBiometrics.length === 0
              ? "Huellas 100%"
              : `${unenrolledBiometrics.length} huella(s) pend.`}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6DDD0] shadow-xs">
          <div className="flex items-center justify-between text-[#5C493C] mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Estimado Semanal
            </span>
            <div className="p-2 rounded-xl bg-[#E7F1E9] text-[#2F5D3A]">
              <Calculator className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#231710] truncate">
            {formatMXN(weekPayroll.totals.netPayable)}
          </div>
          <p className="text-xs text-[#5C493C] mt-1">
            Semana {weekRange.start.slice(5)} al {weekRange.end.slice(5)}
          </p>
        </div>
      </section>

      {/* Panel principal en dos columnas asimétricas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Columna izquierda: Actividad del checador hoy */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6DDD0] p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#231710]">
                Checadas de Hoy ({todayStr})
              </h3>
              <p className="text-xs text-[#5C493C]">
                Registro electrónico con verificación biométrica y hora exacta
              </p>
            </div>
            <button
              onClick={() => setActiveTab("attendance")}
              className="text-xs font-semibold text-[#B35C1E] hover:underline cursor-pointer"
            >
              Ver historial
            </button>
          </div>

          {todayAttendance.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF6F0] border border-dashed border-[#D2C4B2] p-8 text-center">
              <Fingerprint className="w-9 h-9 text-[#B35C1E] mx-auto mb-2 opacity-75" />
              <p className="text-sm font-medium text-[#231710]">
                Aún no hay checadas registradas el día de hoy
              </p>
              <p className="text-xs text-[#5C493C] mt-1 mb-4">
                Abre el Checador Biométrico para registrar entradas y salidas del personal.
              </p>
              <button
                onClick={() => setActiveTab("kiosk")}
                className="px-4 py-2 rounded-xl bg-[#1F140E] text-white text-xs font-semibold cursor-pointer"
              >
                Ir al Checador
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EFE7DC]">
              {todayAttendance.slice(0, 8).map((rec) => {
                const emp = empMap.get(rec.employeeId);
                const timeLabel = new Date(rec.timestamp).toLocaleTimeString("es-MX", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const badgeMap = {
                  entrada: "bg-[#E7F1E9] text-[#2F5D3A]",
                  salida_comida: "bg-[#F3ECE1] text-[#5C493C]",
                  regreso_comida: "bg-[#E7F1E9] text-[#2F5D3A]",
                  salida: "bg-[#F9EDE2] text-[#B35C1E]",
                };
                const labelMap = {
                  entrada: "Entrada",
                  salida_comida: "Salida comida",
                  regreso_comida: "Regreso comida",
                  salida: "Salida",
                };
                return (
                  <div
                    key={rec.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F3ECE1] text-[#231710] font-semibold text-xs flex items-center justify-center shrink-0">
                        {emp?.employeeCode || "EMP"}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#231710] truncate">
                          {emp?.fullName || "Empleado"}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C493C]">
                          <span>{emp?.role}</span>
                          <span>·</span>
                          <span className="uppercase font-medium">{rec.method}</span>
                          {rec.isLate && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FAEAE8] text-[#A63429] font-semibold">
                              Retardo +{rec.lateMinutes}m
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${badgeMap[rec.eventType]}`}
                      >
                        {labelMap[rec.eventType]}
                      </span>
                      <div className="font-mono-tabular text-xs font-semibold text-[#231710] mt-1">
                        {timeLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Columna derecha: Alertas administrativas y estatus antifraude */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 shadow-xs">
            <h3 className="font-display text-lg font-semibold text-[#231710] mb-3">
              Alertas de Control
            </h3>
            <div className="space-y-2.5">
              {pendingOvertime.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#F9EDE2] border border-[#EBCBB0] flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-[#B35C1E] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-[#6E350B]">
                      {pendingOvertime.length} registro(s) de horas extras sin autorizar
                    </p>
                    <p className="text-[11px] text-[#7D4B25] mt-0.5">
                      No se incluirán en el pago hasta que el administrador las apruebe.
                    </p>
                    <button
                      onClick={() => setActiveTab("attendance")}
                      className="mt-2 text-xs font-semibold text-[#B35C1E] underline cursor-pointer"
                    >
                      Aprobar o rechazar ahora
                    </button>
                  </div>
                </div>
              )}

              {unenrolledBiometrics.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FAF6F0] border border-[#E2D6C5] flex items-start gap-3">
                  <Fingerprint className="w-4 h-4 text-[#5C493C] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-[#231710]">
                      Personal pendiente de enrolar huella ({unenrolledBiometrics.length})
                    </p>
                    <p className="text-[11px] text-[#5C493C] mt-0.5">
                      {unenrolledBiometrics.map((e) => e.fullName.split(" ")[0]).join(", ")}
                    </p>
                    <button
                      onClick={() => setActiveTab("employees")}
                      className="mt-2 text-xs font-semibold text-[#2F5D3A] underline cursor-pointer"
                    >
                      Registrar huella ahora
                    </button>
                  </div>
                </div>
              )}

              {lateTodayCount > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FAEAE8] border border-[#EBC7C2] flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#A63429] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-[#7A221A]">
                      {lateTodayCount} retardo(s) registrado(s) hoy
                    </p>
                    <p className="text-[11px] text-[#8B362E] mt-0.5">
                      Tolerancia actual configurada: {settings.toleranciaRetardoMin} minutos.
                    </p>
                  </div>
                </div>
              )}

              {pendingOvertime.length === 0 &&
                unenrolledBiometrics.length === 0 &&
                lateTodayCount === 0 && (
                  <div className="p-4 rounded-xl bg-[#E7F1E9] border border-[#C6DEC9] flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#2F5D3A] shrink-0" />
                    <p className="text-xs font-medium text-[#1F4228]">
                      Todo en orden hoy: sin horas extras pendientes ni incidencias abiertas.
                    </p>
                  </div>
                )}
            </div>
          </div>

          {/* Resumen de Normativa LFT 2026 */}
          <div className="bg-[#F3ECE1] rounded-2xl border border-[#E2D6C5] p-5">
            <div className="flex items-center gap-2 text-[#231710] font-semibold text-sm mb-2">
              <Sparkles className="w-4 h-4 text-[#B35C1E]" />
              Parámetros Vigentes México {settings.year}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-white/80 rounded-xl p-2.5 border border-[#E6DDD0]">
                <span className="text-[#8A7668] block text-[10px] uppercase">UMA Diaria</span>
                <strong className="font-mono-tabular text-[#231710]">
                  {formatMXN(settings.umaDiaria)}
                </strong>
              </div>
              <div className="bg-white/80 rounded-xl p-2.5 border border-[#E6DDD0]">
                <span className="text-[#8A7668] block text-[10px] uppercase">Salario Mínimo</span>
                <strong className="font-mono-tabular text-[#231710]">
                  {formatMXN(settings.salarioMinimoGeneral)}
                </strong>
              </div>
              <div className="bg-white/80 rounded-xl p-2.5 border border-[#E6DDD0]">
                <span className="text-[#8A7668] block text-[10px] uppercase">Tope Dobles/Sem</span>
                <strong className="font-mono-tabular text-[#231710]">
                  {settings.limiteHorasDoblesSemanal} hrs (+100%)
                </strong>
              </div>
              <div className="bg-white/80 rounded-xl p-2.5 border border-[#E6DDD0]">
                <span className="text-[#8A7668] block text-[10px] uppercase">Prima Dominical</span>
                <strong className="font-mono-tabular text-[#231710]">
                  +{settings.primaDominicalPct}% (Art. 71)
                </strong>
              </div>
            </div>
            <button
              onClick={() => setActiveTab("employees")}
              className="mt-3 w-full py-2.5 rounded-xl bg-white hover:bg-[#FAF6F0] border border-[#D8CBB8] text-xs font-semibold text-[#231710] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Gestionar plantilla de La Ciénega
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
