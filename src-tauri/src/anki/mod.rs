use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Cursor, Read, Seek, Write};
use std::path::Path;

use rusqlite::Connection;
use ruzstd::StreamingDecoder;
use serde_json::Value;
use uuid::Uuid;
use zip::ZipArchive;

use crate::db::{deck_repo, note_repo};
use crate::error::{AppError, AppResult};
use crate::models::{ApkgImportReport, CreateDeckInput, CreateNoteInput};

fn unwrap_cloze(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find("{{c") {
        out.push_str(&rest[..start]);
        let after_c = &rest[start + 3..];
        if let Some(colons) = after_c.find("::") {
            let digits = &after_c[..colons];
            if !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit()) {
                let body_start = start + 3 + colons + 2;
                if let Some(end_rel) = rest[body_start..].find("}}") {
                    let body = &rest[body_start..body_start + end_rel];
                    let clean_body = body.split("::").next().unwrap_or(body);
                    out.push_str(clean_body);
                    rest = &rest[body_start + end_rel + 2..];
                    continue;
                }
            }
        }
        out.push_str("{{c");
        rest = after_c;
    }
    out.push_str(rest);
    out
}

fn strip_html_and_sound(input: &str) -> String {
    // First remove [sound:...] tags without stripping legitimate [n.], [adj.], or IPA brackets
    let mut no_sound = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(pos) = rest.find("[sound:") {
        no_sound.push_str(&rest[..pos]);
        if let Some(end_rel) = rest[pos..].find(']') {
            rest = &rest[pos + end_rel + 1..];
        } else {
            rest = &rest[pos + 7..];
        }
    }
    no_sound.push_str(rest);

    let uncloze = unwrap_cloze(&no_sound);

    let mut out = String::with_capacity(uncloze.len());
    let mut in_tag = false;
    for ch in uncloze.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => {
                in_tag = false;
                out.push(' ');
            }
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }

    let decoded = out
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'");

    decoded.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn load_model_fields(anki: &Connection) -> HashMap<i64, Vec<String>> {
    let mut map: HashMap<i64, Vec<String>> = HashMap::new();

    // Anki 2.1.28+ / schema v18+ stores note type fields in the `fields` table
    if let Ok(mut stmt) = anki.prepare("SELECT ntid, name FROM fields ORDER BY ntid, ord")
        && let Ok(rows) = stmt.query_map([], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
        })
    {
        for row in rows.flatten() {
            map.entry(row.0)
                .or_default()
                .push(row.1.trim().to_lowercase());
        }
        if !map.is_empty() {
            return map;
        }
    }

    let Ok(models_json) = anki.query_row("SELECT models FROM col LIMIT 1", [], |row| {
        row.get::<_, String>(0)
    }) else {
        return map;
    };
    let Ok(Value::Object(models)) = serde_json::from_str::<Value>(&models_json) else {
        return map;
    };
    for (mid_str, model_val) in models {
        let Ok(mid) = mid_str.parse::<i64>() else {
            continue;
        };
        if let Some(flds) = model_val.get("flds").and_then(|v| v.as_array()) {
            let names: Vec<String> = flds
                .iter()
                .map(|f| {
                    f.get("name")
                        .and_then(|n| n.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_lowercase()
                })
                .collect();
            map.insert(mid, names);
        }
    }
    map
}

fn pick_by_patterns(parts: &[&str], field_names: &[String], patterns: &[&str]) -> Option<String> {
    for pat in patterns {
        for (idx, name) in field_names.iter().enumerate() {
            if name.contains(pat)
                && let Some(raw) = parts.get(idx)
            {
                let cleaned = strip_html_and_sound(raw);
                if !cleaned.is_empty() {
                    return Some(cleaned);
                }
            }
        }
    }
    None
}

