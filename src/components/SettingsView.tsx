"use client";

import React, { useRef, useState } from "react";
import {
  Save,
  Database,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  CloudUpload,
  Shield,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { FullBackupSnapshot, LftSettings } from "@/types";

export function SettingsView() {
  const {
    settings,
    saveSettings,
    syncNow,
    restoreFromServer,
    exportJsonBackup,
    importJsonBackup,
    clearDemoData,
    restoreDemoData,
    lastSyncedAt,
    pendingSyncCount,
    isOnline,
    notify,
  } = useApp();

  const [form, setForm] = useState<LftSettings>(settings);
  const [holidaysText, setHolidaysText] = useState(
    settings.officialHolidays.join(", ")
  );
  const [copiedSql, setCopiedSql] = useState(false);
  const [sqlPreview, setSqlPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHolidays = holidaysText
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

    await saveSettings({
      ...form,
      officialHolidays: parsedHolidays,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupSnapshot;
      if (!Array.isArray(parsed.employees)) {
        throw new Error("Formato inválido");
      }
      await importJsonBackup(parsed);
    } catch {
      notify({
        type: "error",
        title: "Archivo de respaldo inválido",
        description: "Selecciona un archivo JSON exportado por este sistema.",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleLoadSchema = async () => {
    try {
      const res = await fetch("/api/supabase-schema");
      if (!res.ok) throw new Error();
      const sql = await res.text();
      setSqlPreview(sql);
    } catch {
      notify({
        type: "warning",
        title: "Sin conexión al servidor",
        description:
          "El archivo SQL completo también vive en supabase/schema.sql dentro del proyecto.",
      });
    }
  };

  const handleCopySql = async () => {
    if (!sqlPreview) return;
    await navigator.clipboard.writeText(sqlPreview);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#231710]">
          Configuración LFT, Respaldos y Migración a Supabase
        </h2>
        <p className="text-xs sm:text-sm text-[#5C493C]">
          Ajusta los parámetros laborales vigentes de México, gestiona copias locales offline y prepara el salto a Supabase cuando el cliente apruebe.
        </p>
      </div>

      {/* Formulario de Parámetros LFT y Empresa */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-[#E6DDD0] p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#231710]">
          <Shield className="w-4 h-4 text-[#B35C1E]" />
          Datos de Empresa y Normativa LFT México ({form.year})
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Nombre de Empresa
            </label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Ubicación
            </label>
            <input
              type="text"
              value={form.companyLocation}
              onChange={(e) => setForm({ ...form, companyLocation: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              RFC Empresa
            </label>
            <input
              type="text"
              value={form.companyRfc}
              onChange={(e) => setForm({ ...form, companyRfc: e.target.value.toUpperCase() })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Administrador Responsable (Auditoría)
            </label>
            <input
              type="text"
              value={form.adminName}
              onChange={(e) => setForm({ ...form, adminName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              PIN Desbloqueo Kiosco
            </label>
            <input
              type="text"
              maxLength={8}
              value={form.adminPin}
              onChange={(e) =>
                setForm({ ...form, adminPin: e.target.value.replace(/\D/g, "") })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Año Fiscal Vigente
            </label>
            <input
              type="number"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) || 2026 })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              UMA Diaria (MXN)
            </label>
            <input
              type="number"
              step="0.01"
              value={form.umaDiaria}
              onChange={(e) => setForm({ ...form, umaDiaria: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Salario Mínimo General (MXN)
            </label>
            <input
              type="number"
              step="0.01"
              value={form.salarioMinimoGeneral}
              onChange={(e) =>
                setForm({ ...form, salarioMinimoGeneral: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Jornada Máxima Semanal (hrs)
            </label>
            <input
              type="number"
              min="35"
              max="48"
              value={form.jornadaMaxSemanal}
              onChange={(e) =>
                setForm({ ...form, jornadaMaxSemanal: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Tope Horas Dobles / Semana (Art. 67)
            </label>
            <input
              type="number"
              min="1"
              max="15"
              value={form.limiteHorasDoblesSemanal}
              onChange={(e) =>
                setForm({
                  ...form,
                  limiteHorasDoblesSemanal: Number(e.target.value),
                })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Tolerancia Retardo (minutos)
            </label>
            <input
              type="number"
              min="0"
              max="60"
              value={form.toleranciaRetardoMin}
              onChange={(e) =>
                setForm({ ...form, toleranciaRetardoMin: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#231710] mb-1">
              Prima Dominical (% Art. 71)
            </label>
            <input
              type="number"
              min="25"
              max="100"
              value={form.primaDominicalPct}
              onChange={(e) =>
                setForm({ ...form, primaDominicalPct: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-sm font-mono-tabular"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#231710] mb-1">
            Días Festivos Oficiales (Art. 74 LFT · formato YYYY-MM-DD separados por coma)
          </label>
          <input
            type="text"
            value={holidaysText}
            onChange={(e) => setHolidaysText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#1F140E] hover:bg-[#2F5D3A] text-white text-xs font-semibold transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Guardar Configuración LFT
          </button>
        </div>
      </form>

      {/* Almacenamiento Interno Offline y Respaldos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl border border-[#E6DDD0] p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#231710]">
              <Database className="w-4 h-4 text-[#2F5D3A]" />
              Almacenamiento Interno (Offline-First)
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F1E9] text-[#2F5D3A]">
              IndexedDB Activo
            </span>
          </div>

          <p className="text-xs text-[#5C493C]">
            Los datos se guardan internamente en el dispositivo para operar{" "}
            <strong>con o sin internet</strong>. También puedes respaldar una copia en el
            servidor local o descargar un archivo JSON.
          </p>

          <div className="text-[11px] font-mono-tabular bg-[#FAF6F0] p-3 rounded-xl border border-[#E6DDD0] space-y-1">
            <div>Estado de red: {isOnline ? "En línea" : "Sin conexión (Modo local)"}</div>
            <div>Cambios pendientes de respaldo: {pendingSyncCount}</div>
            <div>
              Último respaldo en servidor:{" "}
              {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString("es-MX") : "Aún no realizado"}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={syncNow}
              className="py-2.5 px-3 rounded-xl bg-[#2F5D3A] hover:bg-[#244A2D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Respaldar en Servidor
            </button>
            <button
              onClick={restoreFromServer}
              className="py-2.5 px-3 rounded-xl bg-[#F3ECE1] hover:bg-[#E6DCCB] text-[#231710] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Traer del Servidor
            </button>
            <button
              onClick={exportJsonBackup}
              className="py-2.5 px-3 rounded-xl border border-[#D2C4B2] hover:bg-[#FAF6F0] text-[#231710] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar JSON
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="py-2.5 px-3 rounded-xl border border-[#D2C4B2] hover:bg-[#FAF6F0] text-[#231710] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          <div className="pt-3 border-t border-[#EFE7DC] flex flex-wrap gap-2">
            <button
              onClick={() => {
                if (
                  window.confirm(
                    "¿Vaciar los datos de demostración para empezar en limpio con el personal real de La Ciénega?"
                  )
                ) {
                  clearDemoData();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAEAE8] hover:bg-[#F3D4CF] text-[#A63429] text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar datos de prueba
            </button>
            <button
              onClick={restoreDemoData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#D2C4B2] text-[#5C493C] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar demo
            </button>
          </div>
        </div>

        {/* Kit de Migración a Supabase */}
        <div className="bg-[#1F140E] text-[#FAF6F0] rounded-3xl border border-[#3B281E] p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <CloudUpload className="w-4 h-4 text-[#7CE897]" />
              Migración Lista para Supabase
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#B35C1E]/30 text-[#F8C291]">
              En espera de aprobación
            </span>
          </div>

          <p className="text-xs text-[#D5C3B3] leading-relaxed">
            Cuando <strong>La Ciénega</strong> apruebe el sistema, migrar a Supabase tomará
            menos de 5 minutos sin rehacer pantallas ni perder datos:
          </p>

          <ol className="text-xs text-[#E8DACB] space-y-2 list-decimal list-inside">
            <li>
              Crea un proyecto en Supabase y ejecuta el archivo{" "}
              <code className="px-1.5 py-0.5 rounded bg-[#2E2018] text-[#F8C291]">
                supabase/schema.sql
              </code>{" "}
              en el SQL Editor.
            </li>
            <li>
              Agrega tus llaves en{" "}
              <code className="px-1.5 py-0.5 rounded bg-[#2E2018] text-[#F8C291]">
                .env.local
              </code>{" "}
              y cambia{" "}
              <code className="px-1.5 py-0.5 rounded bg-[#2E2018] text-[#7CE897]">
                NEXT_PUBLIC_STORAGE_MODE=supabase
              </code>
              .
            </li>
            <li>
              Exporta tu respaldo JSON actual e impórtalo a las tablas de Supabase.
            </li>
          </ol>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleLoadSchema}
              className="px-4 py-2 rounded-xl bg-[#2F5D3A] hover:bg-[#3A7247] text-white text-xs font-semibold cursor-pointer"
            >
              Ver SQL de Supabase
            </button>
            {sqlPreview && (
              <button
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E2018] border border-[#4D372A] text-[#F5E7DA] text-xs font-semibold cursor-pointer"
              >
                {copiedSql ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#7CE897]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar SQL
                  </>
                )}
              </button>
            )}
          </div>

          {sqlPreview && (
            <pre className="max-h-52 overflow-auto rounded-xl bg-[#130C08] border border-[#3A281E] p-3 text-[10px] font-mono-tabular text-[#D9C7B8]">
              {sqlPreview}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
