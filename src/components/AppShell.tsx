"use client";

import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Fingerprint,
  Users,
  ClipboardCheck,
  Calculator,
  Settings,
  Wifi,
  WifiOff,
  RefreshCw,
  Lock,
  Unlock,
  Download,
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";
import { AppTab, useApp } from "@/context/AppContext";

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "dashboard", label: "Panel General", shortLabel: "Inicio", icon: LayoutDashboard },
  { id: "kiosk", label: "Checador Huella", shortLabel: "Checar", icon: Fingerprint },
  { id: "employees", label: "Personal y Huellas", shortLabel: "Personal", icon: Users },
  { id: "attendance", label: "Asistencia y Extras", shortLabel: "Control", icon: ClipboardCheck },
  { id: "payroll", label: "Nómina y Contador", shortLabel: "Nómina", icon: Calculator },
  { id: "settings", label: "Configuración LFT", shortLabel: "Ajustes", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    ready,
    activeTab,
    setActiveTab,
    kioskLocked,
    setKioskLocked,
    isOnline,
    pendingSyncCount,
    canInstallPwa,
    installPwa,
    syncNow,
    overtime,
    settings,
    toasts,
    dismissToast,
    notify,
  } = useApp();

  const [clockText, setClockText] = useState("");
  const [dateText, setDateText] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [pinInput, setPinInput] = useState("");

  const pendingOvertimeCount = overtime.filter((o) => o.status === "pendiente").length;

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
      setDateText(
        now.toLocaleDateString("es-MX", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    await syncNow();
    setSyncing(false);
  };

  const handleLockKiosk = () => {
    setActiveTab("kiosk");
    setKioskLocked(true);
    notify({
      type: "info",
      title: "Modo Kiosco bloqueado",
      description: `Los trabajadores solo pueden checar asistencia. Usa PIN (${settings.adminPin}) para volver al panel.`,
    });
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === settings.adminPin) {
      setKioskLocked(false);
      setShowUnlockModal(false);
      setPinInput("");
      notify({ type: "success", title: "Modo Administrador desbloqueado" });
    } else {
      notify({
        type: "error",
        title: "PIN incorrecto",
        description: "Verifica el PIN de administrador configurado.",
      });
      setPinInput("");
    }
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF6F0] p-6">
        <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#B35C1E] shadow-lg bg-white p-1 mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="La Ciénega"
            className="w-full h-full object-contain rounded-full"
          />
        </div>
        <h1 className="font-display text-2xl font-semibold text-[#231710]">
          La Ciénega · Flujo de Personal
        </h1>
        <p className="text-sm text-[#5C493C] mt-1">
          Cargando base de datos local offline...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Sidebar escritorio (oculto si Kiosco está bloqueado) */}
      {!kioskLocked && (
        <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-[#1F140E] text-[#FAF6F0] border-r border-[#3A281E] z-30">
          {/* Marca La Ciénega */}
          <div className="p-5 border-b border-[#332219]">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white p-1 shadow-md shrink-0 ring-2 ring-[#B35C1E]/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.jpg"
                  alt="Logo La Ciénega"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg font-semibold tracking-tight leading-tight text-white truncate">
                  {settings.companyName}
                </h1>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#D8B899] font-medium">
                  {settings.companyLocation}
                </p>
                <p className="text-[11px] text-[#A48D7B] mt-0.5">
                  Control Biométrico y Nómina
                </p>
              </div>
            </div>

            {/* Reloj en vivo */}
            <div className="mt-4 rounded-xl bg-[#2B1C14] border border-[#3E2A1E] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="font-mono-tabular text-lg font-semibold text-[#F7E8D8] leading-none">
                  {clockText || "--:--:--"}
                </div>
                <div className="text-[11px] text-[#B59E8C] capitalize mt-1">
                  {dateText}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full ${
                  isOnline
                    ? "bg-[#2F5D3A]/30 text-[#9FE0AE] border border-[#2F5D3A]/50"
                    : "bg-[#B35C1E]/30 text-[#F8C291] border border-[#B35C1E]/50"
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isOnline ? "En línea" : "Sin red"}
              </span>
            </div>
          </div>

          {/* Navegación principal */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-[#B35C1E] text-white shadow-md shadow-[#B35C1E]/25"
                      : "text-[#D9C7B8] hover:bg-[#2C1D15] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === "attendance" && pendingOvertimeCount > 0 && (
                    <span
                      className={`text-[11px] font-mono-tabular px-2 py-0.5 rounded-full font-semibold ${
                        active
                          ? "bg-white text-[#B35C1E]"
                          : "bg-[#B35C1E] text-white"
                      }`}
                    >
                      {pendingOvertimeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Pie de sidebar: Modo Kiosco + Sync + PWA */}
          <div className="p-4 border-t border-[#332219] space-y-2.5">
            <button
              onClick={handleLockKiosk}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#2F5D3A] hover:bg-[#274F31] text-white text-xs font-semibold transition cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Activar Modo Kiosco Seguro
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSync}
                disabled={syncing}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2C1D15] hover:bg-[#3A271D] border border-[#442F23] text-xs text-[#E4D5C7] transition cursor-pointer disabled:opacity-60"
                title="Guardar copia en el servidor local (y futuro Supabase)"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>
                  Respaldar{pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ""}
                </span>
              </button>

              {canInstallPwa && (
                <button
                  onClick={installPwa}
                  className="px-3 py-2 rounded-xl bg-[#B35C1E]/25 hover:bg-[#B35C1E]/40 border border-[#B35C1E]/50 text-[#F6C89F] text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Instalar app en este dispositivo"
                >
                  <Download className="w-3.5 h-3.5" />
                  App
                </button>
              )}
            </div>

            <p className="text-[10px] text-[#8E7766] text-center">
              Almacenamiento interno IndexedDB · Listo para Supabase
            </p>
          </div>
        </aside>
      )}

      {/* Encabezado móvil y barra superior de Kiosco bloqueado */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          !kioskLocked ? "lg:pl-72 pb-20 lg:pb-0" : ""
        }`}
      >
        {/* Topbar móvil o barra de Kiosco bloqueado */}
        <header
          className={`sticky top-0 z-20 backdrop-blur-md border-b border-[#E6DDD0] ${
            kioskLocked
              ? "bg-[#1F140E] text-white border-[#3A281E]"
              : "lg:hidden bg-[#FAF6F0]/95 text-[#231710]"
          }`}
        >
          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white p-0.5 shadow-sm border border-[#E6DDD0] shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.jpg"
                  alt="La Ciénega"
                  className="w-full h-full object-contain rounded-lg"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display font-semibold text-sm leading-tight truncate">
                  {settings.companyName}
                </div>
                <div
                  className={`text-[11px] font-mono-tabular ${
                    kioskLocked ? "text-[#D9C7B8]" : "text-[#5C493C]"
                  }`}
                >
                  {clockText} · {isOnline ? "En línea" : "Sin internet (Local)"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isOnline && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#B35C1E]/15 text-[#B35C1E] text-[11px] font-semibold">
                  <WifiOff className="w-3 h-3" />
                  Offline
                </span>
              )}

              {kioskLocked ? (
                <button
                  onClick={() => setShowUnlockModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#B35C1E] hover:bg-[#9C4E18] text-white text-xs font-semibold cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Salir Kiosco
                </button>
              ) : (
                <>
                  {canInstallPwa && (
                    <button
                      onClick={installPwa}
                      className="p-2 rounded-xl bg-[#F3ECE1] text-[#231710] hover:bg-[#E6DDD0]"
                      title="Instalar App"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setActiveTab("settings")}
                    className={`p-2 rounded-xl border transition ${
                      activeTab === "settings"
                        ? "bg-[#1F140E] text-white border-[#1F140E]"
                        : "bg-white text-[#5C493C] border-[#E6DDD0]"
                    }`}
                    aria-label="Configuración"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Banner discreto si está sin internet */}
        {!isOnline && (
          <div className="bg-[#B35C1E] text-white px-4 py-1.5 text-xs flex items-center justify-center gap-2 font-medium">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              Trabajando sin internet · Todas las checadas, huellas y cálculos se guardan localmente en este dispositivo.
            </span>
          </div>
        )}

        {/* Contenido principal */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7">
          {children}
        </main>
      </div>

      {/* Barra inferior móvil (oculta en escritorio o Kiosco bloqueado) */}
      {!kioskLocked && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#1F140E] border-t border-[#3A281E] px-1.5 py-1.5 safe-area-bottom">
          <div className="grid grid-cols-5 gap-1">
            {NAV_ITEMS.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition ${
                    active ? "bg-[#B35C1E] text-white" : "text-[#CBB7A6]"
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" />
                  <span className="text-[10px] font-medium leading-none">
                    {item.shortLabel}
                  </span>
                  {item.id === "attendance" && pendingOvertimeCount > 0 && (
                    <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-[#F8C291]" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Modal desbloquear Kiosco */}
      {showUnlockModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-[#E6DDD0] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#231710]">
                Desbloquear Panel Admin
              </h3>
              <button
                onClick={() => setShowUnlockModal(false)}
                className="p-1 rounded-lg text-[#8A7668] hover:bg-[#F3ECE1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5C493C] mb-4">
              Ingresa el PIN de administrador para salir del Modo Kiosco Seguro (por defecto: 1234).
            </p>
            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN Administrador"
                className="w-full px-4 py-3 text-center font-mono-tabular text-xl tracking-[0.4em] rounded-xl border border-[#D2C4B2] focus:outline-none focus:ring-2 focus:ring-[#B35C1E]"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#1F140E] hover:bg-[#2F2017] text-white text-sm font-semibold cursor-pointer"
              >
                Confirmar y Desbloquear
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Notificaciones Toast */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg backdrop-blur-md transition-all ${
              t.type === "success"
                ? "bg-[#E7F1E9]/95 border-[#2F5D3A]/30 text-[#1D3E25]"
                : t.type === "error"
                ? "bg-[#FAEAE8]/95 border-[#A63429]/30 text-[#6F1E16]"
                : t.type === "warning"
                ? "bg-[#F9EDE2]/95 border-[#B35C1E]/35 text-[#6D350C]"
                : "bg-white/95 border-[#D2C4B2] text-[#231710]"
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {t.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#2F5D3A]" />
              ) : t.type === "warning" || t.type === "error" ? (
                <AlertTriangle className="w-4 h-4 text-[#B35C1E]" />
              ) : (
                <Info className="w-4 h-4 text-[#5C493C]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold leading-snug">{t.title}</div>
              {t.description && (
                <div className="text-[11px] opacity-90 mt-0.5 leading-snug">
                  {t.description}
                </div>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="opacity-60 hover:opacity-100 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
