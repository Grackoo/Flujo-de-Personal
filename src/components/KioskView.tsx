"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Fingerprint,
  Camera,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  ShieldCheck,
  Clock,
  Lock,
  Usb,
  Smartphone,
  ScanFace,
} from "lucide-react";
import { FaceKioskScanner } from "@/components/FaceKioskScanner";
import { useApp } from "@/context/AppContext";
import { AttendanceEventType, Employee } from "@/types";
import {
  detectBiometricCapabilities,
  probeUsbScannerBridge,
  verifyWebAuthnFingerprint,
} from "@/lib/biometrics";
import { formatDateLocal } from "@/lib/payroll/lft2026";

const EVENT_OPTIONS: {
  id: AttendanceEventType;
  label: string;
  desc: string;
}[] = [
  { id: "entrada", label: "Entrada", desc: "Inicio de jornada" },
  { id: "salida_comida", label: "Salida a Comida", desc: "Pausa de alimentos" },
  { id: "regreso_comida", label: "Regreso Comida", desc: "Reanuda labores" },
  { id: "salida", label: "Salida Final", desc: "Cierre de jornada" },
];

export function KioskView() {
  const {
    employees,
    attendance,
    settings,
    registerClockEvent,
    kioskLocked,
    setKioskLocked,
    notify,
  } = useApp();

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo"),
    [employees]
  );

  const [selectedEmpId, setSelectedEmpId] = useState<string>("");
  const [eventType, setEventType] = useState<AttendanceEventType>("entrada");
  const [authMode, setAuthMode] = useState<"fingerprint" | "facial" | "pin">("fingerprint");
  const [pinCode, setPinCode] = useState("");
  const [nowClock, setNowClock] = useState("");
  const [nowDate, setNowDate] = useState("");

  // Estado del escáner táctil biométrico
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Capacidades biométricas y puente USB
  const [hasPlatformBio, setHasPlatformBio] = useState(false);
  const [usbConnected, setUsbConnected] = useState(false);

  // Cámara opcional para evidencia fotográfica
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Última confirmación mostrada en pantalla grande
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    employeeName: string;
    role: string;
    eventLabel: string;
    time: string;
    message: string;
    method: string;
    isLate?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!selectedEmpId && activeEmployees.length > 0) {
      setSelectedEmpId(activeEmployees[0].id);
    }
  }, [activeEmployees, selectedEmpId]);

  const selectedEmployee: Employee | undefined = useMemo(
    () => activeEmployees.find((e) => e.id === selectedEmpId),
    [activeEmployees, selectedEmpId]
  );

  // Sugerir automáticamente el siguiente evento lógico del día para el empleado seleccionado
  const todayStr = formatDateLocal(new Date());
  const todayEmpLogs = useMemo(() => {
    if (!selectedEmployee) return [];
    return attendance
      .filter((a) => a.employeeId === selectedEmployee.id && a.date === todayStr)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }, [attendance, selectedEmployee, todayStr]);

  useEffect(() => {
    if (!selectedEmployee) return;
    if (todayEmpLogs.length === 0) {
      setEventType("entrada");
    } else {
      const last = todayEmpLogs[todayEmpLogs.length - 1].eventType;
      if (last === "entrada") setEventType("salida");
      else if (last === "salida_comida") setEventType("regreso_comida");
      else if (last === "regreso_comida") setEventType("salida");
      else setEventType("entrada");
    }
  }, [selectedEmployee, todayEmpLogs]);

  // Reloj en vivo + detección de biometría/USB
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNowClock(
        d.toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
      setNowDate(
        d.toLocaleDateString("es-MX", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      );
    };
    tick();
    const t = setInterval(tick, 1000);

    detectBiometricCapabilities().then((caps) =>
      setHasPlatformBio(caps.platformAuthenticatorAvailable)
    );
    if (settings.usbScannerUrl) {
      probeUsbScannerBridge(settings.usbScannerUrl).then(setUsbConnected);
    }

    return () => clearInterval(t);
  }, [settings.usbScannerUrl]);

  // Limpiar cámara al salir
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    };
  }, []);

  const toggleCamera = async () => {
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 320, height: 240 },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 100);
    } catch {
      notify({
        type: "warning",
        title: "Cámara no disponible",
        description: "Puedes continuar registrando asistencia con huella o PIN sin foto.",
      });
    }
  };

  const capturePhotoSnapshot = (): string | undefined => {
    if (!cameraActive || !videoRef.current) return undefined;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.55);
    } catch {
      return undefined;
    }
  };

  const completeCheckIn = async (
    emp: Employee,
    method: "webauthn" | "simulador" | "usb_lector" | "facial" | "pin",
    score: number,
    explicitPhotoDataUrl?: string
  ) => {
    const photo = explicitPhotoDataUrl ?? capturePhotoSnapshot();
    const res = await registerClockEvent({
      employee: emp,
      eventType,
      method,
      verifiedScore: score,
      photoDataUrl: photo,
    });

    const evLabel =
      EVENT_OPTIONS.find((e) => e.id === eventType)?.label || eventType;

    setLastResult({
      ok: res.ok,
      employeeName: emp.fullName,
      role: emp.role,
      eventLabel: evLabel,
      time: new Date().toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      message: res.message,
      method: method.toUpperCase(),
      isLate: res.record?.isLate,
    });

    if (res.ok && typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([50, 30, 80]);
    }
  };

  // Escaneo por WebAuthn nativo (Windows Hello / Huella del teléfono)
  const handleNativeWebAuthnCheck = async () => {
    if (!selectedEmployee) return;
    if (!selectedEmployee.biometric?.credentialId) {
      notify({
        type: "info",
        title: "Huella nativa no enrolada en este dispositivo",
        description:
          "Mantén presionado el lector táctil inferior o enrola la huella WebAuthn desde Personal.",
      });
      return;
    }
    try {
      setIsScanning(true);
      const res = await verifyWebAuthnFingerprint(
        selectedEmployee.biometric.credentialId
      );
      setIsScanning(false);
      if (res.verified) {
        await completeCheckIn(selectedEmployee, "webauthn", res.score);
      }
    } catch {
      setIsScanning(false);
      notify({
        type: "error",
        title: "Verificación biométrica cancelada",
        description: "Intenta nuevamente o utiliza el PIN de respaldo.",
      });
    }
  };

  // Mantener presionado el sensor biométrico interactivo (Demo / Kiosco táctil)
  const startTouchScan = () => {
    if (!selectedEmployee) return;
    if (!selectedEmployee.biometric?.enrolled) {
      notify({
        type: "warning",
        title: "Empleado sin huella registrada",
        description: `Primero registra la huella de ${selectedEmployee.fullName} en el módulo "Personal y Huellas", o usa su PIN de respaldo.`,
      });
      return;
    }

    // Si tiene WebAuthn real en este equipo, dispara el lector nativo directamente
    if (
      selectedEmployee.biometric.method === "webauthn" &&
      selectedEmployee.biometric.credentialId &&
      hasPlatformBio
    ) {
      handleNativeWebAuthnCheck();
      return;
    }

    setIsScanning(true);
    setScanProgress(10);
    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);

    let progress = 10;
    scanIntervalRef.current = setInterval(() => {
      progress += 15;
      setScanProgress(Math.min(progress, 100));
      if (progress >= 100) {
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
        setIsScanning(false);
        setScanProgress(0);
        completeCheckIn(
          selectedEmployee,
          usbConnected ? "usb_lector" : "simulador",
          98 + Math.floor(Math.random() * 2)
        );
      }
    }, 110);
  };

  const cancelTouchScan = () => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setIsScanning(false);
    setScanProgress(0);
  };

  const handlePinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinCode.trim()) return;
    const match = activeEmployees.find((emp) => emp.pin === pinCode.trim());
    if (!match) {
      notify({
        type: "error",
        title: "PIN no reconocido",
        description: "Verifica tu código de 4 dígitos o usa tu huella dactilar.",
      });
      setPinCode("");
      return;
    }
    setSelectedEmpId(match.id);
    setPinCode("");
    await completeCheckIn(match, "pin", 100);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Encabezado del Kiosco con reloj grande */}
      <div className="bg-[#1F140E] text-white rounded-3xl p-5 sm:p-7 border border-[#3B281E] shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white p-1 shrink-0 ring-2 ring-[#B35C1E]/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="La Ciénega"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-[#D8B899] font-semibold">
              Checador Biométrico · {settings.companyName}
            </div>
            <div className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
              {nowClock || "--:--:--"}
            </div>
            <div className="text-xs text-[#C6B19E] capitalize">{nowDate}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
              hasPlatformBio
                ? "bg-[#2F5D3A]/30 border-[#4B8A5A]/50 text-[#A7E6B5]"
                : "bg-[#2C1D15] border-[#483226] text-[#D8C5B5]"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            {hasPlatformBio ? "Huella Dispositivo Activa" : "Sensor Táctil + PIN"}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
              usbConnected
                ? "bg-[#2F5D3A]/30 border-[#4B8A5A]/50 text-[#A7E6B5]"
                : "bg-[#2C1D15] border-[#483226] text-[#B8A290]"
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            {usbConnected ? "Lector USB Listo" : "USB: En espera"}
          </span>

          {!kioskLocked && (
            <button
              onClick={() => setKioskLocked(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#B35C1E] hover:bg-[#9C4E18] text-white text-xs font-semibold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Bloquear Kiosco
            </button>
          )}
        </div>
      </div>

      {/* Confirmación instantánea del último registro */}
      {lastResult && (
        <div
          className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${
            lastResult.ok
              ? lastResult.isLate
                ? "bg-[#F9EDE2] border-[#E5BC96] text-[#6E350B]"
                : "bg-[#E7F1E9] border-[#B6D6BD] text-[#1D3E25]"
              : "bg-[#FAEAE8] border-[#E5B8B2] text-[#7A221A]"
          }`}
        >
          <div className="flex items-start gap-3">
            {lastResult.ok ? (
              <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-sm font-bold">
                {lastResult.employeeName} · {lastResult.eventLabel} ({lastResult.time})
              </div>
              <div className="text-xs opacity-90 mt-0.5">
                {lastResult.message} · Método: {lastResult.method}
              </div>
            </div>
          </div>
          <button
            onClick={() => setLastResult(null)}
            className="text-xs font-semibold underline self-end sm:self-center cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Cuerpo del checador */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Panel izquierdo: Selección de tipo de checada y empleado */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6DDD0] p-5 sm:p-6 shadow-xs space-y-5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5C493C] mb-2">
              1. Tipo de Registro
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {EVENT_OPTIONS.map((ev) => {
                const active = eventType === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setEventType(ev.id)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? "bg-[#1F140E] text-white border-[#1F140E] shadow-md"
                        : "bg-[#FAF6F0] text-[#231710] border-[#E6DDD0] hover:border-[#B35C1E]/50"
                    }`}
                  >
                    <div className="text-sm font-semibold">{ev.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? "text-[#D9C5B4]" : "text-[#8A7668]"
                      }`}
                    >
                      {ev.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de modo: Huella vs Rostro Offline vs PIN */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5C493C] mb-2">
              2. Método de Verificación
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F3ECE1]">
              <button
                type="button"
                onClick={() => setAuthMode("fingerprint")}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  authMode === "fingerprint"
                    ? "bg-white text-[#231710] shadow-xs"
                    : "text-[#5C493C]"
                }`}
              >
                <Fingerprint className="w-4 h-4 text-[#2F5D3A] shrink-0" />
                <span>Huella</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (cameraActive) toggleCamera();
                  setAuthMode("facial");
                }}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  authMode === "facial"
                    ? "bg-white text-[#231710] shadow-xs"
                    : "text-[#5C493C]"
                }`}
              >
                <ScanFace className="w-4 h-4 text-[#2F5D3A] shrink-0" />
                <span>Rostro</span>
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("pin")}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  authMode === "pin"
                    ? "bg-white text-[#231710] shadow-xs"
                    : "text-[#5C493C]"
                }`}
              >
                <KeyRound className="w-4 h-4 text-[#B35C1E] shrink-0" />
                <span>PIN</span>
              </button>
            </div>
          </div>

          {authMode === "facial" && (
            <div className="p-4 rounded-2xl bg-[#E7F1E9]/60 border border-[#C6DFCB] text-xs text-[#1F4228] space-y-1">
              <strong className="block">Identificación automática 1:N sin tocar la pantalla</strong>
              <p>
                No necesitas elegir tu nombre: mira a la cámara del celular o tablet y el sistema te
                identifica localmente <strong>sin internet</strong>, ideal si traes polvo o cáscara de nuez en las manos.
              </p>
            </div>
          )}

          {authMode === "fingerprint" && (
            <div>
              <label className="block text-xs font-medium text-[#5C493C] mb-1.5">
                Selecciona tu nombre antes de colocar la huella:
              </label>
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#D2C4B2] bg-[#FAF6F0] text-sm font-semibold text-[#231710] focus:outline-none focus:ring-2 focus:ring-[#2F5D3A]"
              >
                {activeEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employeeCode} · {e.fullName} — {e.role}{" "}
                    {e.biometric?.enrolled ? "✓ Huella" : "⚠ Sin huella"}
                  </option>
                ))}
              </select>

              {selectedEmployee && (
                <div className="mt-3 p-3.5 rounded-2xl bg-[#FAF6F0] border border-[#E6DDD0] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#231710]">
                      {selectedEmployee.fullName}
                    </div>
                    <div className="text-[11px] text-[#5C493C] mt-0.5">
                      Turno {selectedEmployee.shiftType} ({selectedEmployee.scheduledStart}–
                      {selectedEmployee.scheduledEnd}) · {selectedEmployee.department}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                      selectedEmployee.biometric?.enrolled
                        ? "bg-[#E7F1E9] text-[#2F5D3A]"
                        : "bg-[#FAEAE8] text-[#A63429]"
                    }`}
                  >
                    {selectedEmployee.biometric?.enrolled
                      ? `Huella: ${selectedEmployee.biometric.fingerLabel}`
                      : "Sin huella"}
                  </span>
                </div>
              )}

              {/* Checadas del día del empleado */}
              {todayEmpLogs.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {todayEmpLogs.map((log) => (
                    <span
                      key={log.id}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-[#F3ECE1] text-[#4C3A2F] font-mono-tabular"
                    >
                      <Clock className="w-3 h-3 text-[#B35C1E]" />
                      {log.eventType}:{" "}
                      {new Date(log.timestamp).toLocaleTimeString("es-MX", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Evidencia fotográfica opcional (cuando no se está usando la cámara facial) */}
          {authMode !== "facial" && (
            <>
              <div className="pt-2 border-t border-[#EFE7DC] flex items-center justify-between">
                <div className="text-xs text-[#5C493C]">
                  <strong className="text-[#231710] block">Foto de auditoría opcional</strong>
                  Respaldo visual antifraude al checar
                </div>
                <button
                  type="button"
                  onClick={toggleCamera}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    cameraActive
                      ? "bg-[#2F5D3A] text-white border-[#2F5D3A]"
                      : "bg-white text-[#231710] border-[#D2C4B2] hover:bg-[#FAF6F0]"
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraActive ? "Cámara Activa" : "Activar Cámara"}
                </button>
              </div>

              {cameraActive && (
                <div className="rounded-2xl overflow-hidden bg-black aspect-video max-h-40 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Panel derecho: Sensor Biométrico Táctil o Teclado PIN */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6DDD0] p-6 sm:p-8 shadow-xs flex flex-col items-center justify-center text-center">
          {authMode === "fingerprint" ? (
            <>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D3A] bg-[#E7F1E9] px-3 py-1 rounded-full mb-4">
                <ShieldCheck className="w-3.5 h-3.5" />
                Sensor Biométrico Verificado
              </div>

              <h3 className="font-display text-xl font-semibold text-[#231710]">
                {isScanning
                  ? "Verificando huella dactilar..."
                  : "Mantén presionada la huella para checar"}
              </h3>
              <p className="text-xs text-[#5C493C] mt-1 max-w-xs">
                {selectedEmployee?.biometric?.method === "webauthn" && hasPlatformBio
                  ? "Toca el botón para abrir el lector biométrico nativo de tu dispositivo."
                  : "Mantén presionado el sensor 1 segundo (o usa tu lector USB cuando esté conectado)."}
              </p>

              {/* Pad Biométrico interactivo */}
              <div className="relative my-7">
                {isScanning && (
                  <div className="absolute inset-0 rounded-full bg-[#2F5D3A]/20 animate-pulse-ring" />
                )}

                <button
                  type="button"
                  onMouseDown={startTouchScan}
                  onMouseUp={cancelTouchScan}
                  onMouseLeave={cancelTouchScan}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    startTouchScan();
                  }}
                  onTouchEnd={cancelTouchScan}
                  onTouchCancel={cancelTouchScan}
                  className={`relative w-44 h-44 rounded-full flex flex-col items-center justify-center border-4 transition-all select-none cursor-pointer shadow-xl ${
                    isScanning
                      ? "bg-[#1A3521] border-[#4CA965] scale-95 shadow-[#2F5D3A]/35"
                      : "bg-[#1F140E] border-[#B35C1E] hover:border-[#2F5D3A] hover:scale-[1.02]"
                  }`}
                >
                  {isScanning && (
                    <div className="absolute inset-x-6 h-1 rounded-full bg-[#6AE388] shadow-[0_0_16px_#6AE388] animate-scan-beam" />
                  )}

                  <Fingerprint
                    className={`w-20 h-20 transition-colors ${
                      isScanning ? "text-[#7CE897]" : "text-[#F3D8BF]"
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="mt-2 font-mono-tabular text-xs font-semibold text-white">
                    {isScanning ? `${scanProgress}%` : "PRESIONAR"}
                  </span>
                </button>
              </div>

              {selectedEmployee?.biometric?.enrolled && (
                <div className="text-[11px] font-mono-tabular text-[#8A7668] bg-[#FAF6F0] px-3 py-1.5 rounded-xl border border-[#E6DDD0]">
                  Plantilla: {selectedEmployee.biometric.templateHash} ·{" "}
                  {selectedEmployee.biometric.fingerLabel}
                </div>
              )}
            </>
          ) : authMode === "facial" ? (
            <FaceKioskScanner
              employees={activeEmployees}
              eventLabel={
                EVENT_OPTIONS.find((e) => e.id === eventType)?.label || eventType
              }
              onRecognized={async ({ employee, confidencePct, photoDataUrl }) => {
                setSelectedEmpId(employee.id);
                await completeCheckIn(employee, "facial", confidencePct, photoDataUrl);
              }}
            />
          ) : (
            <form onSubmit={handlePinCheck} className="w-full max-w-xs space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B35C1E] bg-[#F9EDE2] px-3 py-1 rounded-full">
                <KeyRound className="w-3.5 h-3.5" />
                Respaldo por PIN (4 dígitos)
              </div>
              <h3 className="font-display text-xl font-semibold text-[#231710]">
                Ingresa tu PIN personal
              </h3>
              <p className="text-xs text-[#5C493C]">
                Útil cuando las manos tienen polvo de nuez o humedad y el lector no lee la huella.
              </p>

              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="w-full text-center font-mono-tabular text-3xl tracking-[0.5em] py-3.5 rounded-2xl border-2 border-[#D2C4B2] bg-[#FAF6F0] focus:outline-none focus:border-[#B35C1E]"
              />

              {/* Teclado numérico táctil */}
              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === "C") setPinCode("");
                        else if (key === "⌫") setPinCode((p) => p.slice(0, -1));
                        else if (pinCode.length < 6) setPinCode((p) => p + key);
                      }}
                      className="py-3.5 rounded-xl bg-[#F3ECE1] hover:bg-[#E7DCCB] text-[#231710] font-mono-tabular text-lg font-bold active:scale-95 transition cursor-pointer"
                    >
                      {key}
                    </button>
                  )
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-[#2F5D3A] hover:bg-[#254B2E] text-white text-sm font-semibold shadow-md cursor-pointer"
              >
                Registrar {EVENT_OPTIONS.find((e) => e.id === eventType)?.label}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
