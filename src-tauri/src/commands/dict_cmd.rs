use std::fs::{self, File};
use std::io::Write;

use ruzstd::StreamingDecoder;
use serde::Deserialize;
use tauri::{AppHandle, Manager, State};

use crate::db::dict_pack_repo::{self, DictPackInfo, DictPackState};
use crate::db::{DbState, dict_repo};
use crate::dictionary;
use crate::error::{AppError, AppResult};
use crate::http;
use crate::models::{ApkgImportReport, DictionaryEntry, StarterDeckPreset};

const GITHUB_RELEASES_URL: &str =
    "https://api.github.com/repos/david-roark/v-learning/releases?per_page=20";

#[derive(Debug, Deserialize)]
struct ReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct ReleaseItem {
    #[serde(default)]
    draft: bool,
    assets: Vec<ReleaseAsset>,
}

fn find_dict_pack_asset(releases: &[ReleaseItem], profile: &str) -> Option<(String, String)> {
    let target_zst = format!("dict-{profile}.db.zst");
    let target_db = format!("dict-{profile}.db");
    for rel in releases {
        if rel.draft {
            continue;
        }
        if let Some(asset) = rel.assets.iter().find(|a| a.name == target_zst) {
            return Some((asset.name.clone(), asset.browser_download_url.clone()));
        }
        if let Some(asset) = rel.assets.iter().find(|a| a.name == target_db) {
            return Some((asset.name.clone(), asset.browser_download_url.clone()));
        }
    }
    None
}

#[tauri::command]
pub async fn lookup_word(
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
    word: String,
) -> AppResult<DictionaryEntry> {
    {
        let conn =
            db.0.lock()
                .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
        if let Some(local) = dict_repo::find_exact(&conn, &word)? {
            return Ok(local);
        }
    }

    {
        let pack_guard = dict_pack
            .0
            .lock()
            .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
        if let Some(pack_conn) = pack_guard.as_ref()
            && let Some(pack_entry) = dict_pack_repo::find_exact_or_lemma(pack_conn, &word)?
        {
            return Ok(pack_entry);
        }
    }

    let online = dictionary::fetch_online_entry(&word).await?;
    let conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    dict_repo::upsert_entry(&conn, &online)
}

#[tauri::command]
pub fn search_dictionary(
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
    query: String,
    limit: Option<i64>,
) -> AppResult<Vec<DictionaryEntry>> {
    let cap = limit.unwrap_or(20).clamp(1, 50);
    let conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    if query.trim().is_empty() {
        return dict_repo::list_entries(&conn, limit.unwrap_or(30).clamp(1, 100), 0);
    }

    let mut results = dict_repo::search_fts(&conn, &query, cap)?;
    let pack_guard = dict_pack
        .0
        .lock()
        .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
    if let Some(pack_conn) = pack_guard.as_ref()
        && (results.len() as i64) < cap
    {
        let remaining = cap - results.len() as i64;
        let pack_hits = dict_pack_repo::search_fts(pack_conn, &query, remaining)?;
        for hit in pack_hits {
            if !results
                .iter()
                .any(|r| r.word.eq_ignore_ascii_case(&hit.word))
            {
                results.push(hit);
            }
        }
    }
    Ok(results)
}

#[tauri::command]
pub fn get_dictionary_count(
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
) -> AppResult<i64> {
    let conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    let mut total = dict_repo::count_entries(&conn)?;
    let pack_guard = dict_pack
        .0
        .lock()
        .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
    if let Some(pack_conn) = pack_guard.as_ref() {
        total += dict_pack_repo::count_entries(pack_conn)?;
    }
    Ok(total)
}

#[tauri::command]
pub fn import_dictionary_tsv(db: State<'_, DbState>, content: String) -> AppResult<i64> {
    let mut conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    dict_repo::bulk_import_tsv(&mut conn, &content)
}

#[tauri::command]
pub async fn fetch_collocations(word: String) -> AppResult<Vec<String>> {
    dictionary::fetch_collocations(&word).await
}

