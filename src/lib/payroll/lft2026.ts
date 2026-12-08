import {
  AttendanceRecord,
  DailyAttendanceSummary,
  Employee,
  EmployeePayrollLine,
  IncidentPermission,
  LftSettings,
  OvertimeRecord,
  PayrollAdjustment,
  PayrollReport,
  ShiftType,
} from "@/types";

export function getShiftHours(shiftType: ShiftType): number {
  switch (shiftType) {
    case "nocturna":
      return 7;
    case "mixta":
      return 7.5;
    case "diurna":
    default:
      return 8;
  }
}

export function formatDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentWeekRange(referenceDate = new Date()): {
  start: string;
  end: string;
} {
  const d = new Date(referenceDate);
  const day = d.getDay(); // 0=Dom, 1=Lun
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    start: formatDateLocal(monday),
    end: formatDateLocal(sunday),
  };
}

export function getCurrentQuincenaRange(referenceDate = new Date()): {
  start: string;
  end: string;
} {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const day = referenceDate.getDate();
  if (day <= 15) {
    return {
      start: formatDateLocal(new Date(y, m, 1)),
      end: formatDateLocal(new Date(y, m, 15)),
    };
  }
  const lastDay = new Date(y, m + 1, 0);
  return {
    start: formatDateLocal(new Date(y, m, 16)),
    end: formatDateLocal(lastDay),
  };
}

