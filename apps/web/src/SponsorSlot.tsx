import type { PlanTier } from "./auth";

interface SponsorSlotProps {
  plan: PlanTier;
  variant: "rail" | "banner";
  onUpgradeClick: () => void;
}

export function SponsorSlot({ plan, variant, onUpgradeClick }: SponsorSlotProps) {
  if (plan !== "free") return null;

  if (variant === "rail") {
    return (
      <div className="sponsor-rail" aria-label="Sponsorlu Alan">
        <div className="sponsor-tag">SPONSOR · FREE PLAN</div>
        <div className="sponsor-title">Akredite CE & TAREKS Lab</div>
        <div className="sponsor-copy">EN 71, RED ve LVD test ön incelemesi.</div>
        <button type="button" className="sponsor-link" onClick={onUpgradeClick}>
          Reklamsız Pro'ya Geç
        </button>
      </div>
    );
  }

  return (
    <section className="sponsor-banner" aria-label="B2B Partner Alanı">
      <div>
        <span className="sponsor-tag">PARTNER VİTRİNİ</span>
        <strong style={{ marginLeft: 8, fontSize: 12.5 }}>
          Sınır Ötesi Lojistik & A.TR Danışmanlık Ağı
        </strong>
      </div>
      <button type="button" className="btn" onClick={onUpgradeClick}>
        Planı Yükselt
      </button>
    </section>
  );
}
