import { evaluateWormHealth } from "./utils/wormSeq";
import { useEffect, useMemo, useState } from "react";
import { createSignedSession, defaultFreeSession, isValidLicenseKey, loadVerifiedSession, saveSession, type PlanTier, type SessionState } from "./auth";
import { SponsorSlot } from "./SponsorSlot";
import {
  appendWormAuditEntry,
  listWormAuditEntries,
  pingDesktopBackend,
  sealComplianceRecord,
  verifyWormAuditChain,
  type WormAuditEntry,
  type WormSealResult,
  type WormVerifyReport
} from "./tauriBridge";
import { AccountModal } from "./components/AccountModal";

type RiskLevel = "ok" | "warn" | "risk";
type NavTab = "overview" | "matrix" | "worm";

interface ComplianceItem {
  gtip: string;
  product: string;
  regime: "A.TR" | "Serbest Dolaşım" | "TAREKS Ön";
  ceStatus: string;
  risk: RiskLevel;
  dutyRate: number;
  docCompletion: number;
  reformNote: string;
  checks: string[];
}

const ITEMS: ComplianceItem[] = [
  {
    gtip: "8504.40.90.00.00",
    product: "USB-C PD Hızlı Şarj Adaptörü",
    regime: "TAREKS Ön",
    ceStatus: "LVD + EMC + RoHS",
    risk: "warn",
    dutyRate: 3.7,
    docCompletion: 72,
    reformNote: "2026/2027 düşük değerli gönderi muafiyeti değişiminde TAREKS ön bildirimi kontrol edilmeli.",
    checks: [
      "AB Uygunluk Beyanı (DoC) TR/EN arşivlendi",
      "Yetkili Temsilci (EU RP) etiketi doğrulandı",
      "Seri no ve GTİP barkodu fatura ile eşleşiyor"
    ]
  },
  {
    gtip: "9503.00.70.00.00",
    product: "Eğitici Ahşap Blok Seti",
    regime: "Serbest Dolaşım",
    ceStatus: "EN 71 Oyuncak CE",
    risk: "risk",
    dutyRate: 4.7,
    docCompletion: 45,
    reformNote: "Yüksek denetim bandı: kimyasal migrasyon raporu güncel değilse gümrükte bekler.",
    checks: [
      "EN 71-3 ağır metal test raporu mevcut",
      "Yaş uyarısı piktogramı okunaklı",
      "WORM denetim kaydı için PDF hash mühürlendi"
    ]
  },
  {
    gtip: "8471.30.00.00.00",
    product: "Endüstriyel Taşınabilir Terminal",
    regime: "A.TR",
    ceStatus: "RED + RoHS 3",
    risk: "ok",
    dutyRate: 0.0,
    docCompletion: 100,
    reformNote: "A.TR dolaşım belgesi ile sıfır gümrük vergisi; kablosuz modül dokümanı tam.",
    checks: [
      "A.TR eşleşmesi doğrulandı",
      "Batarya taşıma (UN 3481) beyanı eklendi",
      "EORI / vergi kimliği eşleşmesi tamam"
    ]
  },
  {
    gtip: "9018.90.84.00.00",
    product: "Dijital Hasta İzleme Sensörü",
    regime: "TAREKS Ön",
    ceStatus: "MDR Sınıf IIa",
    risk: "warn",
    dutyRate: 2.1,
    docCompletion: 80,
    reformNote: "Onaylanmış Kuruluş (Notified Body) sertifika geçerliliği ve UDI kaydı eşlenmeli.",
    checks: [
      "MDR ek-IX teknik dosya özeti güncel",
      "UDI-DI barkod doğrulaması yapıldı",
      "Soğuk zincir veri logger çıktısı eklendi"
    ]
  }
];

