import { BiometricMethod, BiometricProfile, Employee } from "@/types";

export interface BiometricCapabilities {
  webAuthnAvailable: boolean;
  platformAuthenticatorAvailable: boolean;
  vibrationAvailable: boolean;
}

export async function detectBiometricCapabilities(): Promise<BiometricCapabilities> {
  if (typeof window === "undefined") {
    return {
      webAuthnAvailable: false,
      platformAuthenticatorAvailable: false,
      vibrationAvailable: false,
    };
  }

  const webAuthnAvailable =
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials !== "undefined";

  let platformAuthenticatorAvailable = false;
  if (webAuthnAvailable && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    try {
      platformAuthenticatorAvailable =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      platformAuthenticatorAvailable = false;
    }
  }

  return {
    webAuthnAvailable,
    platformAuthenticatorAvailable,
    vibrationAvailable: typeof navigator.vibrate === "function",
  };
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function generateTemplateHash(seedText: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(seedText);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    const hex = Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    return `FP-${hex}`;
  }
  return `FP-${Math.random().toString(16).slice(2, 14).toUpperCase()}`;
}

/**
 * Enrola la huella usando biometría nativa del dispositivo (Windows Hello / Android / Touch ID)
 */
export async function enrollWebAuthnFingerprint(
  employee: Pick<Employee, "id" | "employeeCode" | "fullName">,
  fingerLabel: string
): Promise<BiometricProfile> {
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userIdBytes = new TextEncoder().encode(employee.id);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: "La Ciénega · Control Biométrico",
        id: window.location.hostname || "localhost",
      },
      user: {
        id: userIdBytes,
        name: employee.employeeCode,
        displayName: employee.fullName,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 45000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("El enrolamiento biométrico fue cancelado.");
  }

  const credentialId = bufferToBase64Url(credential.rawId);
  const templateHash = await generateTemplateHash(`${employee.id}:${credentialId}`);

  if (navigator.vibrate) navigator.vibrate([40, 30, 60]);

  return {
    enrolled: true,
    method: "webauthn",
    credentialId,
    templateHash,
    fingerLabel,
    enrolledAt: new Date().toISOString(),
  };
}

/**
 * Verifica una huella WebAuthn previamente enrolada en este dispositivo
 */
export async function verifyWebAuthnFingerprint(
  credentialId: string
): Promise<{ verified: boolean; score: number }> {
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: base64UrlToUint8Array(credentialId),
          type: "public-key",
        },
      ],
      userVerification: "required",
      timeout: 45000,
    },
  });

  if (!assertion) {
    return { verified: false, score: 0 };
  }

  if (navigator.vibrate) navigator.vibrate(60);
  return { verified: true, score: 100 };
}

/**
 * Enrolamiento mediante sensor interactivo (Demo / Kiosco sin hardware USB dedicado)
 * o puente futuro USB (DigitalPersona / ZKTeco)
 */
export async function enrollSimulatedFingerprint(
  employee: Pick<Employee, "id" | "employeeCode" | "fullName">,
  fingerLabel: string,
  method: BiometricMethod = "simulador"
): Promise<BiometricProfile> {
  const templateHash = await generateTemplateHash(
    `${employee.id}:${employee.employeeCode}:${fingerLabel}:${Date.now()}`
  );
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate([40, 20, 50]);
  }
  return {
    enrolled: true,
    method,
    templateHash,
    fingerLabel,
    enrolledAt: new Date().toISOString(),
  };
}

/**
 * Comprueba si existe un servicio local de lector USB (ej. DigitalPersona / ZKTeco WebSocket Bridge)
 */
export function probeUsbScannerBridge(wsUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !wsUrl) {
      resolve(false);
      return;
    }
    try {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        resolve(false);
      }, 1200);
      ws.onopen = () => {
        clearTimeout(timer);
        ws.close();
        resolve(true);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
    } catch {
      resolve(false);
    }
  });
}
