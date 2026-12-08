use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::http;
use crate::models::AppUpdateInfo;

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/david-roark/v-learning/releases/latest";
const RELEASES_FALLBACK_URL: &str = "https://github.com/david-roark/v-learning/releases";

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: Option<String>,
    body: Option<String>,
    published_at: Option<String>,
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64, bool)> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    if trimmed.is_empty() {
        return None;
    }
    let (core, is_prerelease) = match trimmed.split_once('-') {
        Some((c, _pre)) => (c, true),
        None => (trimmed, false),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch, is_prerelease))
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    let Some((cmaj, cmin, cpat, cpre)) = parse_semver(current) else {
        return false;
    };
    let Some((lmaj, lmin, lpat, lpre)) = parse_semver(latest) else {
        return false;
    };
    match (lmaj, lmin, lpat).cmp(&(cmaj, cmin, cpat)) {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Less => false,
        std::cmp::Ordering::Equal => cpre && !lpre,
    }
}

#[tauri::command]
pub async fn check_app_update() -> AppResult<AppUpdateInfo> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let client = http::build_client(6)?;
    let resp = client
        .get(GITHUB_LATEST_RELEASE_URL)
        .header("User-Agent", format!("V-Learning/{current}"))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Không thể kiểm tra cập nhật: {e}")))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(AppUpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            has_update: false,
            release_url: RELEASES_FALLBACK_URL.to_string(),
            release_notes: None,
            published_at: None,
        });
    }

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "GitHub API trả về mã {}",
            resp.status()
        )));
    }

    let release = resp
        .json::<GitHubRelease>()
        .await
        .map_err(|e| AppError::Internal(format!("Dữ liệu release không hợp lệ: {e}")))?;

    let latest_clean = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let has_update = is_newer_version(&current, &latest_clean);

    Ok(AppUpdateInfo {
        current_version: current,
        latest_version: latest_clean,
        has_update,
        release_url: release
            .html_url
            .unwrap_or_else(|| RELEASES_FALLBACK_URL.to_string()),
        release_notes: release.body.filter(|b| !b.trim().is_empty()),
        published_at: release.published_at,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_newer_version_compares_semver_accurately() {
        assert!(is_newer_version("0.3.0", "0.3.1"));
        assert!(is_newer_version("0.3.0", "v0.4.0"));
        assert!(is_newer_version("0.3.9", "1.0.0"));
        assert!(is_newer_version("0.3.0-beta.1", "0.3.0"));

        assert!(!is_newer_version("0.3.0", "0.3.0"));
        assert!(!is_newer_version("0.3.0", "v0.3.0"));
        assert!(!is_newer_version("0.4.0", "0.3.9"));
        assert!(!is_newer_version("0.3.0", "0.3.0-rc.1"));
    }
}
