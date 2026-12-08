"use client";

import React, { useMemo, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Plus,
  Trash2,
  AlertTriangle,
  Info,
  Receipt,
  Calendar,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  calculatePayrollReport,
  formatDateLocal,
  getCurrentQuincenaRange,
  getCurrentWeekRange,
} from "@/lib/payroll/lft2026";
import {
  exportAccountantCsv,
  exportAccountantExcel,
  formatMXN,
  printPayrollReport,
} from "@/lib/payroll/exporters";
import { AdjustmentKind } from "@/types";

export function PayrollView() {
  const {
    employees,
    attendance,
    incidents,
    overtime,
    adjustments,
    settings,
    saveAdjustment,
    deleteAdjustment,
    notify,
  } = useApp();

  const initialWeek = useMemo(() => getCurrentWeekRange(), []);
  const [periodStart, setPeriodStart] = useState(initialWeek.start);
  const [periodEnd, setPeriodEnd] = useState(initialWeek.end);

  // Modal / formulario rápido de Bono / Adelanto / Descuento
  const [showAdjForm, setShowAdjForm] = useState(false);
  const [adjEmpId, setAdjEmpId] = useState(employees[0]?.id || "");
  const [adjKind, setAdjKind] = useState<AdjustmentKind>("adelanto");
  const [adjConcept, setAdjConcept] = useState("");
  const [adjAmount, setAdjAmount] = useState("");

  const report = useMemo(
    () =>
      calculatePayrollReport({
        employees,
        attendance,
        incidents,
        overtime,
        adjustments,
        settings,
        periodStart,
        periodEnd,
      }),
    [employees, attendance, incidents, overtime, adjustments, settings, periodStart, periodEnd]
  );

  const periodAdjustments = useMemo(
    () =>
      adjustments.filter(
        (a) => a.date >= periodStart && a.date <= periodEnd
      ),
    [adjustments, periodStart, periodEnd]
  );

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const applyPreset = (preset: "week" | "prevWeek" | "quincena") => {
    if (preset === "week") {
      const r = getCurrentWeekRange();
      setPeriodStart(r.start);
      setPeriodEnd(r.end);
    } else if (preset === "prevWeek") {
      const ref = new Date();
      ref.setDate(ref.getDate() - 7);
      const r = getCurrentWeekRange(ref);
      setPeriodStart(r.start);
      setPeriodEnd(r.end);
    } else {
      const r = getCurrentQuincenaRange();
      setPeriodStart(r.start);
      setPeriodEnd(r.end);
    }
  };

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = adjEmpId || employees[0]?.id;
    const amountNum = parseFloat(adjAmount);
    if (!target || !adjConcept.trim() || isNaN(amountNum) || amountNum <= 0) {
      notify({
        type: "error",
        title: "Datos incompletos",
        description: "Selecciona empleado, concepto y monto mayor a cero.",
      });
      return;
    }

    await saveAdjustment({
      employeeId: target,
      date: periodEnd < formatDateLocal(new Date()) ? periodEnd : formatDateLocal(new Date()),
      kind: adjKind,
      concept: adjConcept.trim(),
      amount: amountNum,
    });
    setAdjConcept("");
    setAdjAmount("");
    setShowAdjForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Encabezado y Botones de Exportación para el Contador */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#231710]">
            Pre-Nómina LFT {settings.year} · Contador Público
          </h2>
          <p className="text-xs sm:text-sm text-[#5C493C]">
            Cálculo de salario, séptimo día proporcional, horas extras dobles/triples y separación fiscal ISR/IMSS
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              exportAccountantExcel(report, employees, attendance, incidents)
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#2F5D3A] hover:bg-[#244A2D] text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel Contador (.xlsx)
          </button>
          <button
            onClick={() => exportAccountantCsv(report)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white hover:bg-[#F3ECE1] border border-[#D2C4B2] text-[#231710] text-xs font-semibold transition cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            CSV (CONTPAQi / NOI)
          </button>
          <button
            onClick={() => printPayrollReport(report)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1F140E] hover:bg-[#322118] text-white text-xs font-semibold transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {/* Selector de Periodo */}
      <div className="bg-white rounded-2xl border border-[#E6DDD0] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#231710] mr-1">
            <Calendar className="w-4 h-4 text-[#B35C1E]" />
            Periodo:
          </span>
          <button
            onClick={() => applyPreset("week")}
            className="px-3 py-1.5 rounded-xl bg-[#F3ECE1] hover:bg-[#E7DCCB] text-xs font-semibold text-[#231710] cursor-pointer"
          >
            Semana actual
          </button>
          <button
            onClick={() => applyPreset("prevWeek")}
            className="px-3 py-1.5 rounded-xl bg-[#F3ECE1] hover:bg-[#E7DCCB] text-xs font-semibold text-[#231710] cursor-pointer"
          >
            Semana pasada
          </button>
          <button
            onClick={() => applyPreset("quincena")}
            className="px-3 py-1.5 rounded-xl bg-[#F3ECE1] hover:bg-[#E7DCCB] text-xs font-semibold text-[#231710] cursor-pointer"
          >
            Quincena actual
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
          />
          <span className="text-xs text-[#8A7668]">al</span>
          <input
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[#D2C4B2] text-xs font-mono-tabular"
          />
          <button
            onClick={() => setShowAdjForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#B35C1E] hover:bg-[#9C4E18] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Bono / Adelanto
          </button>
        </div>
      </div>

      {/* Formulario rápido de Bonos y Adelantos */}
      {showAdjForm && (
        <form
          onSubmit={handleAddAdjustment}
          className="bg-[#FAF6F0] rounded-2xl border border-[#D8CBB8] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-[#231710] mb-1">
              Trabajador
            </label>
            <select
              value={adjEmpId || employees[0]?.id || ""}
              onChange={(e) => setAdjEmpId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] bg-white text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employeeCode} · {e.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#231710] mb-1">
              Movimiento
            </label>
            <select
              value={adjKind}
              onChange={(e) => setAdjKind(e.target.value as AdjustmentKind)}
              className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] bg-white text-xs"
            >
              <option value="bono">Bono / Premio (+)</option>
              <option value="adelanto">Adelanto / Vale (-)</option>
              <option value="descuento">Otro descuento (-)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#231710] mb-1">
              Concepto
            </label>
            <input
              type="text"
              required
              value={adjConcept}
              onChange={(e) => setAdjConcept(e.target.value)}
              placeholder="Ej. Bono puntualidad / Vale"
              className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#231710] mb-1">
              Monto (MXN)
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              placeholder="250.00"
              className="w-full px-3 py-2 rounded-xl border border-[#D2C4B2] bg-white text-xs font-mono-tabular"
            />
          </div>
          <button
            type="submit"
            className="py-2 px-4 rounded-xl bg-[#1F140E] text-white text-xs font-semibold cursor-pointer"
          >
            Agregar
          </button>
        </form>
      )}

      {/* Alerta si hay horas extras pendientes */}
      {report.totals.totalPendingOvertimeHours > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#F9EDE2] border border-[#EBCBB0] text-xs text-[#6E350B] flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B35C1E] shrink-0" />
          <span>
            Hay{" "}
            <strong className="font-mono-tabular">
              {report.totals.totalPendingOvertimeHours} horas extras pendientes
            </strong>{" "}
            en este periodo que NO están sumadas al total todavía. Aprúebalas o recházalas en{" "}
            <strong>Asistencia y Extras</strong> antes de enviar al contador.
          </span>
        </div>
      )}

      {/* Resumen Totales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-[#E6DDD0]">
          <span className="text-[10px] uppercase font-bold text-[#8A7668]">
            Base + Séptimo Día
          </span>
          <div className="font-mono-tabular text-xl font-bold text-[#231710] mt-1">
            {formatMXN(report.totals.baseAndSeventhDay)}
          </div>
          <span className="text-[11px] text-[#5C493C]">
            {report.totals.employeesCount} empleados activos
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E6DDD0]">
          <span className="text-[10px] uppercase font-bold text-[#8A7668]">
            Horas Extras (Dob + Trip)
          </span>
          <div className="font-mono-tabular text-xl font-bold text-[#B35C1E] mt-1">
            {formatMXN(report.totals.overtimeDoublePay + report.totals.overtimeTriplePay)}
          </div>
          <span className="text-[11px] text-[#5C493C]">
            Exentas ISR: {formatMXN(report.totals.totalExemptIsrOvertime)}
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E6DDD0]">
          <span className="text-[10px] uppercase font-bold text-[#8A7668]">
            Bonos / Adelantos
          </span>
          <div className="font-mono-tabular text-xl font-bold text-[#231710] mt-1">
            +{formatMXN(report.totals.bonuses)}
          </div>
          <span className="text-[11px] text-[#A63429]">
            Deducciones/Vales: -{formatMXN(report.totals.deductionsAndAdvances)}
          </span>
        </div>

        <div className="bg-[#1F140E] text-white rounded-2xl p-4 border border-[#3B281E]">
          <span className="text-[10px] uppercase font-bold text-[#D8B899]">
            Neto Interno a Pagar
          </span>
          <div className="font-mono-tabular text-xl font-bold text-white mt-1">
            {formatMXN(report.totals.netPayable)}
          </div>
          <span className="text-[11px] text-[#C8B29F]">
            Bruto total: {formatMXN(report.totals.grossPayroll)}
          </span>
        </div>
      </div>

      {/* Tabla detallada de pre-nómina */}
      <div className="bg-white rounded-2xl border border-[#E6DDD0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F5EFE6] border-b border-[#E6DDD0] text-[#5C493C] uppercase text-[10px]">
                <th className="py-3 px-4">Empleado / RFC</th>
                <th className="py-3 px-3 text-right">Sal. Diario</th>
                <th className="py-3 px-3 text-center">Asist. / Faltas</th>
                <th className="py-3 px-3 text-right">Base + 7° Día</th>
                <th className="py-3 px-3 text-right">Extras Dobles (ISR)</th>
                <th className="py-3 px-3 text-right">Extras Triples</th>
                <th className="py-3 px-3 text-right">Dom/Fest + Bonos</th>
                <th className="py-3 px-3 text-right">Vales / Desc.</th>
                <th className="py-3 px-3 text-right">Neto Interno</th>
                <th className="py-3 px-4 text-right">Recibo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E8DD]">
              {report.lines.map((line) => (
                <tr key={line.employee.id} className="hover:bg-[#FAF6F0]/70 align-top">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#231710]">
                      {line.employee.fullName}
                    </div>
                    <div className="text-[11px] text-[#8A7668]">
                      {line.employee.employeeCode} · {line.employee.role}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[#8A7668] mt-0.5">
                      RFC: {line.employee.rfc || "—"} · NSS: {line.employee.nss || "—"}
                    </div>
                    {line.alerts.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {line.alerts.map((a, idx) => (
                          <span
                            key={idx}
                            className="inline-block text-[10px] px-2 py-0.5 rounded bg-[#F9EDE2] text-[#9E4A0E] font-medium"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    <div className="font-semibold text-[#231710]">
                      {formatMXN(line.employee.dailySalary)}
                    </div>
                    <div className="text-[10px] text-[#8A7668]">
                      {formatMXN(line.hourlyRate)}/h
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-center font-mono-tabular whitespace-nowrap">
                    <span className="font-semibold text-[#2F5D3A]">
                      {line.daysWorked}d
                    </span>
                    {line.paidLeaveDays > 0 && (
                      <span className="text-[#5C493C]"> +{line.paidLeaveDays}p</span>
                    )}
                    {line.unjustifiedAbsences > 0 && (
                      <div className="text-[10px] text-[#A63429] font-semibold">
                        {line.unjustifiedAbsences} falta(s)
                      </div>
                    )}
                    {line.lateCount > 0 && (
                      <div className="text-[10px] text-[#B35C1E]">
                        {line.lateCount} retardo(s)
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    <div className="font-semibold text-[#231710]">
                      {formatMXN(line.baseSalaryPay + line.seventhDayPay)}
                    </div>
                    <div className="text-[10px] text-[#8A7668]">
                      7° día: {formatMXN(line.seventhDayPay)}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    <div className="font-semibold text-[#231710]">
                      {line.doubleOvertimeHours}h · {formatMXN(line.doubleOvertimePay)}
                    </div>
                    {line.doubleOvertimePay > 0 && (
                      <div className="text-[10px] text-[#2F5D3A]">
                        Ex: {formatMXN(line.doubleOvertimeExemptIsr)} / Gr:{" "}
                        {formatMXN(line.doubleOvertimeTaxableIsr)}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    <div
                      className={`font-semibold ${
                        line.tripleOvertimeHours > 0 ? "text-[#A63429]" : "text-[#8A7668]"
                      }`}
                    >
                      {line.tripleOvertimeHours}h · {formatMXN(line.tripleOvertimePay)}
                    </div>
                    {line.imssSbcIntegrationAlert && (
                      <div className="text-[10px] text-[#A63429] font-semibold">
                        100% Grav. + IMSS
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    {formatMXN(
                      line.sundayPremiumPay + line.holidayExtraPay + line.bonusesTotal
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap text-[#A63429]">
                    {line.advancesTotal + line.otherDeductionsTotal > 0
                      ? `-${formatMXN(line.advancesTotal + line.otherDeductionsTotal)}`
                      : "—"}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                    <span className="text-sm font-bold text-[#231710]">
                      {formatMXN(line.netPayable)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => printPayrollReport(report, line)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F3ECE1] hover:bg-[#1F140E] hover:text-white text-[#231710] text-[11px] font-semibold transition cursor-pointer"
                      title="Imprimir recibo interno firmable"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Recibo
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movimientos (Bonos y Adelantos) del periodo */}
      {periodAdjustments.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] p-4 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C493C] mb-3">
            Bonos y Adelantos aplicados en este periodo
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {periodAdjustments.map((adj) => {
              const emp = empMap.get(adj.employeeId);
              return (
                <div
                  key={adj.id}
                  className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#231710] truncate">
                      {emp?.fullName || "Empleado"}
                    </div>
                    <div className="text-[11px] text-[#5C493C] truncate">
                      {adj.concept} ({adj.date})
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono-tabular font-bold ${
                        adj.kind === "bono" ? "text-[#2F5D3A]" : "text-[#A63429]"
                      }`}
                    >
                      {adj.kind === "bono" ? "+" : "-"}
                      {formatMXN(adj.amount)}
                    </span>
                    <button
                      onClick={() => deleteAdjustment(adj.id)}
                      className="text-[#8A7668] hover:text-[#A63429] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Guía fiscal rápida para el Contador Público */}
      <div className="rounded-2xl bg-[#F3ECE1] border border-[#E2D6C5] p-4 text-xs text-[#4B392E] flex items-start gap-3">
        <Info className="w-4 h-4 text-[#2F5D3A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-[#231710]">
            Referencia Fiscal para el Contador Público (México {settings.year}):
          </strong>
          <p>
            • <strong>Horas Dobles (Art. 67 LFT):</strong> Hasta{" "}
            {settings.limiteHorasDoblesSemanal} h/semana se pagan al +100%. Conforme al Art.
            93 frac. I de la LISR, para trabajadores de salario mínimo (≤{" "}
            {formatMXN(settings.salarioMinimoGeneral)}) son 100% exentas; para salarios
            superiores, 50% exentas con tope de 5 UMAs semanales (
            {formatMXN(settings.umaDiaria * 5)}).
          </p>
          <p>
            • <strong>Horas Triples (Art. 68 LFT):</strong> Excedente de{" "}
            {settings.limiteHorasDoblesSemanal} h/semana se pagan al +200%, son 100% gravadas
            para ISR y generan alerta de integración al Salario Base de Cotización (IMSS).
          </p>
        </div>
      </div>
    </div>
  );
}