#[tauri::command]
pub fn get_dict_pack_info(dict_pack: State<'_, DictPackState>) -> AppResult<DictPackInfo> {
    let guard = dict_pack
        .0
        .lock()
        .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
    dict_pack_repo::read_pack_info(guard.as_ref())
}

#[tauri::command]
pub fn begin_dict_pack_install(app: AppHandle) -> AppResult<()> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let pack_path = app_dir.join("dict.db");
    dict_pack_repo::begin_pack_install(&pack_path)
}

#[tauri::command]
pub fn append_dict_pack_chunk(app: AppHandle, request: tauri::ipc::Request<'_>) -> AppResult<()> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let pack_path = app_dir.join("dict.db");
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => dict_pack_repo::append_pack_chunk(&pack_path, bytes),
        tauri::ipc::InvokeBody::Json(_) => Err(AppError::Validation(
            "Expected raw binary chunk for dict pack upload".into(),
        )),
    }
}

#[tauri::command]
pub fn finish_dict_pack_install(
    app: AppHandle,
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
) -> AppResult<DictPackInfo> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let pack_path = app_dir.join("dict.db");
    let info = dict_pack_repo::finish_pack_install(&dict_pack, &pack_path)?;
    // Clean up any legacy bulk-imported pack rows from user DB when switching to dict.db pack
    if let Ok(conn) = db.0.lock() {
        let _ = conn.execute(
            "DELETE FROM dictionary_entries WHERE source IN ('anhviet109k', 'ipa-dict', 'fvdp', 'ipa-tsv')",
            [],
        );
    }
    Ok(info)
}

#[tauri::command]
pub fn remove_dict_pack(app: AppHandle, dict_pack: State<'_, DictPackState>) -> AppResult<()> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let pack_path = app_dir.join("dict.db");
    dict_pack_repo::remove_pack(&dict_pack, &pack_path)
}

#[tauri::command]
pub fn list_starter_deck_presets(
    dict_pack: State<'_, DictPackState>,
) -> AppResult<Vec<StarterDeckPreset>> {
    let guard = dict_pack
        .0
        .lock()
        .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
    let Some(pack_conn) = guard.as_ref() else {
        return Ok(Vec::new());
    };
    dict_pack_repo::list_starter_presets(pack_conn)
}

#[tauri::command]
pub fn create_starter_deck(
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
    preset_id: String,
    deck_name: String,
    limit: Option<i64>,
) -> AppResult<ApkgImportReport> {
    let mut user_conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    let pack_guard = dict_pack
        .0
        .lock()
        .map_err(|_| AppError::Internal("Dictionary pack lock poisoned".into()))?;
    let pack_conn = pack_guard.as_ref().ok_or_else(|| {
        AppError::Validation(
            "Hãy cài đặt gói từ điển offline (dict.db) trong mục Từ điển trước.".into(),
        )
    })?;
    dict_pack_repo::generate_starter_deck(
        &mut user_conn,
        pack_conn,
        &preset_id,
        &deck_name,
        limit.unwrap_or(100),
    )
}

