use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::Mutex;

const FETCH_INTERVAL_SECS: u64 = 12 * 60 * 60;
const API_URL: &str = "https://openrouter.ai/api/v1/models";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreeModel {
    id: String,
    name: String,
    provider: String,
    created: Option<i64>,
    context_length: Option<i64>,
    modality: Option<String>,
    input_modalities: Vec<String>,
    output_modalities: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Snapshot {
    fetched_at_unix: i64,
    total_models: usize,
    free_count: usize,
    models: Vec<FreeModel>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SnapshotMeta {
    fetched_at_unix: i64,
    free_count: usize,
}

#[derive(Serialize)]
pub struct DiffResult {
    added: Vec<FreeModel>,
    removed: Vec<FreeModel>,
    unchanged_count: usize,
}

#[derive(Serialize)]
pub struct ModelPresence {
    model: FreeModel,
    first_seen: i64,
    last_seen: i64,
    /// 首次「缺席」的快照时间,即下架(消失)确认时间
    removed_at: Option<i64>,
    active: bool,
}

pub struct AppState {
    write_lock: Mutex<()>,
}

fn snapshots_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("resolve data dir failed: {e}"))?
        .join("snapshots");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn snapshot_path(dir: &PathBuf, ts: i64) -> PathBuf {
    dir.join(format!("{ts}.json"))
}

fn save_snapshot(dir: &PathBuf, snap: &Snapshot) -> Result<(), String> {
    let path = snapshot_path(dir, snap.fetched_at_unix);
    let json = serde_json::to_string_pretty(snap).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}

fn read_snapshot(dir: &PathBuf, ts: i64) -> Result<Snapshot, String> {
    let path = snapshot_path(dir, ts);
    let raw = fs::read_to_string(path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| e.to_string())
}

fn list_snapshot_metas(dir: &PathBuf) -> Vec<SnapshotMeta> {
    let mut metas = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.strip_suffix(".json").map(|s| s.parse::<i64>().is_ok()).unwrap_or(false) {
                match fs::read_to_string(entry.path()) {
                    Ok(raw) => match serde_json::from_str::<Snapshot>(&raw) {
                        Ok(snap) => metas.push(SnapshotMeta {
                            fetched_at_unix: snap.fetched_at_unix,
                            free_count: snap.free_count,
                        }),
                        Err(_) => continue,
                    },
                    Err(_) => continue,
                }
            }
        }
    }
    metas.sort_by(|a, b| b.fetched_at_unix.cmp(&a.fetched_at_unix));
    metas
}

fn is_free(id: &str, pricing: Option<&serde_json::Value>) -> bool {
    if id.ends_with(":free") {
        return true;
    }
    let zero = |key: &str| -> bool {
        pricing
            .and_then(|p| p.get(key))
            .and_then(|v| v.as_str())
            .map(|s| s.parse::<f64>().unwrap_or(f64::INFINITY) == 0.0)
            .unwrap_or(false)
    };
    zero("prompt") && zero("completion")
}