fn extract_note_fields(
    parts: &[&str],
    field_names: Option<&Vec<String>>,
) -> (String, String, Option<String>, Option<String>) {
    if let Some(names) = field_names
        && !names.is_empty()
    {
        let word = pick_by_patterns(
            parts,
            names,
            &[
                "keyword",
                "word",
                "front",
                "term",
                "english",
                "expression",
                "vocab",
            ],
        )
        .unwrap_or_else(|| strip_html_and_sound(parts.first().copied().unwrap_or("")));

        let mut meaning = pick_by_patterns(
            parts,
            names,
            &[
                "short vietnamese",
                "vietnamese",
                "meaning",
                "definition",
                "back",
                "translation",
                "nghĩa",
                "full vietnamese",
                "answer",
                "gloss",
            ],
        )
        .unwrap_or_else(|| strip_html_and_sound(parts.get(1).copied().unwrap_or("")));

        if meaning.is_empty() {
            for raw in parts {
                let candidate = strip_html_and_sound(raw);
                if !candidate.is_empty() && candidate != word {
                    meaning = candidate;
                    break;
                }
            }
        }

        let ipa = pick_by_patterns(
            parts,
            names,
            &["transcription", "ipa", "phonetic", "pronunciation"],
        );

        let example = pick_by_patterns(
            parts,
            names,
            &["example", "explanation", "sentence", "context"],
        );

        return (word, meaning, ipa, example);
    }

    let word = strip_html_and_sound(parts.first().copied().unwrap_or(""));
    let meaning = strip_html_and_sound(parts.get(1).copied().unwrap_or(""));
    let example = parts
        .get(2)
        .map(|s| strip_html_and_sound(s))
        .filter(|s| !s.is_empty());

    (word, meaning, None, example)
}

fn extract_first_sound_file(text: &str) -> Option<String> {
    let start = text.find("[sound:")?;
    let rest = &text[start + 7..];
    let end = rest.find(']')?;
    let name = rest[..end].trim();
    if name.is_empty() {
        None
    } else {
        Some(name.to_string())
    }
}

fn extract_first_img_src(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let img_pos = lower.find("<img")?;
    let tag_rest = &html[img_pos..];
    let tag_end = tag_rest.find('>')?;
    let tag = &tag_rest[..tag_end];
    let tag_lower = &lower[img_pos..img_pos + tag_end];

    let src_idx = tag_lower.find("src=")?;
    let val = tag[src_idx + 4..].trim_start();
    let raw = if let Some(after_q) = val.strip_prefix('"') {
        after_q.split('"').next().unwrap_or("")
    } else if let Some(after_q) = val.strip_prefix('\'') {
        after_q.split('\'').next().unwrap_or("")
    } else {
        val.split(|c: char| c.is_whitespace() || c == '>')
            .next()
            .unwrap_or("")
    };

    let trimmed = raw.trim();
    let lower_val = trimmed.to_ascii_lowercase();
    if trimmed.is_empty()
        || lower_val.starts_with("http://")
        || lower_val.starts_with("https://")
        || lower_val.starts_with("data:")
    {
        return None;
    }
    let clean = trimmed.split(['?', '#']).next().unwrap_or("").trim();
    if clean.is_empty() {
        None
    } else {
        Some(clean.to_string())
    }
}

fn extract_note_media(
    parts: &[&str],
    field_names: Option<&Vec<String>>,
) -> (Option<String>, Option<String>) {
    let mut audio = None;
    let mut image = None;

    if let Some(names) = field_names
        && !names.is_empty()
    {
        let audio_patterns = [
            "sound",
            "audio",
            "pronunciation",
            "voice",
            "keyword",
            "word",
            "front",
        ];
        'audio_search: for pat in audio_patterns {
            for (idx, name) in names.iter().enumerate() {
                if name.contains(pat)
                    && let Some(raw) = parts.get(idx)
                    && let Some(found) = extract_first_sound_file(raw)
                {
                    audio = Some(found);
                    break 'audio_search;
                }
            }
        }

        let img_patterns = ["img", "image", "picture", "photo", "media"];
        'img_search: for pat in img_patterns {
            for (idx, name) in names.iter().enumerate() {
                if name.contains(pat)
                    && let Some(raw) = parts.get(idx)
                    && let Some(found) = extract_first_img_src(raw)
                {
                    image = Some(found);
                    break 'img_search;
                }
            }
        }
    }

    if audio.is_none() {
        for raw in parts {
            if let Some(found) = extract_first_sound_file(raw) {
                audio = Some(found);
                break;
            }
        }
    }
    if image.is_none() {
        for raw in parts {
            if let Some(found) = extract_first_img_src(raw) {
                image = Some(found);
                break;
            }
        }
    }

    (audio, image)
}

fn sanitize_media_filename(deck_prefix: &str, original: &str) -> String {
    let base = original.rsplit(['/', '\\']).next().unwrap_or(original);
    let clean_char = |c: char| {
        if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
            c
        } else {
            '_'
        }
    };
    if let Some((stem, ext)) = base.rsplit_once('.') {
        let clean_stem: String = stem.chars().map(clean_char).take(80).collect();
        let clean_ext: String = ext.chars().map(clean_char).take(12).collect();
        let stem_final = if clean_stem.is_empty() {
            "media"
        } else {
            &clean_stem
        };
        if clean_ext.is_empty() {
            format!("{deck_prefix}_{stem_final}")
        } else {
            format!("{deck_prefix}_{stem_final}.{clean_ext}")
        }
    } else {
        let clean_stem: String = base.chars().map(clean_char).take(80).collect();
        let stem_final = if clean_stem.is_empty() {
            "media"
        } else {
            &clean_stem
        };
        format!("{deck_prefix}_{stem_final}")
    }
}

