use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt::Write;
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Write as IoWrite};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

#[derive(Serialize, Deserialize, Clone)]
struct WormAuditEntry {
    seq: u64,
    algorithm: String,
    payload_sha256: String,
    prev_entry_hash: String,
    entry_hash: String,
    sealed_at_unix: u64,
    worm_status: String,
}

#[derive(Serialize)]
struct WormVerifyReport {
    valid: bool,
    total_entries: usize,
    log_path: String,
    reason: String,
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let mut digest = String::with_capacity(64);
    for byte in hasher.finalize() {
        let _ = write!(digest, "{byte:02x}");
    }
    digest
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn audit_log_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let mut dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app_data_dir alınamadı: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Veri dizini oluşturulamadı: {e}"))?;
    dir.push("worm-audit.jsonl");
    Ok(dir)
}

fn read_entries(path: &PathBuf) -> Result<Vec<WormAuditEntry>, String> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let file = fs::File::open(path).map_err(|e| format!("Günlük açılamadı: {e}"))?;
    let reader = BufReader::new(file);
    let mut entries = Vec::new();
    for (idx, line) in reader.lines().enumerate() {
        let line = line.map_err(|e| format!("Satır okunamadı ({}): {e}", idx + 1))?;
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let entry: WormAuditEntry = serde_json::from_str(trimmed)
            .map_err(|e| format!("JSONL parse hatası ({}): {e}", idx + 1))?;
        entries.push(entry);
    }
    Ok(entries)
}

#[tauri::command]
fn borderlens_ping() -> String {
    "BorderLens Tauri v2 aktif".to_string()
}

#[tauri::command]
fn seal_compliance_record(payload: String) -> serde_json::Value {
    let digest = sha256_hex(payload.as_bytes());
    let ts = now_unix_secs();

    serde_json::json!({
        "algorithm": "SHA-256",
        "sha256": digest,
        "sealed_at_unix": ts,
        "worm_status": "LOCKED"
    })
}

#[tauri::command]
fn append_worm_audit_entry(
    app: tauri::AppHandle,
    payload: String,
) -> Result<WormAuditEntry, String> {
    let path = audit_log_path(&app)?;
    let existing = read_entries(&path)?;

    let prev_entry_hash = existing
        .last()
        .map(|e| e.entry_hash.clone())
        .unwrap_or_else(|| "GENESIS".to_string());

    let seq = (existing.len() as u64) + 1;
    let payload_sha256 = sha256_hex(payload.as_bytes());
    let sealed_at_unix = now_unix_secs();

    let canonical = format!(
        "{seq}|{payload_sha256}|{prev_entry_hash}|{sealed_at_unix}"
    );
    let entry_hash = sha256_hex(canonical.as_bytes());

    let entry = WormAuditEntry {
        seq,
        algorithm: "SHA-256".to_string(),
        payload_sha256,
        prev_entry_hash,
        entry_hash,
        sealed_at_unix,
        worm_status: "LOCKED_APPEND_ONLY".to_string(),
    };

    let mut line = serde_json::to_string(&entry)
        .map_err(|e| format!("Serileştirme hatası: {e}"))?;
    line.push('\n');

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("WORM dosyası açılamadı: {e}"))?;
    file.write_all(line.as_bytes())
        .map_err(|e| format!("WORM yazma hatası: {e}"))?;
    file.sync_data()
        .map_err(|e| format!("fsync başarısız: {e}"))?;

    Ok(entry)
}

#[tauri::command]
fn verify_worm_audit_chain(app: tauri::AppHandle) -> Result<WormVerifyReport, String> {
    let path = audit_log_path(&app)?;
    let entries = read_entries(&path)?;
    let log_path = path.to_string_lossy().to_string();

    let mut expected_prev = "GENESIS".to_string();
    for (i, entry) in entries.iter().enumerate() {
        let expected_seq = (i as u64) + 1;
        if entry.seq != expected_seq {
            return Ok(WormVerifyReport {
                valid: false,
                total_entries: entries.len(),
                log_path,
                reason: format!("Sıra no bozuk: beklenen {expected_seq}, bulunan {}", entry.seq),
            });
        }
        if entry.prev_entry_hash != expected_prev {
            return Ok(WormVerifyReport {
                valid: false,
                total_entries: entries.len(),
                log_path,
                reason: format!("Zincir kopukluğu (seq {})", entry.seq),
            });
        }
        let canonical = format!(
            "{}|{}|{}|{}",
            entry.seq, entry.payload_sha256, entry.prev_entry_hash, entry.sealed_at_unix
        );
        let recomputed = sha256_hex(canonical.as_bytes());
        if recomputed != entry.entry_hash {
            return Ok(WormVerifyReport {
                valid: false,
                total_entries: entries.len(),
                log_path,
                reason: format!("Hash uyuşmazlığı (seq {})", entry.seq),
            });
        }
        expected_prev = entry.entry_hash.clone();
    }

    Ok(WormVerifyReport {
        valid: true,
        total_entries: entries.len(),
        log_path,
        reason: "Tüm WORM kayıtları ve hash zinciri doğrulandı.".to_string(),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[tauri::command]
fn list_worm_audit_entries(app: tauri::AppHandle) -> Result<Vec<WormAuditEntry>, String> {
    let path = audit_log_path(&app)?;
    read_entries(&path)
}
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            borderlens_ping,
            seal_compliance_record,
            append_worm_audit_entry,
                                    verify_worm_audit_chain,
            list_worm_audit_entries
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}




