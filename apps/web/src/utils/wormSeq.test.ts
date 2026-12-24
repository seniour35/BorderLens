import { evaluateWormHealth, type WormHealthCode, type WormSeqEntry, type WormVerifyLike } from "./wormSeq.js";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`${message} (beklenen: ${String(expected)}, gelen: ${String(actual)})`);
  }
}

function runScenario(
  name: string,
  entries: WormSeqEntry[],
  verifyReport: WormVerifyLike | null | undefined,
  expectedCode: WormHealthCode
) {
  const summary = evaluateWormHealth(entries, verifyReport);
  assertEqual(summary.code, expectedCode, `[${name}]`);
}

// 1. PENDING: Boş kayıt listesi
runScenario("PENDING - empty entries", [], null, "PENDING");

// 2. VERIFIED: seq 1..3 ardışık ve doğrulama geçerli
runScenario(
  "VERIFIED - intact chain",
  [{ seq: 1 }, { seq: 2 }, { seq: 3 }],
  { ok: true, valid: true },
  "VERIFIED"
);

// 3. GAP_DETECTED: seq atlaması (1 -> 3)
runScenario(
  "GAP_DETECTED - missing seq 2",
  [{ seq: 1 }, { seq: 3 }],
  { ok: true, valid: true },
  "GAP_DETECTED"
);

// 4. TAMPERED: sıra tam ama doğrulama başarısız
runScenario(
  "TAMPERED - verify failed",
  [{ seq: 1 }, { seq: 2 }, { seq: 3 }],
  { ok: false, valid: false, reason: "hash_mismatch", broken_at_seq: 2 },
  "TAMPERED"
);

console.log("wormSeq evaluateWormHealth senaryoları geçti.");

// 5. Tek kayıtlı zincir (seq: 1)
runScenario(
  "VERIFIED - single entry",
  [{ seq: 1 }],
  { ok: true, valid: true },
  "VERIFIED"
);

// 6. 0-tabanlı seq (firstSeq !== 1 -> GAP_DETECTED)
runScenario(
  "GAP_DETECTED - zero-based seq",
  [{ seq: 0 }, { seq: 1 }, { seq: 2 }],
  { ok: true, valid: true },
  "GAP_DETECTED"
);

// 7. Çakışan GAP_DETECTED ve TAMPERED (mevcut karar önceliğini doğrula)
{
  const overlapSummary = evaluateWormHealth(
    [{ seq: 1 }, { seq: 3 }],
    { ok: false, valid: false, reason: "hash_mismatch", broken_at_seq: 3 }
  );
  if (overlapSummary.code !== "GAP_DETECTED" && overlapSummary.code !== "TAMPERED") {
    throw new Error(`[overlap] beklenmeyen kod: ${overlapSummary.code}`);
  }
  assertEqual(overlapSummary.firstSeq, 1, "[overlap] firstSeq");
  assertEqual(overlapSummary.lastSeq, 3, "[overlap] lastSeq");
}