fn parse_free_model(m: &serde_json::Value) -> Option<FreeModel> {
    let id = m.get("id")?.as_str()?.to_string();
    let pricing = m.get("pricing");
    if !is_free(&id, pricing) {
        return None;
    }
    let arch = m.get("architecture");
    let str_arr = |v: Option<&serde_json::Value>| -> Vec<String> {
        v.and_then(|a| a.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default()
    };
    Some(FreeModel {
        provider: id.split('/').next().unwrap_or("").to_string(),
        name: m
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        created: m.get("created").and_then(|v| v.as_i64()),
        context_length: m.get("context_length").and_then(|v| v.as_i64()),
        modality: arch
            .and_then(|a| a.get("modality"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        input_modalities: str_arr(arch.and_then(|a| a.get("input_modalities"))),
        output_modalities: str_arr(arch.and_then(|a| a.get("output_modalities"))),
        id,
    })
}

async fn fetch_free_snapshot() -> Result<Snapshot, String> {
    let resp = reqwest::get(API_URL)
        .await
        .map_err(|e| format!("request failed: {e}"))?
        .error_for_status()
        .map_err(|e| format!("bad status: {e}"))?;
    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let data = json
        .get("data")
        .and_then(|d| d.as_array())
        .ok_or_else(|| "unexpected api response".to_string())?;
    let total_models = data.len();
    let models: Vec<FreeModel> = data.iter().filter_map(parse_free_model).collect();
    let free_count = models.len();
    Ok(Snapshot {
        fetched_at_unix: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or_default(),
        total_models,
        free_count,
        models,
    })
}

async fn do_fetch(app: &AppHandle, state: &AppState) -> Result<Snapshot, String> {
    let _guard = state.write_lock.lock().await;
    let snap = fetch_free_snapshot().await?;
    let dir = snapshots_dir(app)?;
    save_snapshot(&dir, &snap)?;
    Ok(snap)
}

#[tauri::command]
async fn refresh_now(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Snapshot, String> {
    let snap = do_fetch(&app, &state).await?;
    let _ = app.emit("snapshot-updated", &snap);
    Ok(snap)
}

#[tauri::command]
fn list_snapshots(app: AppHandle) -> Result<Vec<SnapshotMeta>, String> {
    let dir = snapshots_dir(&app)?;
    Ok(list_snapshot_metas(&dir))
}

#[tauri::command]
fn get_snapshot(app: AppHandle, ts: i64) -> Result<Snapshot, String> {
    let dir = snapshots_dir(&app)?;
    read_snapshot(&dir, ts)
}

#[tauri::command]
fn latest_snapshot(app: AppHandle) -> Result<Option<Snapshot>, String> {
    let dir = snapshots_dir(&app)?;
    Ok(list_snapshot_metas(&dir)
        .first()
        .map(|m| m.fetched_at_unix)
        .and_then(|ts| read_snapshot(&dir, ts).ok()))
}

#[tauri::command]
fn diff_snapshots(app: AppHandle, older_ts: i64, newer_ts: i64) -> Result<DiffResult, String> {
    let dir = snapshots_dir(&app)?;
    let older = read_snapshot(&dir, older_ts)?;
    let newer = read_snapshot(&dir, newer_ts)?;
    let older_ids: Vec<&str> = older.models.iter().map(|m| m.id.as_str()).collect();
    let newer_ids: Vec<&str> = newer.models.iter().map(|m| m.id.as_str()).collect();
    let added: Vec<FreeModel> = newer
        .models
        .iter()
        .filter(|m| !older_ids.contains(&m.id.as_str()))
        .cloned()
        .collect();
    let removed: Vec<FreeModel> = older
        .models
        .iter()
        .filter(|m| !newer_ids.contains(&m.id.as_str()))
        .cloned()
        .collect();
    let unchanged_count = newer_ids
        .iter()
        .filter(|id| older_ids.contains(id))
        .count();
    Ok(DiffResult {
        added,
        removed,
        unchanged_count,
    })
}

#[tauri::command]
fn get_interval_secs() -> u64 {
    FETCH_INTERVAL_SECS
}

#[tauri::command]
fn get_model_presence(app: AppHandle) -> Result<Vec<ModelPresence>, String> {
    use std::collections::{HashMap, HashSet};

    let dir = snapshots_dir(&app)?;
    let mut order: Vec<i64> = list_snapshot_metas(&dir)
        .iter()
        .map(|m| m.fetched_at_unix)
        .collect();
    order.sort_unstable(); // 升序遍历快照链
    let latest_ts = order.last().copied();

    let mut acc: HashMap<String, (FreeModel, i64, i64, Option<i64>)> = HashMap::new();
    for ts in &order {
        let snap = read_snapshot(&dir, *ts)?;
        let ids: HashSet<&str> = snap.models.iter().map(|m| m.id.as_str()).collect();
        for m in &snap.models {
            acc.entry(m.id.clone())
                .and_modify(|(mm, _, last, removed_at)| {
                    *mm = m.clone();
                    *last = *ts;
                    *removed_at = None;
                })
                .or_insert((m.clone(), *ts, *ts, None));
        }
        for (id, (_, _, last_seen, removed_at)) in acc.iter_mut() {
            if !ids.contains(id.as_str()) && removed_at.is_none() && *ts > *last_seen {
                *removed_at = Some(*ts);
            }
        }
    }

    let mut list: Vec<ModelPresence> = acc
        .into_iter()
        .map(|(_, (model, first_seen, last_seen, removed_at))| ModelPresence {
            active: latest_ts.map(|t| t == last_seen).unwrap_or(false),
            model,
            first_seen,
            last_seen,
            removed_at,
        })
        .collect();
    list.sort_by(|a, b| {
        b.active
            .cmp(&a.active)
            .then(b.last_seen.cmp(&a.last_seen))
            .then(a.model.name.cmp(&b.model.name))
    });
    Ok(list)
}

fn spawn_scheduler(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        let mut ticker = tokio::time::interval(Duration::from_secs(FETCH_INTERVAL_SECS));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            ticker.tick().await;
            match do_fetch(&app, &state).await {
                Ok(snap) => {
                    let _ = app.emit("snapshot-updated", &snap);
                }
                Err(e) => {
                    let _ = app.emit("fetch-error", e);
                }
            }
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            write_lock: Mutex::new(()),
        })
        .invoke_handler(tauri::generate_handler![
            refresh_now,
            list_snapshots,
            get_snapshot,
            latest_snapshot,
            diff_snapshots,
            get_interval_secs,
            get_model_presence
        ])
        .setup(|app| {
            spawn_scheduler(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
