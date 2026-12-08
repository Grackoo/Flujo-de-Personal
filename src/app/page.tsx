"use client";

import React from "react";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";
import { KioskView } from "@/components/KioskView";
import { EmployeesView } from "@/components/EmployeesView";
import { AttendanceView } from "@/components/AttendanceView";
import { PayrollView } from "@/components/PayrollView";
import { SettingsView } from "@/components/SettingsView";
import { useApp } from "@/context/AppContext";

export default function HomePage() {
  const { activeTab, kioskLocked } = useApp();

  const currentTab = kioskLocked ? "kiosk" : activeTab;

  return (
    <AppShell>
      {currentTab === "dashboard" && <DashboardView />}
      {currentTab === "kiosk" && <KioskView />}
      {currentTab === "employees" && <EmployeesView />}
      {currentTab === "attendance" && <AttendanceView />}
      {currentTab === "payroll" && <PayrollView />}
      {currentTab === "settings" && <SettingsView />}
    </AppShell>
  );
}