export function enumerateDates(start: string, end: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  while (cur <= last) {
    dates.push(formatDateLocal(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export function getWeekStartKey(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatDateLocal(d);
}

export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateWorkedMinutes(
  employee: Employee,
  entrada?: AttendanceRecord,
  salidaComida?: AttendanceRecord,
  regresoComida?: AttendanceRecord,
  salida?: AttendanceRecord
): number {
  if (!entrada || !salida) return 0;
  const startMs = new Date(entrada.timestamp).getTime();
  const endMs = new Date(salida.timestamp).getTime();
  if (endMs <= startMs) return 0;

  let totalMinutes = Math.round((endMs - startMs) / 60000);

  if (salidaComida && regresoComida) {
    const mealStart = new Date(salidaComida.timestamp).getTime();
    const mealEnd = new Date(regresoComida.timestamp).getTime();
    if (mealEnd > mealStart) {
      totalMinutes -= Math.round((mealEnd - mealStart) / 60000);
    }
  } else if (totalMinutes > 330 && employee.mealMinutes > 0) {
    // Si laboró más de 5.5 h continuas y no checó comida, descuenta la hora de comida programada
    totalMinutes -= employee.mealMinutes;
  }

  return Math.max(0, totalMinutes);
}

export function buildDailySummary(
  employee: Employee,
  date: string,
  dayAttendance: AttendanceRecord[],
  incident: IncidentPermission | undefined,
  overtimeRecord: OvertimeRecord | undefined,
  settings: LftSettings
): DailyAttendanceSummary {
  const sorted = [...dayAttendance].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp)
  );
  const entrada = sorted.find((r) => r.eventType === "entrada");
  const salidaComida = sorted.find((r) => r.eventType === "salida_comida");
  const regresoComida = sorted.find((r) => r.eventType === "regreso_comida");
  const salida = [...sorted].reverse().find((r) => r.eventType === "salida");

  const scheduledMinutes = getShiftHours(employee.shiftType) * 60;
  const workedMinutes = calculateWorkedMinutes(
    employee,
    entrada,
    salidaComida,
    regresoComida,
    salida
  );

  // Margen de 15 minutos antes de considerar tiempo extra automático
  const rawExtra = workedMinutes - scheduledMinutes;
  const extraMinutes = rawExtra >= 15 ? rawExtra : 0;

  const dObj = new Date(`${date}T12:00:00`);
  const dow = dObj.getDay();
  const isSunday = dow === 0;
  const isRestDay = dow === employee.restDayOfWeek;
  const isHoliday = settings.officialHolidays.includes(date);

  return {
    date,
    employeeId: employee.id,
    entrada,
    salidaComida,
    regresoComida,
    salida,
    workedMinutes,
    scheduledMinutes,
    extraMinutes,
    isLate: Boolean(entrada?.isLate),
    lateMinutes: entrada?.lateMinutes || 0,
    isSunday,
    isHoliday,
    isRestDay,
    incident,
    overtimeRecord,
  };
}

export function calculatePayrollReport(params: {
  employees: Employee[];
  attendance: AttendanceRecord[];
  incidents: IncidentPermission[];
  overtime: OvertimeRecord[];
  adjustments: PayrollAdjustment[];
  settings: LftSettings;
  periodStart: string;
  periodEnd: string;
}): PayrollReport {
  const {
    employees,
    attendance,
    incidents,
    overtime,
    adjustments,
    settings,
    periodStart,
    periodEnd,
  } = params;

  const dates = enumerateDates(periodStart, periodEnd);
  const todayStr = formatDateLocal(new Date());
  const activeEmployees = employees.filter((e) => e.status === "activo");

  const lines: EmployeePayrollLine[] = activeEmployees.map((employee) => {
    const shiftHoursPerDay = getShiftHours(employee.shiftType);
    const hourlyRate = employee.dailySalary / shiftHoursPerDay;
    const isMinimumWageWorker =
      employee.dailySalary <= settings.salarioMinimoGeneral + 0.01;

    const empAttendance = attendance.filter(
      (a) =>
        a.employeeId === employee.id &&
        a.date >= periodStart &&
        a.date <= periodEnd
    );
    const empIncidents = incidents.filter(
      (i) =>
        i.employeeId === employee.id &&
        i.date >= periodStart &&
        i.date <= periodEnd
    );
    const empOvertime = overtime.filter(
      (o) =>
        o.employeeId === employee.id &&
        o.date >= periodStart &&
        o.date <= periodEnd
    );
    const empAdjustments = adjustments.filter(
      (adj) =>
        adj.employeeId === employee.id &&
        adj.date >= periodStart &&
        adj.date <= periodEnd
    );

    const dailyBreakdown: DailyAttendanceSummary[] = dates.map((date) => {
      const dayAtt = empAttendance.filter((a) => a.date === date);
      const dayInc = empIncidents.find((i) => i.date === date);
      const dayOt = empOvertime.find((o) => o.date === date);
      return buildDailySummary(employee, date, dayAtt, dayInc, dayOt, settings);
    });

    let daysWorked = 0;
    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;
    let unjustifiedAbsences = 0;
    let incapacityDays = 0;
    let lateCount = 0;
    let totalLateMinutes = 0;
    let regularWorkedMinutes = 0;
    let sundayDaysWorked = 0;
    let holidayDaysWorked = 0;
    let restDaysCounted = 0;
    let expectedWorkDaysElapsed = 0;

    const alerts: string[] = [];

    // Agrupar horas extras aprobadas y pendientes por semana (LFT aplica tope de 9h POR SEMANA)
    const weeklyApprovedMinutes = new Map<string, number>();
    let pendingOvertimeMinutes = 0;

    for (const day of dailyBreakdown) {
      const isFutureDay = day.date > todayStr;
      const hasWorked = Boolean(day.entrada);

      if (day.isRestDay) {
        if (!isFutureDay) restDaysCounted += 1;
      } else if (!isFutureDay && !day.isHoliday) {
        expectedWorkDaysElapsed += 1;
      }

      if (hasWorked) {
        daysWorked += 1;
        if (day.isLate) {
          lateCount += 1;
          totalLateMinutes += day.lateMinutes;
        }
        regularWorkedMinutes +=
          day.workedMinutes > 0
            ? Math.min(day.workedMinutes, day.scheduledMinutes)
            : day.date === todayStr
            ? day.scheduledMinutes
            : day.scheduledMinutes;

        if (!day.salida && day.date < todayStr) {
          alerts.push(`Falta checada de salida el ${day.date}`);
        }
        if (day.isSunday) {
          sundayDaysWorked += 1;
        }
        if (day.isHoliday) {
          holidayDaysWorked += 1;
        }
      } else if (day.incident) {
        switch (day.incident.type) {
          case "permiso_con_goce":
          case "vacaciones":
            paidLeaveDays += 1;
            break;
          case "permiso_sin_goce":
            unpaidLeaveDays += 1;
            break;
          case "incapacidad_imss":
            incapacityDays += 1;
            break;
          case "falta_injustificada":
            unjustifiedAbsences += 1;
            break;
        }
      } else if (!isFutureDay && !day.isRestDay && !day.isHoliday) {
        // Día laborable transcurrido sin asistencia ni permiso registrado = falta injustificada
        unjustifiedAbsences += 1;
      }

      // Horas extras: usar registro explícito de aprobación o detectar automático si aún no se registra
      if (day.overtimeRecord) {
        if (day.overtimeRecord.status === "aprobada") {
          const wk = getWeekStartKey(day.date);
          weeklyApprovedMinutes.set(
            wk,
            (weeklyApprovedMinutes.get(wk) || 0) + day.overtimeRecord.approvedMinutes
          );
          if (day.overtimeRecord.approvedMinutes / 60 > settings.limiteHorasExtrasDiario) {
            alerts.push(
              `Excedió ${settings.limiteHorasExtrasDiario}h extras en un día (${day.date})`
            );
          }
        } else if (day.overtimeRecord.status === "pendiente") {
          pendingOvertimeMinutes += day.overtimeRecord.detectedMinutes;
        }
      } else if (day.extraMinutes >= 15) {
        pendingOvertimeMinutes += day.extraMinutes;
      }
    }

    // Días oficiales festivos no laborados que caen en días pasados/actuales sí se pagan como salario normal (Art. 74)
    const unworkedHolidaysPaid = dailyBreakdown.filter(
      (d) => d.isHoliday && !d.entrada && !d.isRestDay && d.date <= todayStr
    ).length;

    const totalPayableWorkDays = daysWorked + paidLeaveDays + unworkedHolidaysPaid;
    const baseSalaryPay = round2(totalPayableWorkDays * employee.dailySalary);

    // Séptimo día proporcional (Arts. 69 y 72 LFT):
    // En semana estándar de 6 días laborables + 1 descanso: cada día pagado devenga 1/6 del 7° día
    const seventhDayFactor = Math.min(totalPayableWorkDays, 6 * Math.max(1, Math.ceil(dates.length / 7))) / 6;
    const seventhDayPay =
      restDaysCounted > 0 || expectedWorkDaysElapsed > 0
        ? round2(seventhDayFactor * employee.dailySalary)
        : 0;

    // Prima dominical +25% (Art. 71 LFT)
    const sundayPremiumPay = round2(
      sundayDaysWorked * employee.dailySalary * (settings.primaDominicalPct / 100)
    );

    // Días festivos oficiales laborados (Art. 75 LFT): adicional doble (+200%) al día ordinario ya pagado
    const holidayExtraPay = round2(holidayDaysWorked * employee.dailySalary * 2);

    // Horas extras semanales: cálculo LFT Arts. 66-68 + Exención ISR Art. 93 frac. I
    let doubleOvertimeHours = 0;
    let tripleOvertimeHours = 0;
    let doubleOvertimePay = 0;
    let tripleOvertimePay = 0;
    let doubleOvertimeExemptIsr = 0;
    let doubleOvertimeTaxableIsr = 0;
    let imssSbcIntegrationAlert = false;

    for (const [, weekMins] of weeklyApprovedMinutes.entries()) {
      const weekHours = weekMins / 60;
      const dblH = Math.min(weekHours, settings.limiteHorasDoblesSemanal);
      const trpH = Math.max(0, weekHours - settings.limiteHorasDoblesSemanal);

      const dblPay = dblH * hourlyRate * 2;
      const trpPay = trpH * hourlyRate * 3;

      doubleOvertimeHours += dblH;
      tripleOvertimeHours += trpH;
      doubleOvertimePay += dblPay;
      tripleOvertimePay += trpPay;

      if (isMinimumWageWorker) {
        // Trabajadores con Salario Mínimo: 100% exento dentro del límite legal (Art. 93 frac. I LISR)
        doubleOvertimeExemptIsr += dblPay;
      } else {
        // Resto de trabajadores: 50% exento con tope de 5 UMAs por semana
        const exemptCapWeek = 5 * settings.umaDiaria;
        const exemptAmt = Math.min(dblPay * 0.5, exemptCapWeek);
        doubleOvertimeExemptIsr += exemptAmt;
        doubleOvertimeTaxableIsr += dblPay - exemptAmt;
      }

      if (trpH > 0) {
        imssSbcIntegrationAlert = true;
      }
    }

    doubleOvertimeHours = round2(doubleOvertimeHours);
    tripleOvertimeHours = round2(tripleOvertimeHours);
    doubleOvertimePay = round2(doubleOvertimePay);
    tripleOvertimePay = round2(tripleOvertimePay);
    doubleOvertimeExemptIsr = round2(doubleOvertimeExemptIsr);
    doubleOvertimeTaxableIsr = round2(doubleOvertimeTaxableIsr);
    const tripleOvertimeTaxableIsr = tripleOvertimePay; // 100% gravadas
    const pendingOvertimeHours = round2(pendingOvertimeMinutes / 60);
    const approvedOvertimeHours = round2(doubleOvertimeHours + tripleOvertimeHours);

    if (pendingOvertimeHours > 0) {
      alerts.push(`${pendingOvertimeHours} h extras pendientes de aprobación`);
    }
    if (imssSbcIntegrationAlert) {
      alerts.push("Horas triples detectadas: revisar integración a SBC (IMSS)");
    }
    if (lateCount >= 3) {
      alerts.push(`${lateCount} retardos acumulados en el periodo`);
    }

    // Bonos, adelantos y descuentos
    const bonusesTotal = round2(
      empAdjustments
        .filter((a) => a.kind === "bono")
        .reduce((acc, a) => acc + a.amount, 0)
    );
    const advancesTotal = round2(
      empAdjustments
        .filter((a) => a.kind === "adelanto")
        .reduce((acc, a) => acc + a.amount, 0)
    );
    const otherDeductionsTotal = round2(
      empAdjustments
        .filter((a) => a.kind === "descuento")
        .reduce((acc, a) => acc + a.amount, 0)
    );

    const grossTotal = round2(
      baseSalaryPay +
        seventhDayPay +
        sundayPremiumPay +
        holidayExtraPay +
        doubleOvertimePay +
        tripleOvertimePay +
        bonusesTotal
    );

    const netPayable = round2(
      Math.max(0, grossTotal - advancesTotal - otherDeductionsTotal)
    );

    return {
      employee,
      periodStart,
      periodEnd,
      shiftHoursPerDay,
      hourlyRate: round2(hourlyRate),
      daysInPeriod: dates.length,
      daysWorked,
      paidLeaveDays,
      unpaidLeaveDays,
      unjustifiedAbsences,
      incapacityDays,
      lateCount,
      totalLateMinutes,
      regularWorkedHours: round2(regularWorkedMinutes / 60),
      baseSalaryPay,
      seventhDayPay,
      sundayDaysWorked,
      sundayPremiumPay,
      holidayDaysWorked,
      holidayExtraPay,
      pendingOvertimeHours,
      approvedOvertimeHours,
      doubleOvertimeHours,
      tripleOvertimeHours,
      doubleOvertimePay,
      tripleOvertimePay,
      isMinimumWageWorker,
      doubleOvertimeExemptIsr,
      doubleOvertimeTaxableIsr,
      tripleOvertimeTaxableIsr,
      imssSbcIntegrationAlert,
      bonusesTotal,
      advancesTotal,
      otherDeductionsTotal,
      grossTotal,
      netPayable,
      alerts,
      dailyBreakdown,
    };
  });

  const totals = lines.reduce(
    (acc, line) => {
      acc.employeesCount += 1;
      acc.baseAndSeventhDay = round2(
        acc.baseAndSeventhDay + line.baseSalaryPay + line.seventhDayPay
      );
      acc.overtimeDoublePay = round2(
        acc.overtimeDoublePay + line.doubleOvertimePay
      );
      acc.overtimeTriplePay = round2(
        acc.overtimeTriplePay + line.tripleOvertimePay
      );
      acc.sundayAndHolidayPay = round2(
        acc.sundayAndHolidayPay + line.sundayPremiumPay + line.holidayExtraPay
      );
      acc.bonuses = round2(acc.bonuses + line.bonusesTotal);
      acc.deductionsAndAdvances = round2(
        acc.deductionsAndAdvances + line.advancesTotal + line.otherDeductionsTotal
      );
      acc.grossPayroll = round2(acc.grossPayroll + line.grossTotal);
      acc.netPayable = round2(acc.netPayable + line.netPayable);
      acc.totalPendingOvertimeHours = round2(
        acc.totalPendingOvertimeHours + line.pendingOvertimeHours
      );
      acc.totalExemptIsrOvertime = round2(
        acc.totalExemptIsrOvertime + line.doubleOvertimeExemptIsr
      );
      acc.totalTaxableIsrOvertime = round2(
        acc.totalTaxableIsrOvertime +
          line.doubleOvertimeTaxableIsr +
          line.tripleOvertimeTaxableIsr
      );
      return acc;
    },
    {
      employeesCount: 0,
      baseAndSeventhDay: 0,
      overtimeDoublePay: 0,
      overtimeTriplePay: 0,
      sundayAndHolidayPay: 0,
      bonuses: 0,
      deductionsAndAdvances: 0,
      grossPayroll: 0,
      netPayable: 0,
      totalPendingOvertimeHours: 0,
      totalExemptIsrOvertime: 0,
      totalTaxableIsrOvertime: 0,
    }
  );

  return {
    periodStart,
    periodEnd,
    generatedAt: new Date().toISOString(),
    settings,
    lines,
    totals,
  };
}
