import { Client, createClient } from '@libsql/client';

export class TursoConfigError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'TursoConfigError';
    this.statusCode = statusCode;
  }
}

let cachedClient: Client | null = null;
let cachedMode: 'turso' | 'local-sqlite' = 'turso';
let schemaInitPromise: Promise<void> | null = null;

export function getTursoConnectionMode(): 'turso' | 'local-sqlite' {
  return cachedMode;
}

export function getTursoClient(): Client {
  if (cachedClient) return cachedClient;

  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (url) {
    cachedMode = 'turso';
    cachedClient = createClient({
      url,
      authToken: authToken || undefined,
    });
    return cachedClient;
  }

  // On Vercel / production deployments, fail loudly so misconfiguration is immediately surfaced.
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    throw new TursoConfigError(
      'TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN belum dikonfigurasi pada environment server.',
      503
    );
  }

  // Local AI Studio / dev preview fallback before Turso secrets are configured
  cachedMode = 'local-sqlite';
  cachedClient = createClient({
    url: 'file:/tmp/kanji-arena-dev.db',
  });
  return cachedClient;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL,
    avatar_id TEXT NOT NULL DEFAULT 'kendo-student',
    photo_url TEXT NOT NULL DEFAULT '',
    is_online INTEGER NOT NULL DEFAULT 1,
    last_active_at_ms INTEGER NOT NULL DEFAULT 0,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS leaderboard (
    uid TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    avatar_id TEXT NOT NULL DEFAULT 'kendo-student',
    photo_url TEXT NOT NULL DEFAULT '',
    rp INTEGER NOT NULL DEFAULT 0,
    tier TEXT NOT NULL DEFAULT 'Bronze',
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    lifetime_wins INTEGER NOT NULL DEFAULT 0,
    best_reflex_ms INTEGER NOT NULL DEFAULT 0,
    accuracy INTEGER NOT NULL DEFAULT 0,
    max_step INTEGER NOT NULL DEFAULT 6,
    season_id TEXT NOT NULL DEFAULT 'S1',
    last_season_id TEXT NOT NULL DEFAULT '',
    last_season_tier TEXT NOT NULL DEFAULT '',
    last_season_rp INTEGER NOT NULL DEFAULT 0,
    is_online INTEGER NOT NULL DEFAULT 1,
    last_active_at_ms INTEGER NOT NULL DEFAULT 0,
    equipped_title_label TEXT NOT NULL DEFAULT '',
    equipped_title_rarity TEXT NOT NULL DEFAULT '',
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_progress (
    uid TEXT PRIMARY KEY,
    rp INTEGER NOT NULL DEFAULT 0,
    tier TEXT NOT NULL DEFAULT 'Bronze',
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    lifetime_wins INTEGER NOT NULL DEFAULT 0,
    total_answers INTEGER NOT NULL DEFAULT 0,
    correct_answers INTEGER NOT NULL DEFAULT 0,
    total_reaction_ms INTEGER NOT NULL DEFAULT 0,
    best_reflex_ms INTEGER NOT NULL DEFAULT 0,
    best_combo INTEGER NOT NULL DEFAULT 0,
    max_step_reached INTEGER NOT NULL DEFAULT 6,
    pending_promotion_to TEXT NOT NULL DEFAULT '',
    season_id TEXT NOT NULL DEFAULT 'S1',
    last_season_id TEXT NOT NULL DEFAULT '',
    last_season_tier TEXT NOT NULL DEFAULT '',
    last_season_rp INTEGER NOT NULL DEFAULT 0,
    equipped_title_id TEXT NOT NULL DEFAULT '',
    equipped_title_label TEXT NOT NULL DEFAULT '',
    equipped_title_rarity TEXT NOT NULL DEFAULT '',
    unlocked_achievements TEXT NOT NULL DEFAULT '[]',
    unlocked_titles TEXT NOT NULL DEFAULT '[]',
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS match_history (
    match_id TEXT PRIMARY KEY,
    player_uid TEXT NOT NULL,
    opponent_name TEXT NOT NULL,
    opponent_avatar_id TEXT NOT NULL,
    opponent_tier TEXT NOT NULL,
    mode TEXT NOT NULL,
    party_format TEXT NOT NULL,
    stakes TEXT NOT NULL,
    result TEXT NOT NULL,
    player_percent INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    wrong_count INTEGER NOT NULL,
    avg_reaction_ms INTEGER NOT NULL,
    fastest_ms INTEGER NOT NULL,
    max_combo INTEGER NOT NULL,
    rp_delta INTEGER NOT NULL,
    min_step INTEGER NOT NULL,
    max_step INTEGER NOT NULL,
    created_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS season_winners (
    season_id TEXT PRIMARY KEY,
    winners_json TEXT NOT NULL,
    finalized_by_uid TEXT NOT NULL,
    finalized_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    uid TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    granted_by_uid TEXT NOT NULL,
    granted_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS question_bank (
    bank_id TEXT PRIMARY KEY,
    entries_json TEXT NOT NULL,
    entry_count INTEGER NOT NULL,
    source_name TEXT NOT NULL,
    updated_by_uid TEXT NOT NULL,
    updated_by_name TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rooms (
    room_code TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    team_size INTEGER NOT NULL,
    max_players INTEGER NOT NULL,
    player_count INTEGER NOT NULL,
    visibility TEXT NOT NULL,
    host_uid TEXT NOT NULL,
    host_name TEXT NOT NULL,
    host_avatar_id TEXT NOT NULL,
    host_photo_url TEXT NOT NULL,
    host_tier TEXT NOT NULL,
    host_rp INTEGER NOT NULL,
    host_title_label TEXT NOT NULL DEFAULT '',
    host_title_rarity TEXT NOT NULL DEFAULT '',
    min_step INTEGER NOT NULL,
    max_step INTEGER NOT NULL,
    stakes TEXT NOT NULL,
    status TEXT NOT NULL,
    question_seed INTEGER NOT NULL,
    winner_team TEXT NOT NULL DEFAULT '',
    created_at_ms INTEGER NOT NULL,
    started_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS room_participants (
    room_code TEXT NOT NULL,
    uid TEXT NOT NULL,
    username TEXT NOT NULL,
    avatar_id TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    tier TEXT NOT NULL,
    rp INTEGER NOT NULL,
    title_label TEXT NOT NULL DEFAULT '',
    title_rarity TEXT NOT NULL DEFAULT '',
    team TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    combo INTEGER NOT NULL DEFAULT 0,
    last_event TEXT NOT NULL DEFAULT '',
    online INTEGER NOT NULL DEFAULT 1,
    last_seen_at_ms INTEGER NOT NULL,
    joined_at_ms INTEGER NOT NULL,
    PRIMARY KEY (room_code, uid)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_leaderboard_rp ON leaderboard (rp DESC, accuracy DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_match_history_uid ON match_history (player_uid, created_at_ms DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_rooms_visibility ON rooms (visibility, status, updated_at_ms DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_rooms_host ON rooms (host_uid)`,
];

export async function ensureSchema(force = false): Promise<Client> {
  const client = getTursoClient();
  if (!schemaInitPromise || force) {
    schemaInitPromise = client
      .batch(
        SCHEMA_STATEMENTS.map((sql) => ({ sql, args: [] })),
        'write'
      )
      .then(() => undefined)
      .catch((err) => {
        schemaInitPromise = null;
        throw err;
      });
  }
  await schemaInitPromise;
  return client;
}

export const VALID_TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Grandmaster'] as const;
export type SafeTier = (typeof VALID_TIERS)[number];

export const VALID_RARITIES = [
  'COMMON',
  'RARE',
  'EPIC',
  'LEGENDARY',
  'SEASON_1',
  'SEASON_2',
  'SEASON_3',
] as const;

export function sanitizeTier(val: unknown): SafeTier {
  return typeof val === 'string' && (VALID_TIERS as readonly string[]).includes(val)
    ? (val as SafeTier)
    : 'Bronze';
}

export function sanitizeTitleRarity(val: unknown): string {
  return typeof val === 'string' && (VALID_RARITIES as readonly string[]).includes(val) ? val : '';
}

export function sanitizeHttpsUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (trimmed.startsWith('https://') && trimmed.length <= 300) {
    return trimmed;
  }
  return '';
}

export function sanitizeIdList(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 48);
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
      if (out.length >= 64) break;
    }
  }
  return out;
}

export function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeSeasonId(val: unknown): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^S[0-9]{1,8}$/.test(trimmed)) return trimmed;
  }
  return 'S1';
}

export function sanitizeUsername(val: unknown, fallback = 'Kanji_Challenger'): string {
  if (typeof val !== 'string') return fallback;
  const clean = val.trim().slice(0, 16);
  return clean || fallback;
}
