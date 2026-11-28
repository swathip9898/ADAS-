import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
const BUNDLED_DB_PATH = path.join(DATA_DIR, 'adas_awards.db');
const isVercel = Boolean(process.env.VERCEL);
export const DB_PATH = isVercel ? '/tmp/adas_awards.db' : BUNDLED_DB_PATH;

if (!isVercel && !fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (isVercel && !fs.existsSync(DB_PATH) && fs.existsSync(BUNDLED_DB_PATH)) {
  fs.copyFileSync(BUNDLED_DB_PATH, DB_PATH);
}

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'jury')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jury_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      organization TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      expertise TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS award_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS award_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id INTEGER NOT NULL REFERENCES award_tracks(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      block_key TEXT NOT NULL,
      question_prefix TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (track_id, name)
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      imported_by_user_id INTEGER REFERENCES users(id),
      total_rows INTEGER NOT NULL DEFAULT 0,
      inserted_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      skipped_count INTEGER NOT NULL DEFAULT 0,
      warning_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      summary_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS nominees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id TEXT NOT NULL UNIQUE,
      nomination_reference_id TEXT NOT NULL,
      track_id INTEGER NOT NULL REFERENCES award_tracks(id),
      category_id INTEGER NOT NULL REFERENCES award_categories(id),
      company_name TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      contact_number TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT '',
      last_updated_at TEXT NOT NULL DEFAULT '',
      fillout_status TEXT NOT NULL DEFAULT '',
      fillout_url TEXT NOT NULL DEFAULT '',
      network_id TEXT NOT NULL DEFAULT '',
      raw_csv_json TEXT NOT NULL DEFAULT '{}',
      import_batch_id INTEGER REFERENCES import_batches(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS nomination_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES award_categories(id) ON DELETE CASCADE,
      question_code TEXT NOT NULL,
      question_title TEXT NOT NULL,
      question_prompt TEXT NOT NULL,
      evidence_guidance TEXT NOT NULL DEFAULT '',
      raw_header TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (category_id, question_code)
    );

    CREATE TABLE IF NOT EXISTS nomination_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES nomination_questions(id) ON DELETE CASCADE,
      answer_text TEXT NOT NULL DEFAULT '',
      UNIQUE (nominee_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS nomination_declarations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
      declaration_text TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS evidence_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      file_url TEXT NOT NULL,
      file_type TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS jury_category_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      jury_member_id INTEGER NOT NULL REFERENCES jury_members(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES award_categories(id) ON DELETE CASCADE,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (jury_member_id, category_id)
    );

    CREATE TABLE IF NOT EXISTS evaluation_criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES award_categories(id) ON DELETE CASCADE,
      criterion_number INTEGER NOT NULL CHECK (criterion_number BETWEEN 1 AND 6),
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      max_score INTEGER NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (category_id, criterion_number)
    );

    CREATE TABLE IF NOT EXISTS jury_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
      jury_member_id INTEGER NOT NULL REFERENCES jury_members(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
      total_score REAL,
      average_score REAL,
      overall_comment TEXT NOT NULL DEFAULT '',
      is_locked INTEGER NOT NULL DEFAULT 0,
      reopened_by_admin INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (nominee_id, jury_member_id)
    );

    CREATE TABLE IF NOT EXISTS jury_evaluation_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      evaluation_id INTEGER NOT NULL REFERENCES jury_evaluations(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES nomination_questions(id) ON DELETE CASCADE,
      score INTEGER CHECK (score BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      UNIQUE (evaluation_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS evaluation_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      evaluation_id INTEGER NOT NULL REFERENCES jury_evaluations(id) ON DELETE CASCADE,
      author_user_id INTEGER NOT NULL REFERENCES users(id),
      comment_text TEXT NOT NULL,
      comment_type TEXT NOT NULL DEFAULT 'overall',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS portal_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id),
      actor_email TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate legacy criterion-based jury_evaluation_scores table if present
  const scoreCols = db.prepare("PRAGMA table_info('jury_evaluation_scores')").all() as Array<{
    name: string;
  }>;
  if (scoreCols.length > 0 && !scoreCols.some((c) => c.name === 'question_id')) {
    db.exec(`
      DROP TABLE jury_evaluation_scores;
      CREATE TABLE jury_evaluation_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        evaluation_id INTEGER NOT NULL REFERENCES jury_evaluations(id) ON DELETE CASCADE,
        question_id INTEGER NOT NULL REFERENCES nomination_questions(id) ON DELETE CASCADE,
        score INTEGER CHECK (score BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        UNIQUE (evaluation_id, question_id)
      );
    `);
  }
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function logAudit(params: {
  actorUserId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
}) {
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.actorUserId ?? null,
    params.actorEmail ?? '',
    params.actorRole ?? '',
    params.action,
    params.entityType,
    String(params.entityId ?? ''),
    JSON.stringify(params.details ?? {})
  );
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM portal_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    `INSERT INTO portal_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
}

export function ensureDefaultCriteriaForCategory(categoryId: number) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO evaluation_criteria (category_id, criterion_number, name, description, max_score)
     VALUES (?, ?, ?, '', 5)`
  );
  for (let i = 1; i <= 6; i++) {
    insert.run(categoryId, i, `Criterion ${i}`);
  }
}
