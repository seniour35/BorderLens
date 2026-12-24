import { invoke } from "@tauri-apps/api/core";

export interface WormSealResult {
  algorithm: string;
  sha256: string;
  sealed_at_unix: number;
  worm_status: string;
}

export interface WormAuditEntry {
  seq: number;
  algorithm: string;
  payload_sha256: string;
  prev_entry_hash: string;
  entry_hash: string;
  sealed_at_unix: number;
  worm_status: string;
}

export interface WormVerifyReport {
  valid: boolean;
  total_entries: number;
  log_path: string;
  reason: string;
}

export async function pingDesktopBackend(): Promise<string> {
  try {
    return await invoke<string>("borderlens_ping");
  } catch {
    return "Tarayıcı modu (Tauri köprüsü aktif değil)";
  }
}

export async function sealComplianceRecord(payload: unknown): Promise<WormSealResult> {
  const serialized = JSON.stringify(payload);
  try {
    return await invoke<WormSealResult>("seal_compliance_record", { payload: serialized });
  } catch {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return {
      algorithm: "SHA-256 (WebCrypto Fallback)",
      sha256: hex,
      sealed_at_unix: Math.floor(Date.now() / 1000),
      worm_status: "PREVIEW_ONLY"
    };
  }
}

export async function appendWormAuditEntry(payload: unknown): Promise<WormAuditEntry | null> {
  const serialized = JSON.stringify(payload);
  try {
    return await invoke<WormAuditEntry>("append_worm_audit_entry", { payload: serialized });
  } catch {
    return null;
  }
}

export async function verifyWormAuditChain(): Promise<WormVerifyReport | null> {
  try {
    return await invoke<WormVerifyReport>("verify_worm_audit_chain");
  } catch {
    return null;
  }
}

export async function listWormAuditEntries(): Promise<WormAuditEntry[]> {
  try {
    return await invoke<WormAuditEntry[]>("list_worm_audit_entries");
  } catch {
    return [];
  }
}