const ZSTD_MAGIC: [u8; 4] = [0x28, 0xB5, 0x2F, 0xFD];

fn decompress_zstd_bytes(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut decoder = StreamingDecoder::new(Cursor::new(bytes)).ok()?;
    let mut out = Vec::new();
    decoder.read_to_end(&mut out).ok()?;
    Some(out)
}

fn read_varint(bytes: &[u8], pos: &mut usize) -> Option<u64> {
    let mut val = 0_u64;
    let mut shift = 0_u32;
    while *pos < bytes.len() && shift < 64 {
        let b = bytes[*pos];
        *pos += 1;
        val |= u64::from(b & 0x7F) << shift;
        if (b & 0x80) == 0 {
            return Some(val);
        }
        shift += 7;
    }
    None
}

fn parse_protobuf_media_entries(bytes: &[u8]) -> HashMap<String, String> {
    let mut name_to_key = HashMap::new();
    let mut pos = 0_usize;
    let mut idx = 0_usize;

    while pos < bytes.len() {
        let Some(tag) = read_varint(bytes, &mut pos) else {
            break;
        };
        let field_num = tag >> 3;
        let wire_type = tag & 0x07;
        if wire_type != 2 {
            break;
        }
        let Some(len_u64) = read_varint(bytes, &mut pos) else {
            break;
        };
        let Ok(len) = usize::try_from(len_u64) else {
            break;
        };
        if pos.saturating_add(len) > bytes.len() {
            break;
        }
        let entry_bytes = &bytes[pos..pos + len];
        pos += len;

        if field_num == 1 {
            let mut epos = 0_usize;
            while epos < entry_bytes.len() {
                let Some(etag) = read_varint(entry_bytes, &mut epos) else {
                    break;
                };
                let efnum = etag >> 3;
                let ewire = etag & 0x07;
                match ewire {
                    2 => {
                        let Some(elen_u64) = read_varint(entry_bytes, &mut epos) else {
                            break;
                        };
                        let Ok(elen) = usize::try_from(elen_u64) else {
                            break;
                        };
                        if epos.saturating_add(elen) > entry_bytes.len() {
                            break;
                        }
                        if efnum == 1
                            && let Ok(name) = std::str::from_utf8(&entry_bytes[epos..epos + elen])
                            && !name.trim().is_empty()
                        {
                            name_to_key.insert(name.to_string(), idx.to_string());
                        }
                        epos += elen;
                    }
                    0 => {
                        if read_varint(entry_bytes, &mut epos).is_none() {
                            break;
                        }
                    }
                    5 => {
                        if epos.saturating_add(4) > entry_bytes.len() {
                            break;
                        }
                        epos += 4;
                    }
                    1 => {
                        if epos.saturating_add(8) > entry_bytes.len() {
                            break;
                        }
                        epos += 8;
                    }
                    _ => break,
                }
            }
            idx += 1;
        }
    }
    name_to_key
}

fn load_media_map<R: Read + Seek>(archive: &mut ZipArchive<R>) -> HashMap<String, String> {
    let mut name_to_key = HashMap::new();
    let Ok(mut entry) = archive.by_name("media") else {
        return name_to_key;
    };
    let mut raw_bytes = Vec::new();
    if entry.read_to_end(&mut raw_bytes).is_err() {
        return name_to_key;
    }

    let decoded_bytes = if raw_bytes.starts_with(&ZSTD_MAGIC) {
        decompress_zstd_bytes(&raw_bytes).unwrap_or(raw_bytes)
    } else {
        raw_bytes
    };

    if let Ok(raw_str) = std::str::from_utf8(&decoded_bytes)
        && let Ok(Value::Object(map)) = serde_json::from_str::<Value>(raw_str)
    {
        for (zip_key, val) in map {
            if let Some(orig_name) = val.as_str()
                && !orig_name.trim().is_empty()
            {
                name_to_key.insert(orig_name.to_string(), zip_key);
            }
        }
        return name_to_key;
    }

    parse_protobuf_media_entries(&decoded_bytes)
}

