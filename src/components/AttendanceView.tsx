"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileWarning,
  ShieldAlert,
  Plus,
  Trash2,
  ClipboardList,
  History,
  Camera,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { IncidentType } from "@/types";
import { formatDateLocal } from "@/lib/payroll/lft2026";

type SubSection = "overtime" | "incidents" | "logs" | "audit";

const INCIDENT_TYPES: { value: IncidentType; label: string; payNote: string }[] = [
  { value: "permiso_con_goce", label: "Permiso con goce de sueldo", payNote: "Se paga completo" },
  { value: "permiso_sin_goce", label: "Permiso sin goce de sueldo", payNote: "Descuenta día + prop. 7° día" },
  { value: "falta_injustificada", label: "Falta injustificada", payNote: "Descuenta día + prop. 7° día" },
  { value: "incapacidad_imss", label: "Incapacidad IMSS", payNote: "Requiere folio IMSS" },
  { value: "vacaciones", label: "Vacaciones", payNote: "Con goce de sueldo" },
];

export function AttendanceView() {
  const {
    employees,
    attendance,
    incidents,
    overtime,
    auditLogs,
    settings,
    reviewOvertime,
    addManualOvertime,
    saveIncident,
    deleteIncident,
    deleteAttendance,
    notify,
  } = useApp();

  const [section, setSection] = useState<SubSection>("overtime");
  const [filterEmpId, setFilterEmpId] = useState("all");
  const [filterDate, setFilterDate] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Form permiso/incidencia
  const [incEmpId, setIncEmpId] = useState(employees[0]?.id || "");
  const [incDate, setIncDate] = useState(formatDateLocal(new Date()));
  const [incType, setIncType] = useState<IncidentType>("permiso_sin_goce");
  const [incReason, setIncReason] = useState("");
  const [incFolio, setIncFolio] = useState("");

  // Form hora extra manual
  const [otEmpId, setOtEmpId] = useState(employees[0]?.id || "");
  const [otDate, setOtDate] = useState(formatDateLocal(new Date()));
  const [otHours, setOtHours] = useState("2");
  const [otReason, setOtReason] = useState("");

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const pendingOtCount = overtime.filter((o) => o.status === "pendiente").length;

  const filteredLogs = useMemo(() => {
    return attendance.filter((a) => {
      if (filterEmpId !== "all" && a.employeeId !== filterEmpId) return false;
      if (filterDate && a.date !== filterDate) return false;
      return true;
    });
  }, [attendance, filterEmpId, filterDate]);

  const handleAddIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = incEmpId || employees[0]?.id;
    if (!targetEmp || !incReason.trim()) {
      notify({
        type: "error",
        title: "Motivo obligatorio",
        description:
          "Para evitar permisos injustificados, toda incidencia debe llevar motivo y responsable.",
      });
      return;
    }

    await saveIncident({
      employeeId: targetEmp,
      date: incDate,
      type: incType,
      reason: incReason.trim(),
      authorizedBy: settings.adminName,
      folioImss: incFolio.trim() || undefined,
    });
    setIncReason("");
    setIncFolio("");
  };

  const handleAddManualOt = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = otEmpId || employees[0]?.id;
    const hrs = parseFloat(otHours);
    if (!targetEmp || isNaN(hrs) || hrs <= 0) {
      notify({ type: "error", title: "Ingresa horas extras válidas" });
      return;
    }
    await addManualOvertime({
      employeeId: targetEmp,
      date: otDate,
      minutes: Math.round(hrs * 60),
      status: "aprobada",
      reason: otReason.trim() || "Tiempo extra autorizado por administración",
    });
    setOtReason("");
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#231710]">
          Asistencia, Permisos y Horas Extras
        </h2>
        <p className="text-xs sm:text-sm text-[#5C493C]">
          Autorización estricta de tiempo extra, permisos auditados con motivo obligatorio y bitácora STPS
        </p>
      </div>

      {/* Sub-navegación */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: "overtime" as SubSection,
            label: `Horas Extras (${pendingOtCount} pend.)`,
            icon: Clock,
          },
          {
            id: "incidents" as SubSection,
            label: `Permisos e Incidencias (${incidents.length})`,
            icon: FileWarning,
          },
          {
            id: "logs" as SubSection,
            label: `Bitácora Checadas (${attendance.length})`,
            icon: ClipboardList,
          },
          {
            id: "audit" as SubSection,
            label: "Auditoría Antifraude",
            icon: History,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? "bg-[#1F140E] text-white shadow-sm"
                  : "bg-white text-[#5C493C] border border-[#E6DDD0] hover:border-[#B35C1E]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. APROBACIÓN DE HORAS EXTRAS */}
      {section === "overtime" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-3">
            <div className="p-4 rounded-2xl bg-[#F9EDE2] border border-[#EBCBB0] text-xs text-[#6D350C] flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#B35C1E] shrink-0 mt-0.5" />
              <div>
                <strong>Candado LFT México ({settings.year}):</strong> Ninguna hora extra
                se paga automáticamente si un empleado solo se queda tarde sin autorización.
                Al aprobarse aquí, el motor de nómina separa automáticamente las primeras{" "}
                <strong>{settings.limiteHorasDoblesSemanal} h semanales como Dobles (+100%)</strong>{" "}
                y el excedente como <strong>Triples (+200%)</strong>.
              </div>
            </div>

            {overtime.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E6DDD0] p-8 text-center text-sm text-[#5C493C]">
                No hay horas extras detectadas o registradas todavía.
              </div>
            ) : (
              <div className="space-y-3">
                {overtime.map((ot) => {
                  const emp = empMap.get(ot.employeeId);
                  const detectedH = (ot.detectedMinutes / 60).toFixed(2);
                  const approvedH = (ot.approvedMinutes / 60).toFixed(2);
                  return (
                    <div
                      key={ot.id}
                      className="bg-white rounded-2xl border border-[#E6DDD0] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#231710]">
                            {emp?.fullName || "Empleado"}
                          </span>
                          <span className="font-mono-tabular text-xs text-[#8A7668]">
                            {ot.date}
                          </span>
                          <span
                            className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full ${
                              ot.status === "aprobada"
                                ? "bg-[#E7F1E9] text-[#2F5D3A]"
                                : ot.status === "rechazada"
                                ? "bg-[#FAEAE8] text-[#A63429]"
                                : "bg-[#F9EDE2] text-[#B35C1E]"
                            }`}
                          >
                            {ot.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C493C]">
                          Detectadas:{" "}
                          <strong className="font-mono-tabular text-[#231710]">
                            {detectedH} h
                          </strong>{" "}
                          {ot.status === "aprobada" && (
                            <>
                              · Aprobadas:{" "}
                              <strong className="font-mono-tabular text-[#2F5D3A]">
                                {approvedH} h
                              </strong>
                            </>
                          )}
                        </p>
                        {ot.reason && (
                          <p className="text-xs text-[#7B6658] italic">“{ot.reason}”</p>
                        )}
                        {ot.reviewedBy && (
                          <p className="text-[11px] text-[#8A7668]">
                            Revisado por {ot.reviewedBy}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {ot.status !== "aprobada" && (
                          <button
                            onClick={() =>
                              reviewOvertime(ot.id, "aprobada", ot.detectedMinutes, ot.reason)
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F5D3A] hover:bg-[#244A2D] text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Aprobar ({detectedH}h)
                          </button>
                        )}
                        {ot.status !== "rechazada" && (
                          <button
                            onClick={() =>
                              reviewOvertime(
                                ot.id,
                                "rechazada",
                                0,
                                "No autorizada por administración"
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAEAE8] hover:bg-[#F3D4CF] text-[#A63429] text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Rechazar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Registro manual autorizado de horas extras */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E6DDD0] p-5 h-fit shadow-xs">
            <h3 className="font-display text-base font-semibold text-[#231710] mb-1">
              Autorizar Horas Extras
            </h3>
            <p className="text-xs text-[#5C493C] mb-4">
              Registra tiempo extra autorizado para turnos especiales o cosecha/empaque.
            </p>
            <form onSubmit={handleAddManualOt} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#231710] mb-1">
                  Trabajador
                </label>
                <select
                  value={otEmpId || employees[0]?.id || ""}
                  onChange={(e) => setOtEmpId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-xs bg-[#FAF6F0]"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} · {e.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={otDate}
                    onChange={(e) => setOtDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Horas
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="12"
                    value={otHours}
                    onChange={(e) => setOtHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#231710] mb-1">
                  Motivo / Justificación
                </label>
                <textarea
                  rows={2}
                  value={otReason}
                  onChange={(e) => setOtReason(e.target.value)}
                  placeholder="Ej. Pedido urgente de nuez en cáscara"
                  className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#1F140E] hover:bg-[#2F5D3A] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar y Aprobar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 2. PERMISOS E INCIDENCIAS AUDITADAS */}
      {section === "incidents" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6DDD0] p-5 h-fit shadow-xs">
            <h3 className="font-display text-base font-semibold text-[#231710] mb-1">
              Registrar Permiso o Incidencia
            </h3>
            <p className="text-xs text-[#5C493C] mb-4">
              Queda firmado con tu usuario administrador (<strong>{settings.adminName}</strong>) y fecha exacta.
            </p>
            <form onSubmit={handleAddIncident} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#231710] mb-1">
                  Empleado
                </label>
                <select
                  value={incEmpId || employees[0]?.id || ""}
                  onChange={(e) => setIncEmpId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-xs bg-[#FAF6F0]"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} · {e.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={incDate}
                    onChange={(e) => setIncDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Tipo
                  </label>
                  <select
                    value={incType}
                    onChange={(e) => setIncType(e.target.value as IncidentType)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2C4B2] text-xs bg-white"
                  >
                    {INCIDENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {incType === "incapacidad_imss" && (
                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Folio Incapacidad IMSS
                  </label>
                  <input
                    type="text"
                    value={incFolio}
                    onChange={(e) => setIncFolio(e.target.value)}
                    placeholder="Ej. IMSS-982341"
                    className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#231710] mb-1">
                  Motivo / Evidencia *
                </label>
                <textarea
                  rows={3}
                  required
                  value={incReason}
                  onChange={(e) => setIncReason(e.target.value)}
                  placeholder="Describe el motivo autorizado o justificación..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#1F140E] hover:bg-[#B35C1E] text-white text-xs font-semibold transition cursor-pointer"
              >
                Guardar Incidencia Auditada
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {incidents.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E6DDD0] p-8 text-center text-sm text-[#5C493C]">
                No hay permisos ni incidencias registradas.
              </div>
            ) : (
              incidents.map((inc) => {
                const emp = empMap.get(inc.employeeId);
                const meta = INCIDENT_TYPES.find((t) => t.value === inc.type);
                return (
                  <div
                    key={inc.id}
                    className="bg-white rounded-2xl border border-[#E6DDD0] p-4 flex items-start justify-between gap-3 shadow-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[#231710]">
                          {emp?.fullName || "Empleado"}
                        </span>
                        <span className="font-mono-tabular text-xs text-[#8A7668]">
                          {inc.date}
                        </span>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F3ECE1] text-[#231710]">
                          {meta?.label || inc.type}
                        </span>
                      </div>
                      <p className="text-xs text-[#5C493C]">{inc.reason}</p>
                      <p className="text-[11px] text-[#8A7668]">
                        Autorizado por: <strong>{inc.authorizedBy}</strong>
                        {inc.folioImss ? ` · Folio IMSS: ${inc.folioImss}` : ""}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteIncident(inc.id)}
                      className="p-2 rounded-xl text-[#A63429] hover:bg-[#FAEAE8] shrink-0 cursor-pointer"
                      title="Eliminar incidencia"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. BITÁCORA ELECTRÓNICA DE CHECADAS (STPS) */}
      {section === "logs" && (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filterEmpId}
              onChange={(e) => setFilterEmpId(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[#D2C4B2] text-xs bg-[#FAF6F0]"
            >
              <option value="all">Todos los empleados</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employeeCode} · {e.fullName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
            />
            {filterDate && (
              <button
                onClick={() => setFilterDate("")}
                className="text-xs text-[#B35C1E] font-semibold underline cursor-pointer"
              >
                Ver todas las fechas
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6DDD0] text-[#8A7668] uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Fecha / Hora</th>
                  <th className="py-2.5 px-3">Empleado</th>
                  <th className="py-2.5 px-3">Evento</th>
                  <th className="py-2.5 px-3">Verificación</th>
                  <th className="py-2.5 px-3">Estatus</th>
                  <th className="py-2.5 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EBE0]">
                {filteredLogs.slice(0, 60).map((rec) => {
                  const emp = empMap.get(rec.employeeId);
                  return (
                    <tr key={rec.id} className="hover:bg-[#FAF6F0]/70">
                      <td className="py-3 pr-3 font-mono-tabular whitespace-nowrap">
                        <div className="font-semibold text-[#231710]">{rec.date}</div>
                        <div className="text-[#5C493C]">
                          {new Date(rec.timestamp).toLocaleTimeString("es-MX", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#231710]">
                          {emp?.fullName || "Empleado"}
                        </div>
                        <div className="text-[11px] text-[#8A7668]">
                          {emp?.employeeCode} · {emp?.role}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-medium capitalize">
                        {rec.eventType.replace("_", " ")}
                      </td>
                      <td className="py-3 px-3">
                        <span className="uppercase font-mono-tabular text-[11px] bg-[#F3ECE1] px-2 py-0.5 rounded">
                          {rec.method} {rec.verifiedScore ? `· ${rec.verifiedScore}%` : ""}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {rec.isLate ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FAEAE8] text-[#A63429] font-semibold">
                            Retardo +{rec.lateMinutes}m
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#E7F1E9] text-[#2F5D3A] font-semibold">
                            A tiempo
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {rec.photoDataUrl && (
                          <button
                            onClick={() => setPreviewPhoto(rec.photoDataUrl || null)}
                            className="p-1.5 rounded-lg text-[#2F5D3A] hover:bg-[#E7F1E9] mr-1 cursor-pointer"
                            title="Ver foto de evidencia"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteAttendance(rec.id)}
                          className="p-1.5 rounded-lg text-[#A63429] hover:bg-[#FAEAE8] cursor-pointer"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. BITÁCORA DE AUDITORÍA */}
      {section === "audit" && (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 shadow-xs space-y-3">
          <p className="text-xs text-[#5C493C]">
            Cada alta, edición, permiso autorizado, aprobación de horas extras o eliminación queda registrada automáticamente para transparencia del administrador.
          </p>
          <div className="divide-y divide-[#F0E8DD]">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="text-xs font-bold text-[#231710]">{log.action}</span>
                  <span className="mx-1.5 text-[#8A7668]">·</span>
                  <span className="text-xs text-[#B35C1E] font-medium">{log.actor}</span>
                  <p className="text-xs text-[#5C493C] mt-0.5">{log.details}</p>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#8A7668] shrink-0">
                  {new Date(log.timestamp).toLocaleString("es-MX")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visor de foto de evidencia */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl p-3 max-w-sm w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewPhoto}
              alt="Evidencia de checada"
              className="w-full rounded-xl"
            />
            <p className="text-center text-xs text-[#5C493C] mt-2">
              Evidencia capturada en checador biométrico · Toca para cerrar
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
