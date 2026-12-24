# BorderLens Canlı Geçiş ve Geri Alma Runbook

1. Geçişten 24-48 saat önce DNS TTL değerini 60-300 saniyeye indirin.
2. TLS 1.3, HTTP/2-3, HSTS ve WAF log-only -> enforce geçişini doğrulayın.
3. Canary trafiğini %5 -> %25 -> %50 -> %100 sırasıyla açın (her adımda 30-60 dk gözlem).
4. PgBouncer havuzunu `max_connections / örnek_sayısı * 0.8` kuralına göre sabitleyin.
5. 5xx > %1 veya p95 > 1.5 sn (5 dk) durumunda Blue/önceki sürüme geri dönün.
