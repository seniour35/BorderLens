export type WormHealthCode = "VERIFIED" | "GAP_DETECTED" | "TAMPERED" | "PENDING";

export interface WormSeqEntry {
  seq?: number | null;
}

export interface WormVerifyLike {
  ok?: boolean;
  valid?: boolean;
  reason?: string | null;
  broken_at_seq?: number | null;
}

export interface WormHealthSummary {
  code: WormHealthCode;
  label: string;
  badgeText: string;
  detail: string;
  tone: "ok" | "warn" | "bad" | "muted";
  firstSeq: number | null;
  lastSeq: number | null;
}

export function evaluateWormHealth(
  entries: WormSeqEntry[],
  verifyReport?: WormVerifyLike | null
): WormHealthSummary {
  const seqs = entries
    .map((e) => (typeof e.seq === "number" && Number.isFinite(e.seq) ? e.seq : null))
    .filter((n): n is number => n !== null);

  const firstSeq = seqs.length > 0 ? seqs[0] : null;
  const lastSeq = seqs.length > 0 ? seqs[seqs.length - 1] : null;
  const rangeText =
    firstSeq !== null && lastSeq !== null ? `SEQ #${firstSeq}..#${lastSeq}` : "SEQ #0";

  const backendValid =
    verifyReport == null
      ? true
      : typeof verifyReport.ok === "boolean"
        ? verifyReport.ok
        : typeof verifyReport.valid === "boolean"
          ? verifyReport.valid
          : true;

  if (entries.length === 0) {
    return {
      code: "PENDING",
      label: "BEKLEMEDE",
      badgeText: "SEQ #0",
      detail: "0 append-only blok",
      tone: "muted",
      firstSeq: null,
      lastSeq: null,
    };
  }

  // Sıra / başlangıç kontrolü
  let hasGap = firstSeq !== 1;
  if (!hasGap) {
    for (let i = 1; i < seqs.length; i++) {
      if (seqs[i] !== seqs[i - 1] + 1) {
        hasGap = true;
        break;
      }
    }
  }

  if (!backendValid) {
    const seqHint =
      verifyReport?.broken_at_seq != null ? ` (seq #${verifyReport.broken_at_seq})` : "";
    return {
      code: "TAMPERED",
      label: "BOZUK ZİNCİR",
      badgeText: `${rangeText} · HASH`,
      detail: verifyReport?.reason || `Hash/prev_entry_hash uyuşmazlığı${seqHint}`,
      tone: "bad",
      firstSeq,
      lastSeq,
    };
  }

  if (hasGap) {
    return {
      code: "GAP_DETECTED",
      label: "SEQ KOPUK",
      badgeText: rangeText,
      detail: "Sıra veya başlangıç numarasında atlama tespit edildi",
      tone: "warn",
      firstSeq,
      lastSeq,
    };
  }

  return {
    code: "VERIFIED",
    label: "GEÇERLİ",
    badgeText: rangeText,
    detail: `${entries.length} append-only blok`,
    tone: "ok",
    firstSeq,
    lastSeq,
  };
}
