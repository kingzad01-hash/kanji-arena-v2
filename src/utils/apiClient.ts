import { getFirebaseAuthPayload } from '../firebase';
import {
  AdminRole,
  GlobalQuestionBankMeta,
  KanjiEntry,
  LeaderboardEntry,
  MatchMode,
  MatchRecord,
  MatchResult,
  PartyFormat,
  PlayerProfile,
  RankTier,
  RoomStakes,
  SeasonWinnerRecord,
} from '../types/game';

export const PLAYER_OFFLINE_TIMEOUT_MS = 120_000;
export const PLAYER_HEARTBEAT_INTERVAL_MS = 45_000;

export interface RecordMatchInput {
  opponentName: string;
  opponentAvatarId: string;
  opponentTier: RankTier;
  mode: MatchMode;
  partyFormat?: PartyFormat;
  stakes: RoomStakes;
  result: MatchResult;
  playerPercent: number;
  correctCount: number;
  wrongCount: number;
  avgReactionMs: number;
  fastestMs: number;
  maxCombo: number;
  rpDelta: number;
  minStep: number;
  maxStep: number;
}

interface ApiErrorShape {
  ok?: boolean;
  error?: string;
  code?: string;
}

async function parseApiJson<T extends ApiErrorShape>(response: Response): Promise<T> {
  const rawText = await response.text();
  let parsed: T | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok || (parsed && parsed.ok === false)) {
    const message =
      parsed?.error ||
      `Permintaan server gagal (HTTP ${response.status}). Periksa koneksi atau konfigurasi API.`;
    throw new Error(message);
  }

  if (!parsed) {
    throw new Error('Respons API server tidak valid.');
  }
  return parsed;
}

export async function apiRequest<T extends ApiErrorShape>(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    requireAuth?: boolean;
    keepalive?: boolean;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  let finalUrl = url;
  let finalBody: string | undefined;

  if (options.requireAuth !== false) {
    const authPayload = await getFirebaseAuthPayload();
    headers.Authorization = `Bearer ${authPayload.idToken}`;

    if (method === 'GET') {
      const separator = url.includes('?') ? '&' : '?';
      const params = new URLSearchParams({
        email: authPayload.email,
        displayName: authPayload.displayName,
      });
      if (!url.includes('uid=')) {
        params.set('uid', authPayload.uid);
      }
      finalUrl = `${url}${separator}${params.toString()}`;
    } else {
      headers['Content-Type'] = 'application/json';
      finalBody = JSON.stringify({
        uid: authPayload.uid,
        email: authPayload.email,
        displayName: authPayload.displayName,
        ...(options.body ?? {}),
      });
    }
  } else if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(options.body ?? {});
  }

  const response = await fetch(finalUrl, {
    method,
    headers,
    body: finalBody,
    keepalive: options.keepalive,
  });

  return parseApiJson<T>(response);
}

let dbInitPromise: Promise<void> | null = null;

export async function initializeTursoDatabase(force = false): Promise<void> {
  if (!force && dbInitPromise) {
    return dbInitPromise;
  }

  const task = apiRequest<{ ok: boolean }>('/api/init-db', {
    method: 'POST',
    requireAuth: false,
    body: {},
  })
    .then(() => undefined)
    .catch((err) => {
      dbInitPromise = null;
      throw err;
    });

  dbInitPromise = task;
  return task;
}

export function isLeaderboardEntryOnline(
  entry: LeaderboardEntry,
  nowMs: number = Date.now()
): boolean {
  if (entry.source === 'PLAYER') return true;
  if (entry.source !== 'ONLINE') return false;
  if (!entry.isOnline || !entry.lastActiveAtMs) return false;
  return nowMs - entry.lastActiveAtMs <= PLAYER_OFFLINE_TIMEOUT_MS;
}

export async function fetchOnlineProfile(uid: string): Promise<PlayerProfile | null> {
  const data = await apiRequest<{ ok: boolean; profile: PlayerProfile | null }>(
    `/api/user?uid=${encodeURIComponent(uid)}`,
    { method: 'GET' }
  );
  return data.profile ?? null;
}

export async function upsertOnlineProfile(
  uid: string,
  profile: PlayerProfile
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/user', {
    method: 'POST',
    body: {
      uid,
      profile,
    },
  });
}

export async function sendPlayerPresenceHeartbeat(
  uid: string,
  isOnline: boolean,
  keepalive = false
): Promise<void> {
  if (!uid) return;
  try {
    await apiRequest<{ ok: boolean }>('/api/user', {
      method: 'POST',
      keepalive,
      body: {
        uid,
        action: 'presence',
        isOnline,
      },
    });
  } catch {
    // Best-effort heartbeat / offline sign-off
  }
}

