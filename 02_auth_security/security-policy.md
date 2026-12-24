# BorderLens Kimlik ve Güvenlik Politikası

- Kimlik Doğrulama: OAuth 2.1 + Passkey / FIDO2
- Veri Şifreleme: AES-256-GCM (yerel SQLite ve hassas yükler)
- Denetim Kaydı: WORM uyumlu değişmez loglama
- Dağıtım: NSIS/MSI kod imzalama ve sıfır güven (Zero-Trust)
