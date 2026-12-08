import * as XLSX from "xlsx";
import {
  AttendanceRecord,
  Employee,
  EmployeePayrollLine,
  IncidentPermission,
  PayrollReport,
} from "@/types";

export function formatMXN(amount: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(amount);
}

const INCIDENT_LABELS: Record<IncidentPermission["type"], string> = {
  permiso_con_goce: "Permiso con goce de sueldo",
  permiso_sin_goce: "Permiso sin goce de sueldo",
  falta_injustificada: "Falta injustificada",
  incapacidad_imss: "Incapacidad IMSS",
  vacaciones: "Vacaciones",
};

const EVENT_LABELS: Record<AttendanceRecord["eventType"], string> = {
  entrada: "Entrada",
  salida_comida: "Salida a comida",
  regreso_comida: "Regreso de comida",
  salida: "Salida",
};

/**
 * Exporta archivo Excel (.xlsx) profesional con 3 hojas listo para el Contador Público:
 * 1) Pre-Nómina Contador (con desglose ISR exento/gravado e indicador IMSS)
 * 2) Bitácora Electrónica de Checadas (Respaldo STPS)
 * 3) Permisos e Incidencias Auditadas
 */
export function exportAccountantExcel(
  report: PayrollReport,
  employees: Employee[],
  attendance: AttendanceRecord[],
  incidents: IncidentPermission[]
): void {
  const empMap = new Map(employees.map((e) => [e.id, e]));

  // Hoja 1: Pre-Nómina para Contador Público
  const payrollRows = report.lines.map((line) => ({
    "Clave": line.employee.employeeCode,
    "Nombre Completo": line.employee.fullName,
    "Cargo": line.employee.role,
    "Área": line.employee.department,
    "RFC": line.employee.rfc || "",
    "CURP": line.employee.curp || "",
    "NSS (IMSS)": line.employee.nss || "",
    "Jornada": line.employee.shiftType.toUpperCase(),
    "Salario Diario": line.employee.dailySalary,
    "Valor Hora": line.hourlyRate,
    "Días Laborados": line.daysWorked,
    "Permisos c/Goce": line.paidLeaveDays,
    "Faltas Injustif.": line.unjustifiedAbsences,
    "Permisos s/Goce": line.unpaidLeaveDays,
    "Incapacidades": line.incapacityDays,
    "Retardos": line.lateCount,
    "Sueldo Base": line.baseSalaryPay,
    "Séptimo Día Prop.": line.seventhDayPay,
    "Prima Dominical 25%": line.sundayPremiumPay,
    "Festivos Laborados": line.holidayExtraPay,
    "Hrs Extras Dobles": line.doubleOvertimeHours,
    "Importe Dobles (+100%)": line.doubleOvertimePay,
    "Dobles Exentas ISR": line.doubleOvertimeExemptIsr,
    "Dobles Gravadas ISR": line.doubleOvertimeTaxableIsr,
    "Hrs Extras Triples": line.tripleOvertimeHours,
    "Importe Triples (+200% Gravado)": line.tripleOvertimePay,
    "Bonos": line.bonusesTotal,
    "Total Percepciones Brutas": line.grossTotal,
    "Adelantos / Préstamos": line.advancesTotal,
    "Otros Descuentos": line.otherDeductionsTotal,
    "Neto Interno a Pagar": line.netPayable,
    "Alerta IMSS SBC": line.imssSbcIntegrationAlert ? "REVISAR (Hrs Triples)" : "OK",
    "Observaciones": line.alerts.join(" | "),
  }));

  // Hoja 2: Bitácora de Checadas STPS en el periodo
  const periodAtt = attendance
    .filter((a) => a.date >= report.periodStart && a.date <= report.periodEnd)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const attendanceRows = periodAtt.map((a) => {
    const emp = empMap.get(a.employeeId);
    const dt = new Date(a.timestamp);
    return {
      "Fecha": a.date,
      "Hora": dt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      "Clave": emp?.employeeCode || a.employeeId,
      "Empleado": emp?.fullName || "Desconocido",
      "Evento": EVENT_LABELS[a.eventType],
      "Método Biométrico": a.method.toUpperCase(),
      "Coincidencia %": a.verifiedScore ?? 100,
      "Retardo": a.isLate ? `Sí (${a.lateMinutes} min)` : "No",
      "Modo Registro": a.offlineCreated ? "Sin conexión (Local)" : "En línea",
    };
  });

  // Hoja 3: Permisos e Incidencias
  const periodInc = incidents.filter(
    (i) => i.date >= report.periodStart && i.date <= report.periodEnd
  );
  const incidentRows = periodInc.map((i) => {
    const emp = empMap.get(i.employeeId);
    return {
      "Fecha": i.date,
      "Clave": emp?.employeeCode || i.employeeId,
      "Empleado": emp?.fullName || "Desconocido",
      "Tipo Incidencia": INCIDENT_LABELS[i.type],
      "Motivo / Justificación": i.reason,
      "Autorizado Por": i.authorizedBy,
      "Folio IMSS": i.folioImss || "",
      "Fecha Registro": new Date(i.createdAt).toLocaleString("es-MX"),
    };
  });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(payrollRows);
  const ws2 = XLSX.utils.json_to_sheet(
    attendanceRows.length > 0
      ? attendanceRows
      : [{ Mensaje: "Sin registros de checada en este periodo" }]
  );
  const ws3 = XLSX.utils.json_to_sheet(
    incidentRows.length > 0
      ? incidentRows
      : [{ Mensaje: "Sin incidencias registradas en este periodo" }]
  );

  XLSX.utils.book_append_sheet(wb, ws1, "Pre-Nomina Contador");
  XLSX.utils.book_append_sheet(wb, ws2, "Bitacora STPS");
  XLSX.utils.book_append_sheet(wb, ws3, "Permisos Auditados");

  XLSX.writeFile(
    wb,
    `LaCienega_PreNomina_Contador_${report.periodStart}_al_${report.periodEnd}.xlsx`
  );
}

