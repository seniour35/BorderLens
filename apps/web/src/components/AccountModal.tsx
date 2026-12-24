import React from "react";
import type { PlanTier } from "../auth";

interface AccountModalProps {
  open: boolean;
  draftEmail: string;
  draftOrg: string;
  draftPlan: PlanTier;
  draftLicense: string;
  licenseError: string | null;
  onChangeEmail: (v: string) => void;
  onChangeOrg: (v: string) => void;
  onChangePlan: (plan: PlanTier) => void;
  onChangeLicense: (v: string) => void;
  onClose: () => void;
  onSave: () => Promise<void> | void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  draftEmail,
  draftOrg,
  draftPlan,
  draftLicense,
  licenseError,
  onChangeEmail,
  onChangeOrg,
  onChangePlan,
  onChangeLicense,
  onClose,
  onSave,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="eyebrow">Kullanıcı & Abonelik</div>
        <h3 style={{ margin: 0 }}>Hesap ve Plan Yönetimi</h3>

        <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          E-posta
          <input
            className="input"
            style={{ width: "100%", marginTop: 4 }}
            value={draftEmail}
            onChange={(e) => onChangeEmail(e.target.value)}
          />
        </label>

        <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          Kurum / Gümrük Ofisi
          <input
            className="input"
            style={{ width: "100%", marginTop: 4 }}
            value={draftOrg}
            onChange={(e) => onChangeOrg(e.target.value)}
          />
        </label>

        <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          Abonelik Planı
          <select
            className="select"
            style={{ width: "100%", marginTop: 4 }}
            value={draftPlan}
            onChange={(e) => onChangePlan(e.target.value as PlanTier)}
          >
            <option value="free">Free (Sponsorlu)</option>
            <option value="pro">Pro (Reklamsız)</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </label>

        {draftPlan !== "free" && (
          <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Lisans Anahtarı (ör. BL-PRO-2026-DEMO)
            <input
              className="input"
              style={{ width: "100%", marginTop: 4 }}
              placeholder={draftPlan === "pro" ? "BL-PRO-XXXX-XXXX" : "BL-ENT-XXXX-XXXX"}
              value={draftLicense}
              onChange={(e) => onChangeLicense(e.target.value.toUpperCase())}
            />
          </label>
        )}

        {licenseError && (
          <div style={{ fontSize: 11.5, color: "#f87171" }}>{licenseError}</div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
          <button type="button" className="btn" onClick={onClose}>
            İptal
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave}>
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
};
