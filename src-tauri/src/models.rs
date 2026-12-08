use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Deck {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub new_cards_per_day: i64,
    pub desired_retention: f64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckWithStats {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub new_cards_per_day: i64,
    pub desired_retention: f64,
    pub created_at: i64,
    pub total_cards: i64,
    pub new_count: i64,
    pub due_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateDeckInput {
    pub name: String,
    pub description: Option<String>,
    pub new_cards_per_day: Option<i64>,
    pub desired_retention: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDeckInput {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub new_cards_per_day: Option<i64>,
    pub desired_retention: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub deck_id: String,
    pub note_type: String,
    pub word: String,
    pub ipa: Option<String>,
    pub meaning: String,
    pub example_sentence: Option<String>,
    pub collocations: Vec<String>,
    #[serde(default)]
    pub audio_path: Option<String>,
    #[serde(default)]
    pub image_path: Option<String>,
    pub tags: Vec<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteInput {
    pub deck_id: String,
    pub note_type: String,
    pub word: String,
    pub ipa: Option<String>,
    pub meaning: String,
    pub example_sentence: Option<String>,
    pub collocations: Option<Vec<String>>,
    #[serde(default)]
    pub audio_path: Option<String>,
    #[serde(default)]
    pub image_path: Option<String>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNoteInput {
    pub id: String,
    pub word: String,
    pub ipa: Option<String>,
    pub meaning: String,
    pub example_sentence: Option<String>,
    pub collocations: Option<Vec<String>>,
    #[serde(default)]
    pub audio_path: Option<String>,
    #[serde(default)]
    pub image_path: Option<String>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub id: String,
    pub note_id: String,
    pub card_template: String,
    pub state: i64,
    pub due: i64,
    pub stability: f64,
    pub difficulty: f64,
    pub elapsed_days: i64,
    pub scheduled_days: i64,
    pub reps: i64,
    pub lapses: i64,
    pub last_review: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IntervalPreview {
    pub again: String,
    pub hard: String,
    pub good: String,
    pub easy: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyCard {
    pub card: Card,
    pub note: Note,
    pub desired_retention: f64,
    pub intervals: IntervalPreview,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStats {
    pub reviewed_today: i64,
    pub new_learned_today: i64,
    pub due_remaining: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DictionarySense {
    pub pos: String,
    pub definition_en: Option<String>,
    pub definition_vi: Option<String>,
    pub examples: Vec<String>,
    pub tags: Vec<String>,
    pub synonyms: Vec<String>,
    pub antonyms: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DictionaryEntry {
    pub id: i64,
    pub word: String,
    pub ipa: Option<String>,
    pub ipa_us: Option<String>,
    pub ipa_uk: Option<String>,
    pub pos: Option<String>,
    pub meaning_vi: Option<String>,
    pub meaning_en: Option<String>,
    pub example_sentence: Option<String>,
    pub audio_url: Option<String>,
    pub source: String,
    pub matched_form: Option<String>,
    #[serde(default)]
    pub cefr_level: Option<String>,
    #[serde(default)]
    pub goals: Vec<String>,
    pub variants: Vec<String>,
    pub sources: Vec<String>,
    pub senses: Vec<DictionarySense>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StarterDeckPreset {
    pub id: String,
    pub category: String,
    pub available_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertDictionaryInput {
    pub word: String,
    pub ipa: Option<String>,
    pub pos: Option<String>,
    pub meaning_vi: Option<String>,
    pub meaning_en: Option<String>,
    pub example_sentence: Option<String>,
    pub audio_url: Option<String>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSettings {
    pub base_url: String,
    pub api_key: String,
    pub model: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPracticeFeedback {
    pub feedback: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApkgImportReport {
    pub deck_id: String,
    pub deck_name: String,
    pub imported: i64,
    pub skipped: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HeatmapDay {
    pub date: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForecastDay {
    pub date: String,
    pub due_count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RatingCounts {
    pub again: i64,
    pub hard: i64,
    pub good: i64,
    pub easy: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeechWord {
    pub word: String,
    pub meaning: String,
    pub lapses: i64,
    pub reps: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsSummary {
    pub streak_days: i64,
    pub total_reviews: i64,
    pub true_retention: f64,
    pub forget_rate: f64,
    pub mature_cards: i64,
    pub total_notes: i64,
    pub total_cards: i64,
    pub new_cards: i64,
    pub learning_cards: i64,
    pub young_cards: i64,
    pub rating_counts: RatingCounts,
    pub total_study_ms: i64,
    pub avg_duration_ms: i64,
    pub study_ms_today: i64,
    pub hourly_weekday_heatmap: Vec<Vec<i64>>,
    pub peak_hour: Option<i64>,
    pub peak_weekday: Option<i64>,
    pub leech_words: Vec<LeechWord>,
    pub heatmap: Vec<HeatmapDay>,
    pub forecast_7d: Vec<ForecastDay>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebDavSettings {
    pub url: String,
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRestoreReport {
    pub decks: i64,
    pub notes: i64,
    pub cards: i64,
    pub review_logs: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GoogleDriveSettings {
    pub client_id: String,
    pub client_secret: String,
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
    pub user_email: String,
    #[serde(default)]
    pub last_synced_remote_modified: String,
    #[serde(default)]
    pub auto_sync: bool,
    #[serde(default)]
    pub local_dirty: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleDriveStatus {
    pub connected: bool,
    pub user_email: String,
    pub client_id: String,
    pub has_client_secret: bool,
    pub auto_sync: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleOAuthStart {
    pub auth_url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleDriveBackupInfo {
    pub exists: bool,
    pub modified_time: Option<String>,
    pub size_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleDrivePushResult {
    pub pushed: bool,
    pub conflict: bool,
    pub remote_modified_time: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleDriveStartupSyncResult {
    pub action: String,
    pub report: Option<BackupRestoreReport>,
    pub remote_modified_time: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalBackupEntry {
    pub filename: String,
    pub created_at: i64,
    pub size_bytes: u64,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsSettings {
    pub fallback_order: Vec<String>,
    pub voice: String,
    #[serde(default)]
    pub provider_voices: std::collections::HashMap<String, String>,
}

impl Default for TtsSettings {
    fn default() -> Self {
        let mut provider_voices = std::collections::HashMap::new();
        provider_voices.insert("google_tts".to_string(), "en-US".to_string());
        provider_voices.insert("youdao_tts".to_string(), "us".to_string());
        Self {
            fallback_order: vec![
                "google_tts".to_string(),
                "youdao_tts".to_string(),
                "system_tts".to_string(),
            ],
            voice: "en-US".to_string(),
            provider_voices,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub release_notes: Option<String>,
    pub published_at: Option<String>,
}
