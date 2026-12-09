"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  UserPlus,
  Fingerprint,
  Search,
  Phone,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Smartphone,
  ShieldCheck,
  ScanFace,
} from "lucide-react";
import { FaceEnrollModal } from "@/components/FaceEnrollModal";
import { useApp } from "@/context/AppContext";
import { Employee, PayFrequency, ShiftType } from "@/types";
import { generateId } from "@/lib/db/indexeddb";
import {
  detectBiometricCapabilities,
  enrollSimulatedFingerprint,
  enrollWebAuthnFingerprint,
} from "@/lib/biometrics";
import { formatMXN } from "@/lib/payroll/exporters";
import { formatDateLocal } from "@/lib/payroll/lft2026";

const DAYS_OF_WEEK = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

const EMPTY_FORM = {
  fullName: "",
  role: "",
  department: "Selección y Limpieza",
  phone: "",
  pin: "",
  hireDate: formatDateLocal(new Date()),
  dailySalary: "350",
  shiftType: "diurna" as ShiftType,
  scheduledStart: "08:00",
  scheduledEnd: "17:00",
  mealMinutes: "60",
  restDayOfWeek: "0",
  payFrequency: "semanal" as PayFrequency,
  rfc: "",
  curp: "",
  nss: "",
};

export function EmployeesView() {
  const { employees, settings, saveEmployee, deleteEmployee, notify } = useApp();

  const [search, setSearch] = useState("");
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Modal de Enrolamiento de Huella Dactilar
  const [enrollingEmp, setEnrollingEmp] = useState<Employee | null>(null);
  const [fingerLabel, setFingerLabel] = useState("Índice Derecho");
  const [enrollSteps, setEnrollSteps] = useState(0);
  const [hasPlatformBio, setHasPlatformBio] = useState(false);
  const [enrollingBusy, setEnrollingBusy] = useState(false);

  // Modal de Enrolamiento de Rostro Offline
  const [enrollingFaceEmp, setEnrollingFaceEmp] = useState<Employee | null>(null);

  useEffect(() => {
    detectBiometricCapabilities().then((caps) =>
      setHasPlatformBio(caps.platformAuthenticatorAvailable)
    );
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
    );
  }, [employees, search]);

  const openNewModal = () => {
    setEditingEmployee(null);
    const nextPin = String(1001 + employees.length).slice(-4);
    setForm({
      ...EMPTY_FORM,
      pin: nextPin,
      dailySalary: String(settings.salarioMinimoGeneral),
      hireDate: formatDateLocal(new Date()),
    });
    setShowFormModal(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setForm({
      fullName: emp.fullName,
      role: emp.role,
      department: emp.department,
      phone: emp.phone,
      pin: emp.pin,
      hireDate: emp.hireDate,
      dailySalary: String(emp.dailySalary),
      shiftType: emp.shiftType,
      scheduledStart: emp.scheduledStart,
      scheduledEnd: emp.scheduledEnd,
      mealMinutes: String(emp.mealMinutes),
      restDayOfWeek: String(emp.restDayOfWeek),
      payFrequency: emp.payFrequency,
      rfc: emp.rfc || "",
      curp: emp.curp || "",
      nss: emp.nss || "",
    });
    setShowFormModal(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.role.trim() || !form.phone.trim()) {
      notify({
        type: "error",
        title: "Faltan datos obligatorios",
        description: "Nombre, cargo y teléfono son indispensables.",
      });
      return;
    }

    const salary = Math.max(0, parseFloat(form.dailySalary) || 0);
    if (salary < settings.salarioMinimoGeneral) {
      notify({
        type: "warning",
        title: "Salario menor al Mínimo 2026",
        description: `El Salario Mínimo General vigente es ${formatMXN(
          settings.salarioMinimoGeneral
        )} diarios. Se guardó el registro con advertencia.`,
      });
    }

    const nowIso = new Date().toISOString();
    const nextNumber = employees.length + 1;
    const empCode =
      editingEmployee?.employeeCode ||
      `LC-${String(nextNumber).padStart(3, "0")}`;

    const employeeObj: Employee = {
      id: editingEmployee?.id || generateId("emp"),
      employeeCode: empCode,
      fullName: form.fullName.trim(),
      role: form.role.trim(),
      department: form.department.trim() || "General",
      phone: form.phone.trim(),
      pin: form.pin.trim() || String(1000 + nextNumber),
      hireDate: form.hireDate || formatDateLocal(new Date()),
      dailySalary: salary,
      shiftType: form.shiftType,
      scheduledStart: form.scheduledStart,
      scheduledEnd: form.scheduledEnd,
      mealMinutes: parseInt(form.mealMinutes, 10) || 60,
      restDayOfWeek: parseInt(form.restDayOfWeek, 10) || 0,
      payFrequency: form.payFrequency,
      rfc: form.rfc.trim().toUpperCase(),
      curp: form.curp.trim().toUpperCase(),
      nss: form.nss.trim(),
      status: editingEmployee?.status || "activo",
      biometric: editingEmployee?.biometric,
      faceProfile: editingEmployee?.faceProfile,
      createdAt: editingEmployee?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    await saveEmployee(employeeObj);
    setShowFormModal(false);

    // Si es empleado nuevo sin huella, ofrecer enrolar inmediatamente
    if (!editingEmployee) {
      setEnrollingEmp(employeeObj);
      setEnrollSteps(0);
    }
  };

  const handleToggleStatus = async (emp: Employee) => {
    await saveEmployee({
      ...emp,
      status: emp.status === "activo" ? "inactivo" : "activo",
    });
  };

  const handleInteractiveFingerprintTap = async () => {
    if (!enrollingEmp || enrollingBusy) return;
    const next = enrollSteps + 1;
    setEnrollSteps(next);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(45);
    }
    if (next >= 3) {
      setEnrollingBusy(true);
      const profile = await enrollSimulatedFingerprint(
        enrollingEmp,
        fingerLabel,
        "simulador"
      );
      await saveEmployee({ ...enrollingEmp, biometric: profile });
      setEnrollingBusy(false);
      setEnrollingEmp(null);
      setEnrollSteps(0);
      notify({
        type: "success",
        title: "Huella dactilar almacenada",
        description: `${enrollingEmp.fullName} ya puede checar entrada y salida con huella.`,
      });
    }
  };

  const handleWebAuthnEnroll = async () => {
    if (!enrollingEmp || enrollingBusy) return;
    try {
      setEnrollingBusy(true);
      const profile = await enrollWebAuthnFingerprint(enrollingEmp, fingerLabel);
      await saveEmployee({ ...enrollingEmp, biometric: profile });
      setEnrollingEmp(null);
      setEnrollSteps(0);
      notify({
        type: "success",
        title: "Biometría del dispositivo registrada",
        description: `${enrollingEmp.fullName} quedó vinculado al lector nativo WebAuthn.`,
      });
    } catch {
      notify({
        type: "warning",
        title: "No se completó WebAuthn",
        description:
          "Puedes usar la captura táctil de 3 toques debajo para guardar su huella localmente.",
      });
    } finally {
      setEnrollingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#231710]">
            Personal, Huellas y Rostros
          </h2>
          <p className="text-xs sm:text-sm text-[#5C493C]">
            Expediente completo (nombre, cargo, teléfono, salario, datos fiscales, huella dactilar y rostro offline)
          </p>
        </div>
        <button
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#1F140E] hover:bg-[#322118] text-white text-sm font-semibold shadow-md transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo Empleado
        </button>
      </div>

      {/* Buscador */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#8A7668] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre, cargo, área, clave o teléfono..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#E6DDD0] text-sm focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
        />
      </div>

      {/* Lista responsiva de empleados */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-[#D2C4B2] p-10 text-center">
          <p className="text-sm font-semibold text-[#231710]">
            No hay empleados que coincidan con tu búsqueda
          </p>
          <p className="text-xs text-[#5C493C] mt-1">
            Agrega a los trabajadores de La Ciénega con el botón “Nuevo Empleado”.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((emp) => {
            const hasBio = Boolean(emp.biometric?.enrolled);
            const hasFace = Boolean(emp.faceProfile?.enrolled);
            return (
              <div
                key={emp.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition ${
                  emp.status === "inactivo"
                    ? "opacity-65 border-[#E6DDD0]"
                    : "border-[#E6DDD0] hover:border-[#C9B9A6]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {emp.faceProfile?.thumbnailDataUrl ? (
                        <div className="w-11 h-11 rounded-2xl overflow-hidden border border-[#C6DFCB] shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={emp.faceProfile.thumbnailDataUrl}
                            alt={emp.fullName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-11 h-11 rounded-2xl bg-[#1F140E] text-[#F5E4D3] font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0">
                          {emp.employeeCode}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-[#231710] truncate">
                          {emp.fullName}
                        </h3>
                        <p className="text-xs text-[#B35C1E] font-medium truncate">
                          {emp.role}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        emp.status === "activo"
                          ? "bg-[#E7F1E9] text-[#2F5D3A]"
                          : "bg-[#F3ECE1] text-[#8A7668]"
                      }`}
                    >
                      {emp.status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-[#5C493C]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#8A7668]" />
                        {emp.phone}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#231710]">
                        {formatMXN(emp.dailySalary)}/día
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span>
                        {emp.department} · Turno {emp.shiftType} ({emp.scheduledStart}–
                        {emp.scheduledEnd})
                      </span>
                      <span className="font-mono-tabular text-[#8A7668] whitespace-nowrap shrink-0">
                        PIN: {emp.pin}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8A7668]">
                      Descanso: {DAYS_OF_WEEK[emp.restDayOfWeek]} · RFC:{" "}
                      {emp.rfc || "Sin capturar"}
                    </div>
                  </div>

                  {/* Estado de Huella Dactilar */}
                  <div
                    className={`mt-4 p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      hasBio
                        ? "bg-[#E7F1E9]/60 border-[#C6DFCB]"
                        : "bg-[#F9EDE2]/70 border-[#EBCBB0]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {hasBio ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2F5D3A] shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-[#B35C1E] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#231710] truncate">
                          {hasBio
                            ? `Huella: ${emp.biometric?.fingerLabel}`
                            : "Huella pendiente"}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#5C493C] truncate">
                          {hasBio
                            ? `${emp.biometric?.templateHash} (${emp.biometric?.method})`
                            : "Registra su huella para checar"}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setEnrollingEmp(emp);
                        setFingerLabel(emp.biometric?.fingerLabel || "Índice Derecho");
                        setEnrollSteps(0);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1F140E] hover:bg-[#2F5D3A] text-white text-[11px] font-semibold shrink-0 flex items-center gap-1 transition cursor-pointer"
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      {hasBio ? "Re-enrolar" : "Enrolar"}
                    </button>
                  </div>

                  {/* Estado de Reconocimiento Facial Offline */}
                  <div
                    className={`mt-2 p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      hasFace
                        ? "bg-[#E7F1E9]/60 border-[#C6DFCB]"
                        : "bg-[#FAF6F0] border-[#E6DDD0]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {hasFace ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2F5D3A] shrink-0" />
                      ) : (
                        <ScanFace className="w-4 h-4 text-[#8A7668] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#231710] truncate">
                          {hasFace
                            ? "Rostro Offline Activo"
                            : "Rostro no registrado"}
                        </div>
                        <div className="text-[10px] text-[#5C493C] truncate">
                          {hasFace
                            ? `${emp.faceProfile?.samplesCount || 3} tomas · Vector 128-D local`
                            : "Ideal para celular/tablet compartido"}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setEnrollingFaceEmp(emp)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2F5D3A] hover:bg-[#244A2D] text-white text-[11px] font-semibold shrink-0 flex items-center gap-1 transition cursor-pointer"
                    >
                      <ScanFace className="w-3.5 h-3.5" />
                      {hasFace ? "Actualizar" : "Rostro"}
                    </button>
                  </div>
                </div>

                {/* Acciones */}
                <div className="mt-4 pt-3 border-t border-[#EFE7DC] flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleToggleStatus(emp)}
                    className="text-xs font-medium text-[#5C493C] hover:text-[#231710] cursor-pointer"
                  >
                    {emp.status === "activo" ? "Desactivar" : "Reactivar"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditModal(emp)}
                      className="px-3 py-1.5 rounded-lg bg-[#F3ECE1] hover:bg-[#E7DCCB] text-[#231710] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            `¿Eliminar definitivamente a ${emp.fullName}?`
                          )
                        ) {
                          deleteEmployee(emp.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-[#A63429] hover:bg-[#FAEAE8] cursor-pointer"
                      title="Eliminar empleado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Alta / Edición de Empleado */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 border border-[#E6DDD0] shadow-2xl my-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#231710]">
                  {editingEmployee ? "Editar Empleado" : "Registrar Nuevo Empleado"}
                </h3>
                <p className="text-xs text-[#5C493C]">
                  Datos personales, laborales (LFT 2026) y fiscales para el Contador Público
                </p>
              </div>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-2 rounded-xl hover:bg-[#F3ECE1] text-[#5C493C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Ej. Juan Carlos Pérez Hernández"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Cargo / Puesto *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="Ej. Seleccionadora de Nuez"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Área / Departamento
                  </label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Ej. Selección, Procesamiento, Empaque"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    Teléfono *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="771-000-0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231710] mb-1">
                    PIN de respaldo (4 dígitos)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={form.pin}
                    onChange={(e) =>
                      setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFE7DC]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#B35C1E] mb-3">
                  Condiciones Laborales y Salario (LFT México)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Salario Diario (MXN) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.dailySalary}
                      onChange={(e) =>
                        setForm({ ...form, dailySalary: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Tipo de Jornada
                    </label>
                    <select
                      value={form.shiftType}
                      onChange={(e) =>
                        setForm({ ...form, shiftType: e.target.value as ShiftType })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-sm bg-white"
                    >
                      <option value="diurna">Diurna (8 h)</option>
                      <option value="mixta">Mixta (7.5 h)</option>
                      <option value="nocturna">Nocturna (7 h)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Día de Descanso
                    </label>
                    <select
                      value={form.restDayOfWeek}
                      onChange={(e) =>
                        setForm({ ...form, restDayOfWeek: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-sm bg-white"
                    >
                      {DAYS_OF_WEEK.map((d, idx) => (
                        <option key={d} value={idx}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Hora Entrada
                    </label>
                    <input
                      type="time"
                      value={form.scheduledStart}
                      onChange={(e) =>
                        setForm({ ...form, scheduledStart: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Hora Salida
                    </label>
                    <input
                      type="time"
                      value={form.scheduledEnd}
                      onChange={(e) =>
                        setForm({ ...form, scheduledEnd: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      Comida (min)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="180"
                      value={form.mealMinutes}
                      onChange={(e) =>
                        setForm({ ...form, mealMinutes: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFE7DC]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#2F5D3A] mb-3">
                  Datos Fiscales para el Contador Público (Opcional)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      RFC
                    </label>
                    <input
                      type="text"
                      maxLength={13}
                      value={form.rfc}
                      onChange={(e) => setForm({ ...form, rfc: e.target.value })}
                      placeholder="XXXX000000XXX"
                      className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      CURP
                    </label>
                    <input
                      type="text"
                      maxLength={18}
                      value={form.curp}
                      onChange={(e) => setForm({ ...form, curp: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#231710] mb-1">
                      NSS (IMSS)
                    </label>
                    <input
                      type="text"
                      maxLength={11}
                      value={form.nss}
                      onChange={(e) => setForm({ ...form, nss: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#D2C4B2] text-xs font-semibold text-[#5C493C] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#1F140E] hover:bg-[#2F5D3A] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {editingEmployee ? "Guardar Cambios" : "Guardar y Registrar Huella"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Enrolamiento de Huella Dactilar */}
      {enrollingEmp && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-[#E6DDD0] shadow-2xl text-center">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D3A] bg-[#E7F1E9] px-3 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                Enrolamiento Biométrico
              </span>
              <button
                onClick={() => setEnrollingEmp(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3ECE1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="font-display text-xl font-semibold text-[#231710]">
              {enrollingEmp.fullName}
            </h3>
            <p className="text-xs text-[#5C493C] mt-0.5">
              {enrollingEmp.employeeCode} · {enrollingEmp.role}
            </p>

            <div className="mt-4 text-left">
              <label className="block text-xs font-semibold text-[#231710] mb-1">
                Dedo a registrar
              </label>
              <select
                value={fingerLabel}
                onChange={(e) => setFingerLabel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm bg-[#FAF6F0]"
              >
                <option>Índice Derecho</option>
                <option>Pulgar Derecho</option>
                <option>Índice Izquierdo</option>
                <option>Pulgar Izquierdo</option>
              </select>
            </div>

            {/* Opción 1: Biometría nativa del teléfono/PC (WebAuthn) */}
            {hasPlatformBio && (
              <button
                type="button"
                disabled={enrollingBusy}
                onClick={handleWebAuthnEnroll}
                className="mt-4 w-full py-3 rounded-2xl bg-[#2F5D3A] hover:bg-[#244A2D] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                Usar Lector de Huella Real de este Equipo (WebAuthn)
              </button>
            )}

            {/* Opción 2: Sensor táctil de 3 capturas (funciona en cualquier equipo o demo) */}
            <div className="mt-5 p-5 rounded-2xl bg-[#FAF6F0] border border-[#E6DDD0]">
              <p className="text-xs font-semibold text-[#231710] mb-1">
                Captura en Sensor Biométrico ({enrollSteps}/3 toques)
              </p>
              <p className="text-[11px] text-[#5C493C] mb-4">
                Toca el sensor 3 veces para generar la plantilla biométrica cifrada del trabajador.
              </p>

              <button
                type="button"
                disabled={enrollingBusy}
                onClick={handleInteractiveFingerprintTap}
                className="w-28 h-28 mx-auto rounded-full bg-[#1F140E] hover:bg-[#2A1B13] border-4 border-[#B35C1E] flex flex-col items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
              >
                <Fingerprint
                  className={`w-12 h-12 ${
                    enrollSteps > 0 ? "text-[#7CE897]" : "text-[#F3D8BF]"
                  }`}
                />
                <span className="text-[10px] font-mono-tabular text-white mt-1">
                  {Math.round((enrollSteps / 3) * 100)}%
                </span>
              </button>

              <div className="flex items-center justify-center gap-2 mt-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className={`h-2 w-10 rounded-full transition-all ${
                      enrollSteps >= n ? "bg-[#2F5D3A]" : "bg-[#DFD4C6]"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal Enrolamiento Facial Offline */}
      {enrollingFaceEmp && (
        <FaceEnrollModal
          employee={enrollingFaceEmp}
          onClose={() => setEnrollingFaceEmp(null)}
          onEnrolled={async (faceProfile) => {
            await saveEmployee({ ...enrollingFaceEmp, faceProfile });
            notify({
              type: "success",
              title: "Reconocimiento facial activado",
              description: `${enrollingFaceEmp.fullName} ya puede checar mirando la cámara, incluso sin internet.`,
            });
          }}
        />
      )}
    </div>
  );
}
