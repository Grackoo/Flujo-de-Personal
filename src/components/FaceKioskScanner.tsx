"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Employee } from "@/types";
import {
  captureVideoFrameDataUrl,
  detectFaceDescriptorFromVideo,
  FaceMatchResult,
  loadOfflineFaceModels,
  matchFaceAgainstEmployees,
} from "@/lib/faceRecognition";

interface FaceKioskScannerProps {
  employees: Employee[];
  eventLabel: string;
  onRecognized: (params: {
    employee: Employee;
    confidencePct: number;
    photoDataUrl?: string;
  }) => Promise<void>;
}

export function FaceKioskScanner({
  employees,
  eventLabel,
  onRecognized,
}: FaceKioskScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastMatchIdRef = useRef<string | null>(null);
  const consecutiveHitsRef = useRef(0);
  const cooldownUntilRef = useRef(0);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [scanningNow, setScanningNow] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>(
    "Coloca tu rostro dentro del óvalo para identificarte"
  );
  const [currentMatch, setCurrentMatch] = useState<FaceMatchResult | null>(null);

  const enrolledFaceCount = useMemo(
    () =>
      employees.filter(
        (e) => e.status === "activo" && Boolean(e.faceProfile?.enrolled)
      ).length,
    [employees]
  );

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      setErrorMsg(null);
      setCameraReady(false);

      try {
        await loadOfflineFaceModels();
        if (!cancelled) setModelsReady(true);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            "No se pudieron cargar los modelos faciales offline (/models)."
          );
        }
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setErrorMsg(
            "El navegador bloqueó el acceso a la cámara. En teléfonos móviles abre la app usando HTTPS o localhost."
          );
        }
        return;
      }

      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            "No se pudo activar la cámara. Verifica permisos del navegador o usa Huella / PIN."
          );
        }
      }
    }

    boot();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  const runSingleScan = useCallback(
    async (manualTrigger = false) => {
      if (
        !videoRef.current ||
        !modelsReady ||
        !cameraReady ||
        busyRef.current ||
        enrolledFaceCount === 0
      ) {
        return;
      }
      if (!manualTrigger && Date.now() < cooldownUntilRef.current) {
        return;
      }

      busyRef.current = true;
      if (manualTrigger) setScanningNow(true);

      try {
        const detected = await detectFaceDescriptorFromVideo(videoRef.current);
        if (!detected) {
          consecutiveHitsRef.current = 0;
          lastMatchIdRef.current = null;
          setCurrentMatch(null);
          setLiveStatus(
            manualTrigger
              ? "No se detectó ningún rostro frente a la cámara."
              : "Esperando rostro dentro del óvalo..."
          );
          return;
        }

        const match = matchFaceAgainstEmployees(detected.descriptor, employees, 0.52);
        if (!match) {
          consecutiveHitsRef.current = 0;
          lastMatchIdRef.current = null;
          setCurrentMatch(null);
          setLiveStatus(
            "Rostro detectado pero no coincide con ningún empleado registrado."
          );
          return;
        }

        setCurrentMatch(match);

        if (manualTrigger) {
          const photo = captureVideoFrameDataUrl(videoRef.current, 240);
          cooldownUntilRef.current = Date.now() + 4500;
          setLiveStatus(
            `Identificado: ${match.employee.fullName} (${match.confidencePct}%)`
          );
          await onRecognized({
            employee: match.employee,
            confidencePct: match.confidencePct,
            photoDataUrl: photo,
          });
          return;
        }

        // En escaneo automático pedimos 2 cuadros seguidos coincidentes para evitar falsos positivos
        if (lastMatchIdRef.current === match.employee.id) {
          consecutiveHitsRef.current += 1;
        } else {
          lastMatchIdRef.current = match.employee.id;
          consecutiveHitsRef.current = 1;
        }

        if (consecutiveHitsRef.current >= 2) {
          consecutiveHitsRef.current = 0;
          lastMatchIdRef.current = null;
          cooldownUntilRef.current = Date.now() + 5000;
          const photo = captureVideoFrameDataUrl(videoRef.current, 240);
          setLiveStatus(
            `Checada registrada: ${match.employee.fullName} (${match.confidencePct}%)`
          );
          await onRecognized({
            employee: match.employee,
            confidencePct: match.confidencePct,
            photoDataUrl: photo,
          });
        } else {
          setLiveStatus(
            `Confirmando a ${match.employee.fullName.split(" ")[0]} (${match.confidencePct}%)...`
          );
        }
      } catch {
        // Silenciar fallos intermitentes de frame
      } finally {
        busyRef.current = false;
        if (manualTrigger) setScanningNow(false);
      }
    },
    [cameraReady, employees, enrolledFaceCount, modelsReady, onRecognized]
  );

  // Escaneo automático continuo (cada 850ms) cuando está activo
  useEffect(() => {
    if (!autoScan || !modelsReady || !cameraReady || enrolledFaceCount === 0) {
      return;
    }
    const timer = setInterval(() => {
      runSingleScan(false);
    }, 850);
    return () => clearInterval(timer);
  }, [autoScan, modelsReady, cameraReady, enrolledFaceCount, runSingleScan]);

  return (
    <div className="w-full space-y-4 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D3A] bg-[#E7F1E9] px-3 py-1 rounded-full">
          <ShieldCheck className="w-3.5 h-3.5" />
          Reconocimiento Facial 100% Offline
        </span>
        <span className="text-[11px] font-mono-tabular px-2.5 py-1 rounded-full bg-[#F3ECE1] text-[#5C493C]">
          {enrolledFaceCount} rostro(s) registrados
        </span>
      </div>

      {enrolledFaceCount === 0 && (
        <div className="p-3.5 rounded-2xl bg-[#F9EDE2] border border-[#EBCBB0] text-xs text-[#6E350B] text-left">
          <strong>Aún no hay rostros enrolados:</strong> ve a{" "}
          <strong>Personal y Huellas</strong> y presiona <em>“Registrar Rostro”</em> en los
          trabajadores que quieras identificar automáticamente con la cámara.
        </div>
      )}

      {/* Visor en vivo */}
      <div className="relative rounded-3xl overflow-hidden bg-[#160F0B] aspect-[4/3] max-h-80 mx-auto border-2 border-[#D2C4B2] shadow-inner flex items-center justify-center">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`w-full h-full object-cover ${
            facingMode === "user" ? "-scale-x-100" : ""
          } ${cameraReady ? "opacity-100" : "opacity-0"}`}
        />

        {/* Marco facial dinámico */}
        {cameraReady && !errorMsg && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className={`w-44 h-56 rounded-[50%] border-2 transition-colors ${
                currentMatch
                  ? "border-[#6AE388] shadow-[0_0_24px_rgba(106,227,136,0.45)]"
                  : "border-dashed border-[#F3D8BF]/85"
              }`}
            />
          </div>
        )}

        {/* Etiqueta inferior del empleado reconocido */}
        {currentMatch && cameraReady && (
          <div className="absolute bottom-3 inset-x-3 bg-[#1A3521]/90 text-white px-3.5 py-2 rounded-2xl border border-[#4CA965] flex items-center justify-between gap-2 text-left">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-[#7CE897] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {currentMatch.employee.fullName}
                </div>
                <div className="text-[10px] text-[#BFEFD0]">
                  {currentMatch.employee.employeeCode} · Coincidencia{" "}
                  {currentMatch.confidencePct}%
                </div>
              </div>
            </div>
            <CheckCircle2 className="w-5 h-5 text-[#7CE897] shrink-0" />
          </div>
        )}

        {/* Botón girar cámara */}
        {cameraReady && (
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === "user" ? "environment" : "user"))
            }
            className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Girar cámara
          </button>
        )}

        {/* Estado inicial */}
        {(!modelsReady || !cameraReady) && !errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-4">
            <Loader2 className="w-7 h-7 animate-spin text-[#F3D8BF] mb-2" />
            <p className="text-xs font-medium">
              {!modelsReady
                ? "Cargando modelos de IA facial locales (sin internet)..."
                : "Iniciando cámara del dispositivo..."}
            </p>
          </div>
        )}

        {/* Error */}
        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-5 bg-[#231710] text-[#FAF6F0]">
            <AlertTriangle className="w-8 h-8 text-[#F8C291] mb-2" />
            <p className="text-xs leading-relaxed">{errorMsg}</p>
          </div>
        )}
      </div>

      {/* Estado y controles */}
      <p className="text-xs font-medium text-[#5C493C]">{liveStatus}</p>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={
            !modelsReady ||
            !cameraReady ||
            scanningNow ||
            enrolledFaceCount === 0 ||
            Boolean(errorMsg)
          }
          onClick={() => runSingleScan(true)}
          className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-[#2F5D3A] hover:bg-[#244A2D] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md cursor-pointer"
        >
          {scanningNow ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ScanFace className="w-4 h-4" />
          )}
          Identificar y Registrar {eventLabel}
        </button>

        <button
          type="button"
          onClick={() => setAutoScan((v) => !v)}
          className={`w-full sm:w-auto px-4 py-3 rounded-2xl text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
            autoScan
              ? "bg-[#FAF6F0] border-[#2F5D3A] text-[#2F5D3A]"
              : "bg-white border-[#D2C4B2] text-[#5C493C]"
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          {autoScan ? "Auto-detección: Activa" : "Auto-detección: Manual"}
        </button>
      </div>
    </div>
  );
}
