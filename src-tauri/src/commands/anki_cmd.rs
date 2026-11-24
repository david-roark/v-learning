use std::path::Path;

use tauri::{AppHandle, State};

use crate::anki;
use crate::db::DbState;
use crate::error::{AppError, AppResult};
use crate::models::ApkgImportReport;

#[tauri::command]
pub async fn import_apkg(
    app: AppHandle,
    db: State<'_, DbState>,
    deck_name: String,
    bytes: Vec<u8>,
) -> AppResult<ApkgImportReport> {
    let media_dir = crate::media::note_media_dir(&app)?;
    let mut conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    anki::import_apkg_bytes(&mut conn, &deck_name, &bytes, Some(&media_dir))
}

#[tauri::command]
pub async fn import_apkg_from_path(
    app: AppHandle,
    db: State<'_, DbState>,
    path: String,
    deck_name: Option<String>,
) -> AppResult<ApkgImportReport> {
    let media_dir = crate::media::note_media_dir(&app)?;
    let resolved_name = deck_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            Path::new(&path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Imported Anki Deck")
                .to_string()
        });

    let mut conn =
        db.0.lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".into()))?;
    anki::import_apkg_path(&mut conn, &resolved_name, &path, Some(&media_dir))
}