export async function fetchOnlineLeaderboard(maxRows: number = 100): Promise<LeaderboardEntry[]> {
  const data = await apiRequest<{ ok: boolean; entries: LeaderboardEntry[] }>(
    `/api/score?type=leaderboard&limit=${Math.max(1, Math.min(150, Math.round(maxRows)))}`,
    { method: 'GET', requireAuth: false }
  );
  return Array.isArray(data.entries) ? data.entries : [];
}

export async function fetchPlayerMatchHistory(
  uid: string,
  maxRows: number = 5
): Promise<MatchRecord[]> {
  const data = await apiRequest<{ ok: boolean; matches: MatchRecord[] }>(
    `/api/score?type=history&uid=${encodeURIComponent(uid)}&limit=${Math.max(
      1,
      Math.min(40, Math.round(maxRows))
    )}`,
    { method: 'GET' }
  );
  return Array.isArray(data.matches) ? data.matches : [];
}

export async function saveProgressAndMatchScore(
  uid: string,
  opts: {
    profile?: PlayerProfile;
    matchRecord?: RecordMatchInput;
  }
): Promise<string | null> {
  const data = await apiRequest<{ ok: boolean; matchId: string | null }>('/api/score', {
    method: 'POST',
    body: {
      uid,
      profile: opts.profile,
      matchRecord: opts.matchRecord,
    },
  });
  return data.matchId ?? null;
}

export async function fetchAllSeasonWinners(maxRows: number = 12): Promise<SeasonWinnerRecord[]> {
  const data = await apiRequest<{ ok: boolean; records: SeasonWinnerRecord[] }>(
    `/api/score?type=seasonWinners&limit=${Math.max(1, Math.min(20, Math.round(maxRows)))}`,
    { method: 'GET' }
  );
  const records = Array.isArray(data.records) ? data.records : [];
  return records.sort((a, b) => {
    const na = Number(a.seasonId.slice(1)) || 0;
    const nb = Number(b.seasonId.slice(1)) || 0;
    return nb - na;
  });
}

export async function finalizeSeasonTopThreeIfNeeded(
  prevSeasonId: string,
  finalizingUid: string
): Promise<SeasonWinnerRecord | null> {
  if (!/^S[0-9]{1,8}$/.test(prevSeasonId) || !finalizingUid) return null;
  try {
    const data = await apiRequest<{ ok: boolean; record: SeasonWinnerRecord | null }>('/api/score', {
      method: 'POST',
      body: {
        uid: finalizingUid,
        action: 'finalizeSeason',
        prevSeasonId,
      },
    });
    return data.record ?? null;
  } catch {
    return null;
  }
}

export interface AdminAndBankState {
  admins: AdminRole[];
  questionBank: {
    entries: KanjiEntry[];
    meta: GlobalQuestionBankMeta;
  } | null;
}

export async function fetchAdminAndBankState(): Promise<AdminAndBankState> {
  const data = await apiRequest<{
    ok: boolean;
    admins: AdminRole[];
    questionBank: AdminAndBankState['questionBank'];
  }>('/api/admin', { method: 'GET' });
  return {
    admins: Array.isArray(data.admins) ? data.admins : [],
    questionBank: data.questionBank ?? null,
  };
}

export async function ensureSuperGmAdminDoc(uid: string, username: string): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/admin', {
      method: 'POST',
      body: {
        uid,
        action: 'ensureSuperGm',
        username,
      },
    });
  } catch {
    // Non-blocking if user isn't Super GM
  }
}

export async function grantGameMasterRole(
  targetUid: string,
  targetUsername: string,
  actorUid: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/admin', {
    method: 'POST',
    body: {
      uid: actorUid,
      action: 'grantGm',
      targetUid: targetUid.trim(),
      targetUsername: targetUsername.trim(),
    },
  });
}

export async function revokeGameMasterRole(
  targetUid: string,
  actorUid: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/admin', {
    method: 'POST',
    body: {
      uid: actorUid,
      action: 'revokeGm',
      targetUid: targetUid.trim(),
    },
  });
}

export async function publishGlobalQuestionBank(opts: {
  entries: KanjiEntry[];
  sourceName: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/admin', {
    method: 'POST',
    body: {
      uid: opts.actorUid,
      action: 'publishBank',
      entries: opts.entries.slice(0, 1500),
      sourceName: opts.sourceName,
      username: opts.actorName,
    },
  });
}

export async function resetGlobalQuestionBank(actorUid: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/admin', {
    method: 'POST',
    body: {
      uid: actorUid,
      action: 'resetBank',
    },
  });
}
