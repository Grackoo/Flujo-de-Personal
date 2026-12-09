"use client";

import { Employee, FaceProfile } from "@/types";

type FaceApiModule = typeof import("@vladmandic/face-api");

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<void> | null = null;

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import("@vladmandic/face-api");
  }
  return faceApiPromise;
}

/**
 * Carga los 3 modelos de IA facial 100% locales desde /models (cacheados offline por el Service Worker)
 */
export async function loadOfflineFaceModels(): Promise<void> {
  if (typeof window === "undefined") return;
  if (!modelsLoadedPromise) {
    modelsLoadedPromise = (async () => {
      const faceapi = await getFaceApi();
      const MODEL_URL = "/models";
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
    })().catch((err) => {
      modelsLoadedPromise = null;
      throw err;
    });
  }
  return modelsLoadedPromise;
}

export interface DetectedFaceResult {
  descriptor: number[];
  box: { x: number; y: number; width: number; height: number };
  detectionScore: number;
}

/**
 * Detecta un rostro en un elemento <video> y calcula su vector biométrico 128-D
 */
export async function detectFaceDescriptorFromVideo(
  video: HTMLVideoElement
): Promise<DetectedFaceResult | null> {
  if (video.readyState < 2 || video.videoWidth === 0) return null;
  await loadOfflineFaceModels();
  const faceapi = await getFaceApi();

  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 320,
    scoreThreshold: 0.5,
  });

  const result = await faceapi
    .detectSingleFace(video, options)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!result) return null;

  const { x, y, width, height } = result.detection.box;
  return {
    descriptor: Array.from(result.descriptor),
    box: { x, y, width, height },
    detectionScore: result.detection.score,
  };
}

/**
 * Promedia múltiples capturas faciales (ej. 3 tomas) para robustez ante cambios de luz
 */
export function averageFaceDescriptors(samples: number[][]): number[] {
  if (samples.length === 0) return [];
  const length = samples[0].length;
  const avg = new Array<number>(length).fill(0);
  for (const s of samples) {
    for (let i = 0; i < length; i++) {
      avg[i] += s[i];
    }
  }
  for (let i = 0; i < length; i++) {
    avg[i] = avg[i] / samples.length;
  }
  return avg;
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export interface FaceMatchResult {
  employee: Employee;
  distance: number;
  confidencePct: number;
}

/**
 * Identificación 1:N completamente offline contra todos los empleados activos con rostro enrolado.
 * Umbral estándar de face-api.js: <= 0.52 indica coincidencia confiable.
 */
export function matchFaceAgainstEmployees(
  probeDescriptor: number[],
  employees: Employee[],
  threshold = 0.52
): FaceMatchResult | null {
  let bestEmployee: Employee | null = null;
  let bestDistance = Infinity;

  for (const emp of employees) {
    if (emp.status !== "activo") continue;
    const fp = emp.faceProfile;
    if (!fp?.enrolled || !Array.isArray(fp.descriptor) || fp.descriptor.length !== 128) {
      continue;
    }
    const dist = euclideanDistance(probeDescriptor, fp.descriptor);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestEmployee = emp;
    }
  }

  if (!bestEmployee || bestDistance > threshold) {
    return null;
  }

  // Convertir distancia euclidiana (0.0 .. 0.52) a porcentaje intuitivo (75% .. 99%)
  const confidencePct = Math.round(
    Math.max(70, Math.min(99, (1 - bestDistance * 0.48) * 100))
  );

  return {
    employee: bestEmployee,
    distance: bestDistance,
    confidencePct,
  };
}

/**
 * Captura una foto ligera del <video> para guardar como miniatura o evidencia de checada
 */
export function captureVideoFrameDataUrl(
  video: HTMLVideoElement,
  maxWidth = 260
): string | undefined {
  if (video.videoWidth === 0 || video.videoHeight === 0) return undefined;
  try {
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.65);
  } catch {
    return undefined;
  }
}

export function buildFaceProfile(
  samples: number[][],
  thumbnailDataUrl?: string
): FaceProfile {
  return {
    enrolled: true,
    descriptor: averageFaceDescriptors(samples),
    samplesCount: samples.length,
    thumbnailDataUrl,
    enrolledAt: new Date().toISOString(),
  };
}