fn extract_media_entry<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    name_to_key: &HashMap<String, String>,
    dir: &Path,
    deck_prefix: &str,
    cache: &mut HashMap<String, String>,
    orig_name: &str,
) -> Option<String> {
    if let Some(cached) = cache.get(orig_name) {
        return Some(cached.clone());
    }
    let zip_key = name_to_key
        .get(orig_name)
        .map(String::as_str)
        .unwrap_or(orig_name);
    let mut entry = archive.by_name(zip_key).ok()?;
    let dest_name = sanitize_media_filename(deck_prefix, orig_name);
    let dest_path = dir.join(&dest_name);
    let mut out_file = File::create(&dest_path).ok()?;

    let mut head = [0_u8; 4];
    let head_len = entry.read(&mut head).ok()?;
    let copy_ok = if head_len == 4 && head == ZSTD_MAGIC {
        let chained = Cursor::new(head).chain(entry);
        match StreamingDecoder::new(chained) {
            Ok(mut decoder) => std::io::copy(&mut decoder, &mut out_file).is_ok(),
            Err(_) => false,
        }
    } else {
        out_file.write_all(&head[..head_len]).is_ok()
            && std::io::copy(&mut entry, &mut out_file).is_ok()
    };

    if !copy_ok {
        let _ = fs::remove_file(&dest_path);
        return None;
    }
    cache.insert(orig_name.to_string(), dest_name.clone());
    Some(dest_name)
}

pub fn import_apkg_reader<R: Read + Seek>(
    conn: &mut Connection,
    deck_name: &str,
    reader: R,
    media_dir: Option<&Path>,
) -> AppResult<ApkgImportReport> {
    let mut archive = ZipArchive::new(reader)
        .map_err(|e| AppError::Validation(format!("File .apkg không hợp lệ: {e}")))?;

    let db_entry_name = if archive.by_name("collection.anki21b").is_ok() {
        "collection.anki21b"
    } else if archive.by_name("collection.anki21").is_ok() {
        "collection.anki21"
    } else if archive.by_name("collection.anki2").is_ok() {
        "collection.anki2"
    } else {
        return Err(AppError::Validation(
            "Không tìm thấy collection.anki2/anki21/anki21b trong file .apkg".into(),
        ));
    };

    let temp_path = std::env::temp_dir().join(format!("vlearning_apkg_{}.db", Uuid::new_v4()));
    {
        let mut entry = archive
            .by_name(db_entry_name)
            .map_err(|e| AppError::Internal(e.to_string()))?;
        let mut out_file =
            File::create(&temp_path).map_err(|e| AppError::Internal(e.to_string()))?;

        let mut head = [0_u8; 4];
        let head_len = entry
            .read(&mut head)
            .map_err(|e| AppError::Internal(e.to_string()))?;
        if head_len == 4 && head == ZSTD_MAGIC {
            let chained = Cursor::new(head).chain(entry);
            let mut decoder = StreamingDecoder::new(chained).map_err(|e| {
                AppError::Validation(format!("Không thể giải nén {db_entry_name}: {e}"))
            })?;
            std::io::copy(&mut decoder, &mut out_file)
                .map_err(|e| AppError::Validation(format!("Lỗi giải nén {db_entry_name}: {e}")))?;
        } else {
            out_file
                .write_all(&head[..head_len])
                .map_err(|e| AppError::Internal(e.to_string()))?;
            std::io::copy(&mut entry, &mut out_file)
                .map_err(|e| AppError::Internal(e.to_string()))?;
        }
    }

    let anki_conn = Connection::open(&temp_path);
    let result = (|| -> AppResult<ApkgImportReport> {
        let anki = anki_conn?;
        let model_fields = load_model_fields(&anki);

        let has_mid = anki.prepare("SELECT mid, flds FROM notes LIMIT 0").is_ok();
        let has_tags = anki.prepare("SELECT tags FROM notes LIMIT 0").is_ok();

        let mut raw_notes: Vec<(Option<i64>, String, Option<String>)> = Vec::new();
        if has_mid && has_tags {
            let mut stmt = anki.prepare("SELECT mid, flds, tags FROM notes")?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    Some(row.get::<_, i64>(0)?),
                    row.get::<_, String>(1)?,
                    Some(row.get::<_, String>(2)?),
                ))
            })?;
            for r in rows {
                raw_notes.push(r?);
            }
        } else if has_mid {
            let mut stmt = anki.prepare("SELECT mid, flds FROM notes")?;
            let rows = stmt.query_map([], |row| {
                Ok((Some(row.get::<_, i64>(0)?), row.get::<_, String>(1)?, None))
            })?;
            for r in rows {
                raw_notes.push(r?);
            }
        } else {
            let mut stmt = anki.prepare("SELECT flds FROM notes")?;
            let rows = stmt.query_map([], |row| Ok((None, row.get::<_, String>(0)?, None)))?;
            for r in rows {
                raw_notes.push(r?);
            }
        }

        let clean_name = if deck_name.trim().is_empty() {
            "Imported Anki Deck".to_string()
        } else {
            deck_name.trim().to_string()
        };

        let deck = deck_repo::create_deck(
            conn,
            CreateDeckInput {
                name: clean_name.clone(),
                description: Some("Imported from Anki (.apkg)".into()),
                new_cards_per_day: None,
                desired_retention: None,
            },
        )?;

        let mut imported = 0_i64;
        let mut skipped = 0_i64;

        let name_to_key = if media_dir.is_some() {
            load_media_map(&mut archive)
        } else {
            HashMap::new()
        };
        if let Some(dir) = media_dir {
            fs::create_dir_all(dir).map_err(|e| AppError::Internal(e.to_string()))?;
        }
        let deck_prefix: String = deck.id.chars().take(8).collect();
        let mut extracted_cache: HashMap<String, String> = HashMap::new();

        for (mid_opt, flds, raw_tags) in raw_notes {
            let parts: Vec<&str> = flds.split('\x1f').collect();
            let field_names = mid_opt.and_then(|mid| model_fields.get(&mid));
            let (word, meaning, ipa, example) = extract_note_fields(&parts, field_names);

            if word.is_empty() || meaning.is_empty() {
                skipped += 1;
                continue;
            }

            let tags = raw_tags.and_then(|t| {
                let items: Vec<String> = t.split_whitespace().map(str::to_string).collect();
                if items.is_empty() { None } else { Some(items) }
            });

            let (audio_path, image_path) = if let Some(dir) = media_dir {
                let (audio_ref, image_ref) = extract_note_media(&parts, field_names);
                let saved_audio = audio_ref.and_then(|name| {
                    extract_media_entry(
                        &mut archive,
                        &name_to_key,
                        dir,
                        &deck_prefix,
                        &mut extracted_cache,
                        &name,
                    )
                });
                let saved_image = image_ref.and_then(|name| {
                    extract_media_entry(
                        &mut archive,
                        &name_to_key,
                        dir,
                        &deck_prefix,
                        &mut extracted_cache,
                        &name,
                    )
                });
                (saved_audio, saved_image)
            } else {
                (None, None)
            };

            match note_repo::create_note(
                conn,
                CreateNoteInput {
                    deck_id: deck.id.clone(),
                    note_type: "vocab".into(),
                    word,
                    ipa,
                    meaning,
                    example_sentence: example,
                    collocations: None,
                    audio_path,
                    image_path,
                    tags,
                },
            ) {
                Ok(_) => imported += 1,
                Err(_) => skipped += 1,
            }
        }

        Ok(ApkgImportReport {
            deck_id: deck.id,
            deck_name: clean_name,
            imported,
            skipped,
        })
    })();

    let _ = fs::remove_file(&temp_path);
    result
}