const RISK_META: Record<RiskLevel, { label: string; cls: string }> = {
  ok: { label: "Düşük Risk", cls: "pill-ok" },
  warn: { label: "İnceleme", cls: "pill-warn" },
  risk: { label: "Yüksek Risk", cls: "pill-risk" }
};

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [tab, setTab] = useState<NavTab>("overview");
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState<"all" | RiskLevel>("all");
  const [selected, setSelected] = useState<ComplianceItem>(ITEMS[0]);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [backendStatus, setBackendStatus] = useState("Köprü kontrol ediliyor...");
  const [sealResult, setSealResult] = useState<WormSealResult | null>(null);
  const [auditEntry, setAuditEntry] = useState<WormAuditEntry | null>(null);
  const [verifyReport, setVerifyReport] = useState<WormVerifyReport | null>(null);
  const [auditEntries, setAuditEntries] = useState<WormAuditEntry[]>([]);
  const wormAuditFilePath =
    (verifyReport as { path?: string; file_path?: string } | null)?.path ||
    (verifyReport as { path?: string; file_path?: string } | null)?.file_path ||
    "%APPDATA%\\com.borderlens.desktop\\worm-audit.jsonl";

  const [copiedAuditPath, setCopiedAuditPath] = useState(false);

  const handleCopyAuditPath = async () => {
    try {
      await navigator.clipboard.writeText(wormAuditFilePath);
      setCopiedAuditPath(true);
      setTimeout(() => setCopiedAuditPath(false), 2000);
    } catch {
      setCopiedAuditPath(false);
    }
  };

  const exportWormVerifyReport = () => {
    const latestEntry = auditEntries.length > 0 ? auditEntries[auditEntries.length - 1] : auditEntry;
    const reportPayload = {
      exportedAt: new Date().toISOString(),
      version: "0.1.1",
      auditFilePath: wormAuditFilePath,
      health: wormSeqStatus,
      verifyReport,
      blockCount: wormBlockCount,
      latestSeq: latestEntry?.seq ?? null,
      latestEntryHash: latestEntry?.entry_hash ?? null,
      latestPrevHash: latestEntry?.prev_entry_hash ?? null,
    };
    downloadFile(
      "borderlens-worm-report.json",
      JSON.stringify(reportPayload, null, 2),
      "application/json;charset=utf-8;"
    );
  };
  const [busyAction, setBusyAction] = useState<"seal" | "append" | "verify" | null>(null);
  const [session, setSession] = useState<SessionState>(() => defaultFreeSession());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [draftEmail, setDraftEmail] = useState(session.email);
  const [draftOrg, setDraftOrg] = useState(session.orgName);
  const [draftPlan, setDraftPlan] = useState<PlanTier>(session.plan);
  const [draftLicense, setDraftLicense] = useState(session.licenseKey);
  const [licenseError, setLicenseError] = useState<string | null>(null);

  useEffect(() => {
    pingDesktopBackend().then(setBackendStatus);
    verifyWormAuditChain().then((r) => r && setVerifyReport(r));
    listWormAuditEntries().then(setAuditEntries);
    loadVerifiedSession().then((verifiedSession) => { setSession(verifiedSession); setDraftEmail(verifiedSession.email); setDraftOrg(verifiedSession.orgName); setDraftPlan(verifiedSession.plan); setDraftLicense(verifiedSession.licenseKey); });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ITEMS.filter((item) => {
      const matchRisk = riskFilter === "all" || item.risk === riskFilter;
      const matchQuery =
        !q ||
        item.gtip.toLowerCase().includes(q) ||
        item.product.toLowerCase().includes(q) ||
        item.ceStatus.toLowerCase().includes(q) ||
        item.regime.toLowerCase().includes(q);
      return matchRisk && matchQuery;
    });
  }, [query, riskFilter]);

  const stats = useMemo(() => {
    const total = ITEMS.length;
    const okCount = ITEMS.filter((i) => i.risk === "ok").length;
    const warnCount = ITEMS.filter((i) => i.risk === "warn").length;
    const riskCount = ITEMS.filter((i) => i.risk === "risk").length;
    const avgDuty = ITEMS.reduce((acc, i) => acc + i.dutyRate, 0) / total;
    return { total, okCount, warnCount, riskCount, avgDuty };
  }, []);

  const toggleCheck = (key: string) => {
    setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSeal = async () => {
    setBusyAction("seal");
    try {
      const res = await sealComplianceRecord(selected);
      setSealResult(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAppendAndVerify = async () => {
    setBusyAction("append");
    try {
      const entry = await appendWormAuditEntry({
        item: selected,
        checks: checkedMap
      });
      setAuditEntry(entry);
      const [report, list] = await Promise.all([verifyWormAuditChain(), listWormAuditEntries()]);
      setVerifyReport(report);
      setAuditEntries(list);
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerify = async () => {
    setBusyAction("verify");
    try {
      const [report, list] = await Promise.all([verifyWormAuditChain(), listWormAuditEntries()]);
      setVerifyReport(report);
      setAuditEntries(list);
    } finally {
      setBusyAction(null);
    }
  };

  const exportJson = () =>
    downloadFile("borderlens-compliance.json", JSON.stringify(filtered, null, 2), "application/json");

  const exportCsv = () => {
    const head = "gtip,product,regime,ceStatus,dutyRate,risk,docCompletion";
    const rows = filtered.map((i) =>
      [i.gtip, i.product, i.regime, i.ceStatus, i.dutyRate, i.risk, i.docCompletion]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(",")
    );
    downloadFile("borderlens-compliance.csv", [head, ...rows].join("\n"), "text/csv;charset=utf-8;");
  };

  const wormBlockCount = auditEntries.length > 0 ? auditEntries.length : (verifyReport?.total_entries ?? 0);
  const wormSeqStatus = (() => {
    const health = evaluateWormHealth(auditEntries, verifyReport);
    return {
      ok: health.code === "VERIFIED",
      code: health.code,
      label: health.label,
      badgeText: health.badgeText,
      detail: health.detail,
      tone: health.tone,
    };
  })();
  return (
    <div className="workspace">
      <aside className="rail">
        <div className="brand">
          <div className="brand-mark">BL</div>
          <div>
            <div className="brand-title">BorderLens</div>
            <div className="brand-sub">RegTech 2026–27</div>
          </div>
        </div>

        <nav className="nav-group">
          <button className={`nav-item ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
            <span>Genel Bakış</span>
            <span className="tabular">{stats.total}</span>
          </button>
          <button className={`nav-item ${tab === "matrix" ? "active" : ""}`} onClick={() => setTab("matrix")}>
            <span>GTİP & CE Matrisi</span>
            <span className="tabular">{filtered.length}</span>
          </button>
          <button className={`nav-item ${tab === "worm" ? "active" : ""}`} onClick={() => setTab("worm")}>
            <span>WORM Zinciri</span><span className="tabular">{wormBlockCount}</span>
          </button>
        </nav>

                <SponsorSlot
          plan={session.plan}
          variant="rail"
          onUpgradeClick={() => {
            setDraftEmail(session.email);
            setDraftOrg(session.orgName);
            setDraftPlan("pro");
            setAuthModalOpen(true);
          }}
        />

        <button
          type="button"
          className="btn"
          onClick={() => {
            setDraftEmail(session.email);
            setDraftOrg(session.orgName);
            setDraftPlan(session.plan);
            setAuthModalOpen(true);
          }}
        >
          Hesap · {session.plan.toUpperCase()}
        </button>

        <div className="rail-footer">
          <div><span className="status-dot" /><strong>Tauri v2</strong></div>
          <div style={{ color: "var(--text-secondary)", marginTop: 4 }}>{backendStatus}</div>
        </div>
      </aside>

      <main className="main-pane">
        <header className="topbar">
          <div>
            <div className="eyebrow">AB / TR Gümrük & Uygunluk İstihbaratı</div>
            <h1>
              {tab === "overview" && "Uyumluluk Komuta Merkezi"}
              {tab === "matrix" && "GTİP & CE Risk Matrisi"}
              {tab === "worm" && "WORM Denetim Günlüğü & Bütünlük"}
            </h1>
          </div>

          <div className="toolbar">
            <input
              className="input"
              placeholder="GTİP, ürün, rejim veya CE ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="select"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as "all" | RiskLevel)}
            >
              <option value="all">Tüm Riskler</option>
              <option value="ok">Düşük Risk</option>
              <option value="warn">İnceleme</option>
              <option value="risk">Yüksek Risk</option>
            </select>
            <button className="btn" onClick={exportCsv}>CSV</button>
            <button className="btn" onClick={exportJson}>JSON</button>
          </div>
        </header>

        <section className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">İzlenen GTİP</div>
            <div className="kpi-value tabular">{stats.total}</div>
            <div className="kpi-meta">{stats.riskCount} yüksek riskli kalem</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Ortalama Vergi</div>
            <div className="kpi-value tabular">%{stats.avgDuty.toFixed(1)}</div>
            <div className="kpi-meta">A.TR / TAREKS karma bant</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">WORM Zincir Durumu <span className={`seq-badge seq-badge--${wormSeqStatus.tone}`}>`{wormSeqStatus.badgeText} · {wormSeqStatus.label}`</span></div>
            <div className="kpi-value">{verifyReport?.valid ? "GEÇERLİ" : "BEKLEMEDE"}</div>
            <div className="kpi-meta tabular">{verifyReport?.total_entries ?? 0} append-only blok</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">İnceleme Kuyruğu</div>
            <div className="kpi-value tabular">{stats.warnCount}</div>
            <div className="kpi-meta">DoC / UDI doğrulaması</div>
          </div>
        </section>

        {tab === "overview" && (
          <section className="panel" style={{ padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 10 }}>
              <strong>Portföy Risk Dağılımı</strong>
              <span className="tabular" style={{ color: "var(--text-secondary)" }}>
                Düşük {stats.okCount} · İnceleme {stats.warnCount} · Yüksek {stats.riskCount}
              </span>
            </div>
            <div className="risk-bar">
              <div className="risk-seg-ok" style={{ width: `${(stats.okCount / stats.total) * 100}%` }} />
              <div className="risk-seg-warn" style={{ width: `${(stats.warnCount / stats.total) * 100}%` }} />
              <div className="risk-seg-risk" style={{ width: `${(stats.riskCount / stats.total) * 100}%` }} />
            </div>
          </section>
        )}

        {tab !== "worm" ? (
          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">Kayıt Listesi ({filtered.length})</div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Denetlemek için satır seçin
              </span>
            </div>
            <table>
              <colgroup>
                <col className="col-gtip" />
                <col />
                <col className="col-regime" />
                <col className="col-ce" />
                <col className="col-duty" />
                <col className="col-doc" />
                <col className="col-risk" />
              </colgroup>
              <thead>
                <tr>
                  <th>GTİP</th>
                  <th>Ürün</th>
                  <th>Rejim</th>
                  <th>CE / Mevzuat</th>
                  <th>Vergi</th>
                  <th>Hazırlık</th>
                  <th>Risk</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr
                    key={item.gtip}
                    className={selected.gtip === item.gtip ? "selected" : ""}
                    onClick={() => {
                      setSelected(item);
                      setSealResult(null);
                      setAuditEntry(null);
                    }}
                  >
                    <td className="tabular">{item.gtip}</td>
                    <td><strong>{item.product}</strong></td>
                    <td>{item.regime}</td>
                    <td>{item.ceStatus}</td>
                    <td className="tabular">%{item.dutyRate.toFixed(1)}</td>
                    <td className="tabular">%{item.docCompletion}</td>
                    <td>
                      <span className={`pill ${RISK_META[item.risk].cls}`}>
                        {RISK_META[item.risk].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <section className="panel" style={{ padding: 18 }}>
            <div className="panel-head" style={{ padding: "0 0 14px", marginBottom: 14 }}>
              <div className="panel-title">Append-Only JSONL Zincir Raporu & Bloklar ({auditEntries.length})</div>
              <button className="btn" onClick={handleVerify} disabled={busyAction !== null}>
                Zinciri Yeniden Doğrula
              </button>
            </div>
            <div style={{ fontSize: 13 }}>
              <div><strong>Durum:</strong> {verifyReport?.reason ?? "Henüz rapor alınmadı."}</div>
              <div className="hash-box tabular">{verifyReport?.log_path ?? "worm-audit.jsonl"}</div>
            </div>

            <div className="chain-list">
              {auditEntries.length === 0 ? (
                <div className="inspector-card" style={{ color: "var(--text-secondary)" }}>
                  Henüz mühürlenmiş WORM bloğu bulunmuyor.
                </div>
              ) : (
                auditEntries.map((entry, idx) => (
                  <article key={entry.entry_hash} className="chain-card">
                    <div className="chain-head">
                      <div>
                        <strong className="tabular">Blok #{entry.seq}</strong>
                        {idx > 0 && (
                          <span className="tabular" style={{ color: "var(--text-muted)", marginLeft: 8 }}>
                            ← #{auditEntries[idx - 1].seq}
                          </span>
                        )}
                      </div>
                      <span className="pill pill-ok">{entry.worm_status}</span>
                    </div>
                    <div className="chain-grid tabular">
                      <div className="chain-row">
                        <span className="chain-key">Zaman Damgası</span>
                        <span className="chain-val">
                          {new Date(entry.sealed_at_unix * 1000).toLocaleString("tr-TR")} ({entry.sealed_at_unix})
                        </span>
                      </div>
                      <div className="chain-row">
                        <span className="chain-key">payload_sha256</span>
                        <span className="chain-val">{entry.payload_sha256}</span>
                      </div>
                      <div className="chain-row">
                        <span className="chain-key">prev_entry_hash</span>
                        <span className="chain-val">{entry.prev_entry_hash}</span>
                      </div>
                      <div className="chain-row">
                        <span className="chain-key">entry_hash</span>
                        <span className="chain-val">{entry.entry_hash}</span>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        )}
        {tab === "overview" && (
          <SponsorSlot
            plan={session.plan}
            variant="banner"
            onUpgradeClick={() => {
              setDraftEmail(session.email);
              setDraftOrg(session.orgName);
              setDraftPlan("pro");
              setAuthModalOpen(true);
            }}
          />
        )}
      </main>

      <aside className="inspector">
        <div>
          <div className="eyebrow tabular">{selected.gtip}</div>
          <h2 style={{ margin: "4px 0 0", fontSize: 17 }}>{selected.product}</h2>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
            {selected.ceStatus} · {selected.regime}
          </div>
        </div>

        <div className="inspector-card">
          <div style={{ color: "var(--text-secondary)", lineHeight: 1.55 }}>{selected.reformNote}</div>
        </div>

        <div className="inspector-card">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Uyumluluk Kontrol Listesi</div>
          {selected.checks.map((c) => {
            const key = `${selected.gtip}:${c}`;
            return (
              <label key={key} className="check-row">
                <input
                  type="checkbox"
                  checked={!!checkedMap[key]}
                  onChange={() => toggleCheck(key)}
                />
                <span>{c}</span>
              </label>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 8 }}>
          <button className="btn" onClick={handleSeal} disabled={busyAction !== null}>
            {busyAction === "seal" ? "Özetleniyor..." : "SHA-256 Özet Üret"}
          </button>
          <button className="btn btn-primary" onClick={handleAppendAndVerify} disabled={busyAction !== null}>
            {busyAction === "append" ? "Zincire Yazılıyor..." : "WORM Zincirine Mühürle"}
          </button>
        </div>

        {sealResult && (
          <div className="inspector-card">
            <div><strong>Özet:</strong> {sealResult.worm_status}</div>
            <div className="hash-box tabular">{sealResult.sha256}</div>
          </div>
        )}

        {auditEntry && (
          <div className="inspector-card">
            <div><strong>Blok #{auditEntry.seq}</strong> · {auditEntry.worm_status}</div>
            <div className="hash-box tabular">prev: {auditEntry.prev_entry_hash}</div>
            <div className="hash-box tabular">hash: {auditEntry.entry_hash}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, alignItems: "center" }}>
              <button type="button" className="btn" onClick={handleCopyAuditPath}>
                {copiedAuditPath ? "Yol Kopyalandı" : "Denetim Yolunu Kopyala"}
              </button>
              <button type="button" className="btn" onClick={exportWormVerifyReport}>
                Raporu İndir (JSON)
              </button>
              <span className="muted" style={{ fontSize: 11 }}>{wormAuditFilePath}</span>
            </div>
          </div>
        )}
      </aside>
      {showSplash && (
        <div className="splash-overlay" onClick={() => setShowSplash(false)}>
          <div className="modal-card" style={{ textAlign: "center" }}>
            <div className="eyebrow">BorderLens RegTech 2026–27</div>
            <h2 style={{ margin: 0 }}>WORM Uyumluluk Motoru Hazırlanıyor</h2>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Tauri v2 köprüsü ve SHA-256 zinciri kontrol ediliyor (atlamak için tıkla veya Esc)
            </div>
          </div>
        </div>
      )}
      <AccountModal
        open={authModalOpen}
        draftEmail={draftEmail}
        draftOrg={draftOrg}
        draftPlan={draftPlan}
        draftLicense={draftLicense}
        licenseError={licenseError}
        onChangeEmail={setDraftEmail}
        onChangeOrg={setDraftOrg}
        onChangePlan={(plan) => {
          setDraftPlan(plan);
          setLicenseError(null);
          if (plan === "free") {
            setDraftLicense("");
          }
        }}
        onChangeLicense={(val) => {
          setDraftLicense(val);
          setLicenseError(null);
        }}
        onClose={() => {
          setLicenseError(null);
          setAuthModalOpen(false);
        }}
        onSave={async () => {
          if (draftPlan !== "free" && !isValidLicenseKey(draftPlan, draftLicense)) {
            setLicenseError("Geçersiz lisans formatı. Örnek: BL-PRO-2026-DEMO veya BL-ENT-2026-DEMO");
            return;
          }
          const next = await createSignedSession(
            draftEmail,
            draftOrg,
            draftPlan,
            draftLicense,
            30
          );
          saveSession(next);
          setSession(next);
          setLicenseError(null);
          setAuthModalOpen(false);
        }}
      />

    </div>
  );
}





