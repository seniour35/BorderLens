# BorderLens Canary & Yük Testi Planı

- Blue-Green Geçiş: Expand-and-Contract DB şeması + /healthz duman testi
- Canary Adımları: %5 -> %25 -> %50 -> %100 (her adımda 15-60 dk gözlem)
- Yük Testi (k6): 200-1.000 eşzamanlı kullanıcı (GTİP/CE sorgu + drawer API)
- Spike & Soak: 5x ani yük sıçraması ve 6-12 saatlik bellek sızıntısı testi
- Kabul Kriterleri: API p95 < 400ms, p99 < 900ms, 5xx < %0.5, CLS < 0.1