pub fn import_apkg_path(
    conn: &mut Connection,
    deck_name: &str,
    path: &str,
    media_dir: Option<&Path>,
) -> AppResult<ApkgImportReport> {
    let file = File::open(path)
        .map_err(|e| AppError::Validation(format!("Không thể mở file .apkg: {e}")))?;
    import_apkg_reader(conn, deck_name, file, media_dir)
}

pub fn import_apkg_bytes(
    conn: &mut Connection,
    deck_name: &str,
    bytes: &[u8],
    media_dir: Option<&Path>,
) -> AppResult<ApkgImportReport> {
    import_apkg_reader(conn, deck_name, Cursor::new(bytes), media_dir)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory_for_test;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    #[test]
    fn import_apkg_extracts_notes_and_strips_html() {
        let anki_tmp = std::env::temp_dir().join(format!("test_anki_{}.db", Uuid::new_v4()));
        {
            let anki = Connection::open(&anki_tmp).expect("create anki db");
            anki.execute_batch("CREATE TABLE notes (id INTEGER PRIMARY KEY, flds TEXT NOT NULL);")
                .expect("create table");
            anki.execute(
                "INSERT INTO notes (id, flds) VALUES (1, ?1)",
                ["<b>ephemeral</b>[sound:test.mp3]\x1f<div>ngắn ngủi</div>\x1fFashions are ephemeral."],
            )
            .expect("insert note");
        }
        let anki_bytes = fs::read(&anki_tmp).expect("read anki db");
        let _ = fs::remove_file(&anki_tmp);

        let mut zip_buf = Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut zip_buf);
            zip.start_file("collection.anki2", SimpleFileOptions::default())
                .expect("start file");
            zip.write_all(&anki_bytes).expect("write db");
            zip.finish().expect("finish zip");
        }

        let mut conn = open_in_memory_for_test();
        let report = import_apkg_bytes(&mut conn, "My Anki Deck", zip_buf.get_ref(), None)
            .expect("import apkg");
        assert_eq!(report.imported, 1);
        assert_eq!(report.skipped, 0);

        let notes = note_repo::list_notes_by_deck(&conn, &report.deck_id).expect("list");
        assert_eq!(notes[0].word, "ephemeral");
        assert_eq!(notes[0].meaning, "ngắn ngủi");
        assert_eq!(
            notes[0].example_sentence.as_deref(),
            Some("Fashions are ephemeral.")
        );
    }

    #[test]
    fn import_apkg_path_maps_named_anki_model_fields_and_clozes() {
        let anki_tmp = std::env::temp_dir().join(format!("test_anki_named_{}.db", Uuid::new_v4()));
        let apkg_tmp =
            std::env::temp_dir().join(format!("test_anki_named_{}.apkg", Uuid::new_v4()));
        {
            let anki = Connection::open(&anki_tmp).expect("create anki db");
            anki.execute_batch(
                "CREATE TABLE col (models TEXT NOT NULL);
                 CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER NOT NULL, flds TEXT NOT NULL);",
            )
            .expect("create tables");
            let models = r#"{"123":{"name":"4000Book4","flds":[{"name":"№"},{"name":"Keyword"},{"name":"IMG"},{"name":"Sound"},{"name":"Short Vietnamese"},{"name":"Transcription"},{"name":"Explanation"}]}}"#;
            anki.execute("INSERT INTO col (models) VALUES (?1)", [models])
                .expect("insert col");
            anki.execute(
                "INSERT INTO notes (id, mid, flds) VALUES (1, 123, ?1)",
                ["1801\x1faroma\x1f<img src='a.jpg'>\x1f[sound:a.mp3]\x1fmùi thơm\x1f[ə'rəumə]\x1f<div>An {{c1::aroma}} is a scent.&nbsp;</div>"],
            )
            .expect("insert note");
        }
        let anki_bytes = fs::read(&anki_tmp).expect("read anki db");
        let _ = fs::remove_file(&anki_tmp);

        {
            let file = File::create(&apkg_tmp).expect("create apkg");
            let mut zip = zip::ZipWriter::new(file);
            zip.start_file("collection.anki2", SimpleFileOptions::default())
                .expect("start file");
            zip.write_all(&anki_bytes).expect("write db");
            zip.finish().expect("finish zip");
        }

        let mut conn = open_in_memory_for_test();
        let report = import_apkg_path(&mut conn, "4000 Words", apkg_tmp.to_str().unwrap(), None)
            .expect("import");
        let _ = fs::remove_file(&apkg_tmp);

        assert_eq!(report.imported, 1);
        let notes = note_repo::list_notes_by_deck(&conn, &report.deck_id).expect("list");
        assert_eq!(notes[0].word, "aroma");
        assert_eq!(notes[0].meaning, "mùi thơm");
        assert_eq!(notes[0].ipa.as_deref(), Some("[ə'rəumə]"));
        assert_eq!(
            notes[0].example_sentence.as_deref(),
            Some("An aroma is a scent.")
        );
    }

    #[test]
    fn import_apkg_path_extracts_referenced_media_files() {
        let anki_tmp = std::env::temp_dir().join(format!("test_anki_media_{}.db", Uuid::new_v4()));
        let apkg_tmp =
            std::env::temp_dir().join(format!("test_anki_media_{}.apkg", Uuid::new_v4()));
        let media_dir =
            std::env::temp_dir().join(format!("test_vlearning_media_{}", Uuid::new_v4()));
        {
            let anki = Connection::open(&anki_tmp).expect("create anki db");
            anki.execute_batch(
                "CREATE TABLE col (models TEXT NOT NULL);
                 CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER NOT NULL, flds TEXT NOT NULL);",
            )
            .expect("create tables");
            let models = r#"{"123":{"name":"4000Book4","flds":[{"name":"Keyword"},{"name":"IMG"},{"name":"Sound"},{"name":"Short Vietnamese"},{"name":"Example"}]}}"#;
            anki.execute("INSERT INTO col (models) VALUES (?1)", [models])
                .expect("insert col");
            anki.execute(
                "INSERT INTO notes (id, mid, flds) VALUES (1, 123, ?1)",
                ["aroma\x1f<img src='4000B4_1801.jpg'>\x1f[sound:4000B4_aroma.mp3]\x1fmùi thơm\x1f[sound:4000B4_aroma_example.mp3]"],
            )
            .expect("insert note");
        }
        let anki_bytes = fs::read(&anki_tmp).expect("read anki db");
        let _ = fs::remove_file(&anki_tmp);

        let fake_mp3 = b"ID3-fake-mp3-data";
        let fake_jpg = b"\xFF\xD8\xFF\xE0fake-jpg-data";
        {
            let file = File::create(&apkg_tmp).expect("create apkg");
            let mut zip = zip::ZipWriter::new(file);
            zip.start_file("collection.anki2", SimpleFileOptions::default())
                .expect("start db");
            zip.write_all(&anki_bytes).expect("write db");
            zip.start_file("media", SimpleFileOptions::default())
                .expect("start media");
            zip.write_all(br#"{"0":"4000B4_aroma.mp3","1":"4000B4_1801.jpg"}"#)
                .expect("write media json");
            zip.start_file("0", SimpleFileOptions::default())
                .expect("start mp3");
            zip.write_all(fake_mp3).expect("write mp3");
            zip.start_file("1", SimpleFileOptions::default())
                .expect("start jpg");
            zip.write_all(fake_jpg).expect("write jpg");
            zip.finish().expect("finish zip");
        }

        let mut conn = open_in_memory_for_test();
        let report = import_apkg_path(
            &mut conn,
            "4000 Media",
            apkg_tmp.to_str().unwrap(),
            Some(&media_dir),
        )
        .expect("import with media");
        let _ = fs::remove_file(&apkg_tmp);

        assert_eq!(report.imported, 1);
        let notes = note_repo::list_notes_by_deck(&conn, &report.deck_id).expect("list");
        let audio_file = notes[0].audio_path.as_deref().expect("audio_path");
        let image_file = notes[0].image_path.as_deref().expect("image_path");
        assert!(audio_file.ends_with(".mp3"));
        assert!(image_file.ends_with(".jpg"));
        assert_eq!(
            fs::read(media_dir.join(audio_file)).expect("read extracted mp3"),
            fake_mp3
        );
        assert_eq!(
            fs::read(media_dir.join(image_file)).expect("read extracted jpg"),
            fake_jpg
        );

        let _ = fs::remove_dir_all(&media_dir);
    }

    #[test]
    fn strip_html_and_sound_preserves_brackets_other_than_sound() {
        assert_eq!(
            strip_html_and_sound("<b>ubiquitous</b> [adj.] [sound:ubi.mp3]"),
            "ubiquitous [adj.]"
        );
        let mut conn = open_in_memory_for_test();
        assert!(import_apkg_bytes(&mut conn, "Bad", b"not-a-zip", None).is_err());
    }

    #[test]
    fn media_extractors_and_sanitizer_handle_edge_cases() {
        assert_eq!(
            extract_first_img_src("<img src='pic_1.jpg'>").as_deref(),
            Some("pic_1.jpg")
        );
        assert_eq!(
            extract_first_img_src(r#"<IMG class="x" SRC="pic_2.png?v=1">"#).as_deref(),
            Some("pic_2.png")
        );
        assert_eq!(
            extract_first_img_src("<img src='https://example.com/a.jpg'>"),
            None
        );
        assert_eq!(
            extract_first_img_src("<img src='http://example.com/a.jpg'>"),
            None
        );
        assert_eq!(
            extract_first_img_src("<img src='data:image/png;base64,AAA'>"),
            None
        );

        let sanitized = sanitize_media_filename("abcd1234", "../../evil path/img (1).jpg");
        assert!(sanitized.starts_with("abcd1234_"));
        assert!(sanitized.ends_with(".jpg"));
        assert!(!sanitized.contains('/'));
        assert!(!sanitized.contains('\\'));
        assert!(!sanitized.contains(".."));
    }

    fn wrap_zstd_raw_frame(payload: &[u8]) -> Vec<u8> {
        // Zstd magic (4) + FHD 0x20 (1 byte, single segment, 1-byte FCS? no, 0x00 = no dict, no FCS, 1-byte window desc 0x00)
        // Frame_Header: FHD=0x00, Window_Descriptor=0x00
        let mut out = Vec::with_capacity(payload.len() + 16);
        out.extend_from_slice(&ZSTD_MAGIC);
        out.push(0x00); // Frame_Header_Descriptor
        out.push(0x00); // Window_Descriptor
        let len = payload.len() as u32;
        // 3-byte little-endian block header: Last_Block=1 (bit 0), Block_Type=0 (Raw, bits 1-2), Block_Size = len << 3
        let hdr = (len << 3) | 1;
        out.push((hdr & 0xFF) as u8);
        out.push(((hdr >> 8) & 0xFF) as u8);
        out.push(((hdr >> 16) & 0xFF) as u8);
        out.extend_from_slice(payload);
        out
    }

    #[test]
    fn parse_protobuf_media_entries_decodes_anki21b_manifest() {
        // MediaEntry 0: name = "cat.mp3" (field 1 = 0x0a, len 7)
        // MediaEntry 1: name = "dog.jpg" (field 1 = 0x0a, len 7) + field 2 (size varint)
        let mut pb = Vec::new();
        pb.extend_from_slice(&[0x0a, 9, 0x0a, 7]);
        pb.extend_from_slice(b"cat.mp3");
        pb.extend_from_slice(&[0x0a, 11, 0x0a, 7]);
        pb.extend_from_slice(b"dog.jpg");
        pb.extend_from_slice(&[0x10, 42]);

        let map = parse_protobuf_media_entries(&pb);
        assert_eq!(map.get("cat.mp3").map(String::as_str), Some("0"));
        assert_eq!(map.get("dog.jpg").map(String::as_str), Some("1"));
    }

    #[test]
    fn import_apkg_supports_anki21b_zstd_fields_table_protobuf_media_and_tags() {
        let anki_tmp = std::env::temp_dir().join(format!("test_anki21b_{}.db", Uuid::new_v4()));
        let media_dir = std::env::temp_dir().join(format!("test_media_21b_{}", Uuid::new_v4()));
        {
            let anki = Connection::open(&anki_tmp).expect("create anki21b db");
            anki.execute_batch(
                "CREATE TABLE fields (ntid INTEGER NOT NULL, ord INTEGER NOT NULL, name TEXT NOT NULL);
                 CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER NOT NULL, tags TEXT NOT NULL, flds TEXT NOT NULL);",
            )
            .expect("schema");
            anki.execute("INSERT INTO fields VALUES (99, 0, 'Word'), (99, 1, 'IPA'), (99, 2, 'Vietnamese'), (99, 3, 'Sound')", [])
                .expect("insert fields");
            anki.execute(
                "INSERT INTO notes (id, mid, tags, flds) VALUES (1, 99, ' ielts  c1 ', ?1)",
                ["ephemeral\x1f/ɪˈfem.ər.əl/\x1fngắn ngủi\x1f[sound:eph.mp3]"],
            )
            .expect("insert note");
        }
        let db_bytes = fs::read(&anki_tmp).expect("read db");
        let _ = fs::remove_file(&anki_tmp);

        let zstd_db = wrap_zstd_raw_frame(&db_bytes);
        let mut pb_media = Vec::new();
        pb_media.extend_from_slice(&[0x0a, 9, 0x0a, 7]);
        pb_media.extend_from_slice(b"eph.mp3");
        let zstd_media_manifest = wrap_zstd_raw_frame(&pb_media);
        let fake_mp3 = b"ID3-anki21b-mp3";
        let zstd_mp3 = wrap_zstd_raw_frame(fake_mp3);

        let mut zip_buf = Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut zip_buf);
            let opts = zip::write::SimpleFileOptions::default();
            zip.start_file("collection.anki21b", opts)
                .expect("start db");
            zip.write_all(&zstd_db).expect("write zstd db");
            zip.start_file("media", opts).expect("start media");
            zip.write_all(&zstd_media_manifest)
                .expect("write zstd media");
            zip.start_file("0", opts).expect("start 0");
            zip.write_all(&zstd_mp3).expect("write zstd mp3");
            zip.finish().expect("finish zip");
        }

        let mut conn = open_in_memory_for_test();
        let report = import_apkg_bytes(&mut conn, "Anki 23+", zip_buf.get_ref(), Some(&media_dir))
            .expect("import anki21b");
        assert_eq!(report.imported, 1);
        assert_eq!(report.skipped, 0);

        let notes = note_repo::list_notes_by_deck(&conn, &report.deck_id).expect("list notes");
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].word, "ephemeral");
        assert_eq!(notes[0].ipa.as_deref(), Some("/ɪˈfem.ər.əl/"));
        assert_eq!(notes[0].meaning, "ngắn ngủi");
        assert_eq!(notes[0].tags, vec!["ielts", "c1"]);
        let audio_file = notes[0].audio_path.as_deref().expect("audio extracted");
        assert_eq!(
            fs::read(media_dir.join(audio_file)).expect("read mp3"),
            fake_mp3
        );

        let _ = fs::remove_dir_all(&media_dir);
    }
}