#[tauri::command]
pub async fn download_latest_dict_pack(
    app: AppHandle,
    db: State<'_, DbState>,
    dict_pack: State<'_, DictPackState>,
    profile: Option<String>,
) -> AppResult<DictPackInfo> {
    let selected_profile = match profile.as_deref() {
        Some("full") => "full",
        _ => "modern",
    };

    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    fs::create_dir_all(&app_dir).map_err(|e| AppError::Internal(e.to_string()))?;

    let client = http::build_client(180)?;
    let ua = format!("V-Learning/{}", env!("CARGO_PKG_VERSION"));
    let resp = client
        .get(GITHUB_RELEASES_URL)
        .header("User-Agent", &ua)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Không thể kết nối GitHub Releases: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "GitHub API trả về mã {}",
            resp.status()
        )));
    }

    let releases = resp
        .json::<Vec<ReleaseItem>>()
        .await
        .map_err(|e| AppError::Internal(format!("Dữ liệu releases không hợp lệ: {e}")))?;

    let Some((asset_name, download_url)) = find_dict_pack_asset(&releases, selected_profile) else {
        return Err(AppError::Validation(format!(
            "Chưa tìm thấy gói từ điển dict-{selected_profile}.db(.zst) trên GitHub Releases."
        )));
    };

    let mut asset_resp = client
        .get(&download_url)
        .header("User-Agent", &ua)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Không thể tải gói từ điển: {e}")))?;

    if !asset_resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Tải gói từ điển thất bại (HTTP {})",
            asset_resp.status()
        )));
    }

    let pack_path = app_dir.join("dict.db");
    let tmp_db_path = pack_path.with_extension("db.tmp");
    let is_zst = asset_name.ends_with(".zst");
    let dl_path = if is_zst {
        app_dir.join("dict.download.zst.tmp")
    } else {
        tmp_db_path.clone()
    };

    {
        let mut out = File::create(&dl_path).map_err(|e| AppError::Internal(e.to_string()))?;
        while let Some(chunk) = asset_resp
            .chunk()
            .await
            .map_err(|e| AppError::Internal(format!("Lỗi khi tải gói từ điển: {e}")))?
        {
            out.write_all(&chunk)
                .map_err(|e| AppError::Internal(e.to_string()))?;
        }
        out.flush().map_err(|e| AppError::Internal(e.to_string()))?;
    }

    if is_zst {
        let decomp_res = (|| -> AppResult<()> {
            let zst_file = File::open(&dl_path).map_err(|e| AppError::Internal(e.to_string()))?;
            let mut decoder = StreamingDecoder::new(zst_file).map_err(|e| {
                AppError::Validation(format!("Không thể giải nén gói .db.zst: {e}"))
            })?;
            let mut db_out =
                File::create(&tmp_db_path).map_err(|e| AppError::Internal(e.to_string()))?;
            std::io::copy(&mut decoder, &mut db_out)
                .map_err(|e| AppError::Validation(format!("Lỗi giải nén dict.db.zst: {e}")))?;
            Ok(())
        })();
        let _ = fs::remove_file(&dl_path);
        if let Err(err) = decomp_res {
            let _ = fs::remove_file(&tmp_db_path);
            return Err(err);
        }
    }

    let info = dict_pack_repo::finish_pack_install(&dict_pack, &pack_path)?;
    if let Ok(conn) = db.0.lock() {
        let _ = conn.execute(
            "DELETE FROM dictionary_entries WHERE source IN ('anhviet109k', 'ipa-dict', 'fvdp', 'ipa-tsv')",
            [],
        );
    }
    Ok(info)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn find_dict_pack_asset_skips_drafts_and_prefers_zst() {
        let releases = vec![
            ReleaseItem {
                draft: true,
                assets: vec![ReleaseAsset {
                    name: "dict-modern.db.zst".into(),
                    browser_download_url: "https://example.com/draft.zst".into(),
                }],
            },
            ReleaseItem {
                draft: false,
                assets: vec![ReleaseAsset {
                    name: "V-Learning_0.3.0.AppImage".into(),
                    browser_download_url: "https://example.com/app.AppImage".into(),
                }],
            },
            ReleaseItem {
                draft: false,
                assets: vec![
                    ReleaseAsset {
                        name: "dict-modern.db".into(),
                        browser_download_url: "https://example.com/modern.db".into(),
                    },
                    ReleaseAsset {
                        name: "dict-modern.db.zst".into(),
                        browser_download_url: "https://example.com/modern.db.zst".into(),
                    },
                ],
            },
        ];

        let found = find_dict_pack_asset(&releases, "modern").expect("found modern");
        assert_eq!(found.0, "dict-modern.db.zst");
        assert_eq!(found.1, "https://example.com/modern.db.zst");
        assert!(find_dict_pack_asset(&releases, "full").is_none());
    }
}
