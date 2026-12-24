# BorderLens v0.1.1

- WORM denetim bütünlüğü (`wormSeq.ts`): `VERIFIED`, `GAP_DETECTED`, `TAMPERED`, `PENDING` durumları ve rozet varyantları.
- Hesap ve lisans yönetimi: `AccountModal.tsx` ayrıştırması, plan değişiminde lisans ve hata sıfırlama.
- Denetim operasyonları: `worm-audit.jsonl` yolunu panoya kopyalama ve `borderlens-worm-report.json` dışa aktarımı.
- Dağıtım: Windows x64 NSIS yükleyicisi ve `SHA256SUMS.txt` doğrulama manifesti.
