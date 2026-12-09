"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  X,
  AlertTriangle,
} from "lucide-react";
import { Employee, FaceProfile } from "@/types";
import {
  buildFaceProfile,
  captureVideoFrameDataUrl,
  detectFaceDescriptorFromVideo,
  loadOfflineFaceModels,
} from "@/lib/faceRecognition";

interface FaceEnrollModalProps {
  employee: Employee;
  onClose: () => void;
  onEnrolled: (profile: FaceProfile) => Promise<void>;
}

const STEP_HINTS = [
  "Toma 1 de 3: Mira directamente a la cámara con buena luz.",
  "Toma 2 de 3: Gira ligeramente el rostro hacia la izquierda.",
  "Toma 3 de 3: Gira ligeramente el rostro hacia la derecha.",
];

export function FaceEnrollModal({
  employee,
  onClose,
  onEnrolled,
}: FaceEnrollModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [statusHint, setStatusHint] = useState<string | null>(null);

  const [samples, setSamples] = useState<number[][]>([]);
  const [thumbnail, setThumbnail] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setErrorMsg(null);
      setCameraReady(false);

      // Cargar modelos locales offline
      try {
        await loadOfflineFaceModels();
        if (!cancelled) setModelsReady(true);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            "No se pudieron cargar los modelos locales de reconocimiento facial (/models)."
          );
        }
        return;
      }

      // Abrir cámara
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setErrorMsg(
            "Tu navegador no permite acceso a la cámara en esta dirección. En celulares recuerda abrir el sistema por HTTPS o localhost."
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
            "Permiso de cámara denegado o cámara ocupada. Autoriza la cámara en tu navegador e intenta nuevamente."
          );
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  const handleCaptureSample = async () => {
    if (!videoRef.current || !modelsReady || !cameraReady || capturing) return;
    setCapturing(true);
    setStatusHint("Analizando rasgos faciales localmente...");

    try {
      const detected = await detectFaceDescriptorFromVideo(videoRef.current);
      if (!detected) {
        setStatusHint(
          "No se detectó un rostro claro. Acércate un poco, evita contraluz y vuelve a tocar."
        );
        setCapturing(false);
        return;
      }

      const nextSamples = [...samples, detected.descriptor];
      const nextThumb = thumbnail || captureVideoFrameDataUrl(videoRef.current, 220);
      setSamples(nextSamples);
      setThumbnail(nextThumb);

      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(45);
      }

      if (nextSamples.length >= 3) {
        setStatusHint("Guardando perfil biométrico facial...");
        const profile = buildFaceProfile(nextSamples, nextThumb);
        await onEnrolled(profile);
        onClose();
      } else {
        setStatusHint(
          `Captura ${nextSamples.length}/3 guardada (confianza ${Math.round(
            detected.detectionScore * 100
          )}%).`
        );
      }
    } catch {
      setStatusHint("Error analizando el cuadro. Intenta de nuevo.");
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 border border-[#E6DDD0] shadow-2xl my-auto">
        <div className="flex items-center justify-between mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D3A] bg-[#E7F1E9] px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            Rostro 100% Offline
          </span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F3ECE1] text-[#5C493C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3 className="font-display text-xl font-semibold text-[#231710]">
          {employee.fullName}
        </h3>
        <p className="text-xs text-[#5C493C] mt-0.5">
          {employee.employeeCode} · {employee.role}
        </p>

        {/* Visor de cámara */}
        <div className="relative mt-4 rounded-2xl overflow-hidden bg-[#160F0B] aspect-[4/3] flex items-center justify-center border-2 border-[#D2C4B2]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover ${
              facingMode === "user" ? "-scale-x-100" : ""
            } ${cameraReady ? "opacity-100" : "opacity-0"}`}
          />

          {/* Guía ovalada facial */}
          {cameraReady && !errorMsg && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-44 h-56 rounded-[50%] border-2 border-dashed border-[#7CE897]/85 shadow-[0_0_0_9999px_rgba(20,12,8,0.35)]" />
            </div>
          )}

          {/* Estado cargando modelos / cámara */}
          {(!modelsReady || !cameraReady) && !errorMsg && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-4 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#F3D8BF] mb-2" />
              <p className="text-xs font-medium">
                {!modelsReady
                  ? "Cargando IA facial local (sin internet)..."
                  : "Encendiendo cámara..."}
              </p>
            </div>
          )}

          {/* Error de cámara */}
          {errorMsg && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-[#231710] text-[#FAF6F0]">
              <AlertTriangle className="w-8 h-8 text-[#F8C291] mb-2" />
              <p className="text-xs leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {/* Botón cambiar cámara frontal/trasera */}
          {cameraReady && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === "user" ? "environment" : "user"))
              }
              className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Cambiar cámara
            </button>
          )}
        </div>

        {/* Progreso de 3 capturas */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className={`h-2 flex-1 rounded-full transition-all ${
                  samples.length >= step ? "bg-[#2F5D3A]" : "bg-[#E6DDD0]"
                }`}
              />
            ))}
          </div>

          <p className="text-xs text-center font-medium text-[#231710]">
            {STEP_HINTS[Math.min(samples.length, 2)]}
          </p>

          {statusHint && (
            <p className="text-[11px] text-center text-[#B35C1E] bg-[#F9EDE2] px-3 py-1.5 rounded-xl">
              {statusHint}
            </p>
          )}
        </div>

        {/* Botón de captura */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={!modelsReady || !cameraReady || capturing || Boolean(errorMsg)}
            onClick={handleCaptureSample}
            className="flex-1 py-3 rounded-2xl bg-[#1F140E] hover:bg-[#2F5D3A] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {capturing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analizando rostro...
              </>
            ) : samples.length === 2 ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Capturar Toma 3/3 y Guardar
              </>
            ) : (
              <>
                <ScanFace className="w-4 h-4" />
                Capturar Toma {samples.length + 1} de 3
              </>
            )}
          </button>
        </div>

        <p className="text-[10px] text-[#8A7668] text-center mt-3 flex items-center justify-center gap-1">
          <Camera className="w-3 h-3" />
          El vector facial (128 valores) se guarda solo en tu base local, sin subir fotos a terceros.
        </p>
      </div>
    </div>
  );
}
