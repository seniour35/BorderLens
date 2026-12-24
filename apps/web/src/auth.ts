export type PlanTier = "free" | "pro" | "enterprise";

export interface SessionState {
  email: string;
  orgName: string;
  plan: PlanTier;
  licenseKey: string;
  expiresAt: number; // unix ms
  signedInAt: number;
  signature: string;
  verified: boolean;
}

const STORAGE_KEY = "borderlens.session.v2";
const PEPPER = "bl-worm-license-salt-2026";

function fallbackDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export async function computeSessionSignature(
  email: string,
  orgName: string,
  plan: PlanTier,
  licenseKey: string,
  expiresAt: number,
  signedInAt: number
): Promise<string> {
  const payload = `${email.toLowerCase()}|${orgName}|${plan}|${licenseKey}|${expiresAt}|${signedInAt}|${PEPPER}`;
  if (globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(payload);
    const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return fallbackDigest(payload);
}

export function isValidLicenseKey(plan: PlanTier, licenseKey: string): boolean {
  if (plan === "free") return true;
  const trimmed = licenseKey.trim().toUpperCase();
  if (plan === "pro") return /^BL-PRO-[A-Z0-9]{4,}-[A-Z0-9]{4,}$/.test(trimmed);
  return /^BL-ENT-[A-Z0-9]{4,}-[A-Z0-9]{4,}$/.test(trimmed);
}

export function defaultFreeSession(): SessionState {
  return {
    email: "demo@borderlens.local",
    orgName: "Demo Gümrük & Uyum",
    plan: "free",
    licenseKey: "",
    expiresAt: 0,
    signedInAt: Date.now(),
    signature: "",
    verified: true
  };
}

export async function createSignedSession(
  email: string,
  orgName: string,
  requestedPlan: PlanTier,
  licenseKey: string,
  ttlDays = 30
): Promise<SessionState> {
  const cleanEmail = email.trim() || "demo@borderlens.local";
  const cleanOrg = orgName.trim() || "Demo Gümrük & Uyum";
  const cleanKey = licenseKey.trim().toUpperCase();
  const signedInAt = Date.now();

  if (requestedPlan === "free" || !isValidLicenseKey(requestedPlan, cleanKey)) {
    const freeBase = defaultFreeSession();
    const signature = await computeSessionSignature(
      cleanEmail,
      cleanOrg,
      "free",
      "",
      0,
      signedInAt
    );
    return {
      ...freeBase,
      email: cleanEmail,
      orgName: cleanOrg,
      signedInAt,
      signature,
      verified: requestedPlan === "free"
    };
  }

  const expiresAt = signedInAt + ttlDays * 24 * 60 * 60 * 1000;
  const signature = await computeSessionSignature(
    cleanEmail,
    cleanOrg,
    requestedPlan,
    cleanKey,
    expiresAt,
    signedInAt
  );

  return {
    email: cleanEmail,
    orgName: cleanOrg,
    plan: requestedPlan,
    licenseKey: cleanKey,
    expiresAt,
    signedInAt,
    signature,
    verified: true
  };
}

export async function loadVerifiedSession(): Promise<SessionState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultFreeSession();

    const parsed = JSON.parse(raw) as Partial<SessionState>;
    const email = typeof parsed.email === "string" ? parsed.email : "demo@borderlens.local";
    const orgName = typeof parsed.orgName === "string" ? parsed.orgName : "Demo Gümrük & Uyum";
    const plan: PlanTier =
      parsed.plan === "pro" || parsed.plan === "enterprise" ? parsed.plan : "free";
    const licenseKey = typeof parsed.licenseKey === "string" ? parsed.licenseKey : "";
    const expiresAt = typeof parsed.expiresAt === "number" ? parsed.expiresAt : 0;
    const signedInAt = typeof parsed.signedInAt === "number" ? parsed.signedInAt : 0;
    const signature = typeof parsed.signature === "string" ? parsed.signature : "";

    if (plan === "free") {
      return {
        email,
        orgName,
        plan: "free",
        licenseKey: "",
        expiresAt: 0,
        signedInAt,
        signature,
        verified: true
      };
    }

    const expected = await computeSessionSignature(
      email,
      orgName,
      plan,
      licenseKey,
      expiresAt,
      signedInAt
    );

    const expired = expiresAt <= Date.now();
    const keyOk = isValidLicenseKey(plan, licenseKey);
    const sigOk = signature.length > 0 && signature === expected;

    if (!expired && keyOk && sigOk) {
      return {
        email,
        orgName,
        plan,
        licenseKey,
        expiresAt,
        signedInAt,
        signature,
        verified: true
      };
    }

    return {
      email,
      orgName,
      plan: "free",
      licenseKey: "",
      expiresAt: 0,
      signedInAt,
      signature: "",
      verified: false
    };
  } catch {
    return defaultFreeSession();
  }
}

export function saveSession(state: SessionState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