/**
 * Exporta CSV con BOM UTF-8 compatible con Excel México, CONTPAQi y NOI
 */
export function exportAccountantCsv(report: PayrollReport): void {
  const headers = [
    "Clave",
    "Nombre",
    "Cargo",
    "RFC",
    "CURP",
    "NSS",
    "SalarioDiario",
    "DiasLaborados",
    "Faltas",
    "Retardos",
    "SueldoBase",
    "SeptimoDia",
    "PrimaDominical",
    "Festivos",
    "HorasDobles",
    "PagoDobles",
    "DoblesExentasISR",
    "DoblesGravadasISR",
    "HorasTriples",
    "PagoTriplesGravado",
    "Bonos",
    "TotalBruto",
    "AdelantosDescuentos",
    "NetoInterno",
  ];

  const rows = report.lines.map((l) => [
    l.employee.employeeCode,
    `"${l.employee.fullName.replace(/"/g, '""')}"`,
    `"${l.employee.role.replace(/"/g, '""')}"`,
    l.employee.rfc || "",
    l.employee.curp || "",
    l.employee.nss || "",
    l.employee.dailySalary.toFixed(2),
    l.daysWorked,
    l.unjustifiedAbsences,
    l.lateCount,
    l.baseSalaryPay.toFixed(2),
    l.seventhDayPay.toFixed(2),
    l.sundayPremiumPay.toFixed(2),
    l.holidayExtraPay.toFixed(2),
    l.doubleOvertimeHours.toFixed(2),
    l.doubleOvertimePay.toFixed(2),
    l.doubleOvertimeExemptIsr.toFixed(2),
    l.doubleOvertimeTaxableIsr.toFixed(2),
    l.tripleOvertimeHours.toFixed(2),
    l.tripleOvertimePay.toFixed(2),
    l.bonusesTotal.toFixed(2),
    l.grossTotal.toFixed(2),
    (l.advancesTotal + l.otherDeductionsTotal).toFixed(2),
    l.netPayable.toFixed(2),
  ]);

  const csvContent =
    "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `LaCienega_PreNomina_${report.periodStart}_${report.periodEnd}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Abre una vista imprimible / PDF con el logotipo de La Ciénega
 * para entregar al Contador Público o imprimir recibos firmables por trabajador.
 */
export function printPayrollReport(
  report: PayrollReport,
  singleLine?: EmployeePayrollLine
): void {
  const linesToPrint = singleLine ? [singleLine] : report.lines;
  const title = singleLine
    ? `Recibo Interno · ${singleLine.employee.fullName}`
    : `Reporte de Pre-Nómina para Contador Público · ${report.periodStart} al ${report.periodEnd}`;

  const html = `<!DOCTYPE html>
<html lang="es-MX">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #241710; margin: 24px; background: #fff; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #2E1E14; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .brand img { width: 68px; height: 68px; object-fit: contain; border-radius: 8px; }
    .brand h1 { margin: 0; font-size: 20px; letter-spacing: 0.5px; }
    .brand p { margin: 2px 0 0; font-size: 12px; color: #6B574B; }
    .meta { text-align: right; font-size: 12px; color: #4A382D; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 10px; }
    th, td { border: 1px solid #D9CFC4; padding: 6px 8px; text-align: left; }
    th { background: #F5EFE6; font-weight: 700; color: #2E1E14; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
    .kpi { background: #FAF7F2; border: 1px solid #E5DACE; padding: 10px; border-radius: 6px; }
    .kpi span { display: block; font-size: 10px; text-transform: uppercase; color: #6B574B; }
    .kpi strong { font-size: 15px; color: #241710; }
    .slip { border: 1px solid #C8B9A6; border-radius: 8px; padding: 16px; margin-bottom: 18px; page-break-inside: avoid; }
    .sig-row { display: flex; justify-content: space-between; margin-top: 34px; gap: 36px; }
    .sig { flex: 1; border-top: 1px solid #2E1E14; text-align: center; padding-top: 6px; font-size: 11px; }
    .note { margin-top: 14px; font-size: 10px; color: #6B574B; line-height: 1.5; }
    @media print { .no-print { display: none; } body { margin: 10px; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <img src="${window.location.origin}/logo.jpg" alt="La Ciénega" />
      <div>
        <h1>LA CIÉNEGA · ${report.settings.companyLocation}</h1>
        <p>${singleLine ? "Recibo Interno de Asistencia y Pago" : "Pre-Nómina LFT México " + report.settings.year + " · Entrega a Contador Público"}</p>
      </div>
    </div>
    <div class="meta">
      <div><strong>Periodo:</strong> ${report.periodStart} al ${report.periodEnd}</div>
      <div><strong>UMA ${report.settings.year}:</strong> ${formatMXN(report.settings.umaDiaria)} · <strong>SMG:</strong> ${formatMXN(report.settings.salarioMinimoGeneral)}</div>
      <div><strong>Emitido:</strong> ${new Date().toLocaleString("es-MX")}</div>
    </div>
  </div>

  ${
    !singleLine
      ? `
    <div class="summary-box">
      <div class="kpi"><span>Total Bruto</span><strong>${formatMXN(report.totals.grossPayroll)}</strong></div>
      <div class="kpi"><span>Horas Extras (D+T)</span><strong>${formatMXN(report.totals.overtimeDoublePay + report.totals.overtimeTriplePay)}</strong></div>
      <div class="kpi"><span>Extras Exentas ISR</span><strong>${formatMXN(report.totals.totalExemptIsrOvertime)}</strong></div>
      <div class="kpi"><span>Neto Interno a Pagar</span><strong>${formatMXN(report.totals.netPayable)}</strong></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Clave / Empleado</th>
          <th>RFC / NSS</th>
          <th class="num">Sal. Diario</th>
          <th class="num">Días / Faltas</th>
          <th class="num">Base + 7° Día</th>
          <th class="num">Dobles (Ex/Gr)</th>
          <th class="num">Triples (100% Gr)</th>
          <th class="num">Dom/Fest + Bonos</th>
          <th class="num">Adelantos/Desc</th>
          <th class="num">Neto Interno</th>
        </tr>
      </thead>
      <tbody>
        ${linesToPrint
          .map(
            (l) => `
          <tr>
            <td><strong>${l.employee.employeeCode}</strong> · ${l.employee.fullName}<br/><small>${l.employee.role}</small></td>
            <td>${l.employee.rfc || "—"}<br/><small>${l.employee.nss || "—"}</small></td>
            <td class="num">${formatMXN(l.employee.dailySalary)}</td>
            <td class="num">${l.daysWorked}d / ${l.unjustifiedAbsences}f</td>
            <td class="num">${formatMXN(l.baseSalaryPay + l.seventhDayPay)}</td>
            <td class="num">${l.doubleOvertimeHours}h · ${formatMXN(l.doubleOvertimePay)}<br/><small>Ex: ${formatMXN(l.doubleOvertimeExemptIsr)} / Gr: ${formatMXN(l.doubleOvertimeTaxableIsr)}</small></td>
            <td class="num">${l.tripleOvertimeHours}h · ${formatMXN(l.tripleOvertimePay)}</td>
            <td class="num">${formatMXN(l.sundayPremiumPay + l.holidayExtraPay + l.bonusesTotal)}</td>
            <td class="num">-${formatMXN(l.advancesTotal + l.otherDeductionsTotal)}</td>
            <td class="num"><strong>${formatMXN(l.netPayable)}</strong></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <p class="note">
      <strong>Nota para Contabilidad:</strong> Cálculo de incidencias, séptimo día proporcional (Arts. 69 y 72 LFT), horas extras dobles/triples (Arts. 66-68 LFT), prima dominical (Art. 71 LFT) y separación orientativa de horas extras exentas vs. gravadas conforme al Art. 93 frac. I de la LISR (UMA ${report.settings.year} = ${formatMXN(report.settings.umaDiaria)}). Las retenciones definitivas de ISR, cuotas IMSS e INFONAVIT deberán timbrarse en el sistema de nómina CFDI 4.0 del Contador Público.
    </p>
  `
      : linesToPrint
          .map(
            (l) => `
    <div class="slip">
      <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
        <div>
          <strong style="font-size:15px;">${l.employee.fullName}</strong> (${l.employee.employeeCode})<br/>
          <span style="font-size:12px;color:#5A463A;">${l.employee.role} · ${l.employee.department} · Jornada ${l.employee.shiftType}</span>
        </div>
        <div style="text-align:right;font-size:12px;">
          RFC: ${l.employee.rfc || "N/A"}<br/>
          NSS: ${l.employee.nss || "N/A"} · Tel: ${l.employee.phone}
        </div>
      </div>
      <table>
        <thead>
          <tr><th>Concepto</th><th class="num">Detalle</th><th class="num">Percepciones</th><th class="num">Deducciones</th></tr>
        </thead>
        <tbody>
          <tr><td>Salario ordinario</td><td class="num">${l.daysWorked + l.paidLeaveDays} días × ${formatMXN(l.employee.dailySalary)}</td><td class="num">${formatMXN(l.baseSalaryPay)}</td><td class="num">—</td></tr>
          <tr><td>Séptimo día proporcional (Art. 69/72 LFT)</td><td class="num">Proporcional asistencias</td><td class="num">${formatMXN(l.seventhDayPay)}</td><td class="num">—</td></tr>
          ${l.doubleOvertimeHours > 0 ? `<tr><td>Horas extras dobles (+100%, Art. 67 LFT)</td><td class="num">${l.doubleOvertimeHours} h (Exento ISR: ${formatMXN(l.doubleOvertimeExemptIsr)})</td><td class="num">${formatMXN(l.doubleOvertimePay)}</td><td class="num">—</td></tr>` : ""}
          ${l.tripleOvertimeHours > 0 ? `<tr><td>Horas extras triples (+200%, Art. 68 LFT)</td><td class="num">${l.tripleOvertimeHours} h (100% Gravado ISR)</td><td class="num">${formatMXN(l.tripleOvertimePay)}</td><td class="num">—</td></tr>` : ""}
          ${l.sundayPremiumPay > 0 ? `<tr><td>Prima dominical (+25%, Art. 71 LFT)</td><td class="num">${l.sundayDaysWorked} domingo(s)</td><td class="num">${formatMXN(l.sundayPremiumPay)}</td><td class="num">—</td></tr>` : ""}
          ${l.holidayExtraPay > 0 ? `<tr><td>Día festivo laborado (Art. 75 LFT)</td><td class="num">${l.holidayDaysWorked} día(s)</td><td class="num">${formatMXN(l.holidayExtraPay)}</td><td class="num">—</td></tr>` : ""}
          ${l.bonusesTotal > 0 ? `<tr><td>Bonos y estímulos</td><td class="num">Autorizados</td><td class="num">${formatMXN(l.bonusesTotal)}</td><td class="num">—</td></tr>` : ""}
          ${l.advancesTotal > 0 ? `<tr><td>Adelantos / vales de sueldo</td><td class="num">Descuento autorizado</td><td class="num">—</td><td class="num">${formatMXN(l.advancesTotal)}</td></tr>` : ""}
          ${l.otherDeductionsTotal > 0 ? `<tr><td>Otros descuentos</td><td class="num">Autorizados</td><td class="num">—</td><td class="num">${formatMXN(l.otherDeductionsTotal)}</td></tr>` : ""}
          <tr style="background:#FAF7F2;font-weight:bold;">
            <td colspan="2">TOTAL NETO INTERNO A RECIBIR</td>
            <td class="num">${formatMXN(l.grossTotal)}</td>
            <td class="num">${formatMXN(l.advancesTotal + l.otherDeductionsTotal)}</td>
          </tr>
        </tbody>
      </table>
      <div style="text-align:right;margin-top:10px;font-size:16px;">
        <strong>Neto a pagar: ${formatMXN(l.netPayable)}</strong>
      </div>
      <div class="sig-row">
        <div class="sig">Firma de Conformidad del Trabajador<br/>${l.employee.fullName}</div>
        <div class="sig">Autorización · Administración<br/>La Ciénega, Hidalgo</div>
      </div>
    </div>`
          )
          .join("")
  }
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const w = window.open("", "_blank", "width=1040,height=780");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
