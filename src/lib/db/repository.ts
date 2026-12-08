import { FullBackupSnapshot } from "@/types";
import { IndexedDbStore } from "./indexeddb";

export type StorageBackendMode = "local" | "supabase";

export function getActiveStorageMode(): StorageBackendMode {
  const mode = process.env.NEXT_PUBLIC_STORAGE_MODE;
  if (
    mode === "supabase" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return "supabase";
  }
  return "local";
}

/**
 * Capa de sincronización con respaldo en servidor Next.js (modo local full-stack)
 * o con Supabase REST cuando el cliente apruebe la migración a la nube.
 */
export async function syncLocalToServerBackup(): Promise<{
  ok: boolean;
  message: string;
  syncedAt?: string;
}> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      ok: false,
      message: "Sin conexión a internet. Los cambios permanecen seguros en IndexedDB local.",
    };
  }

  try {
    const snapshot = await IndexedDbStore.exportSnapshot();
    const res = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });

    if (!res.ok) {
      return {
        ok: false,
        message: "El servidor local no respondió; tus datos siguen guardados en el dispositivo.",
      };
    }

    const data = (await res.json()) as { ok: boolean; savedAt?: string; message?: string };
    if (data.ok) {
      await IndexedDbStore.clearSyncQueue();
      return {
        ok: true,
        syncedAt: data.savedAt,
        message: "Respaldo sincronizado correctamente con el servidor local.",
      };
    }
    return { ok: false, message: data.message || "Error al sincronizar respaldo." };
  } catch {
    return {
      ok: false,
      message: "Modo sin conexión activo. Los datos se sincronizarán al recuperar conexión.",
    };
  }
}

export async function pullFromServerBackup(): Promise<{
  ok: boolean;
  snapshot?: FullBackupSnapshot;
  message: string;
}> {
  try {
    const res = await fetch("/api/backup", { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, message: "No se encontró respaldo previo en el servidor." };
    }
    const data = (await res.json()) as {
      ok: boolean;
      snapshot?: FullBackupSnapshot;
      message?: string;
    };
    if (data.ok && data.snapshot) {
      return { ok: true, snapshot: data.snapshot, message: "Respaldo recuperado del servidor." };
    }
    return { ok: false, message: data.message || "Sin respaldo disponible." };
  } catch {
    return { ok: false, message: "No hay conexión con el servidor en este momento." };
  }
}

export { IndexedDbStore as Repository };
