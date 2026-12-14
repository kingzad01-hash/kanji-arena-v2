import { ApiAuthError, requireFirebaseAuth } from './_lib/auth.js';
import { ApiRequest, ApiResponse, getQueryParam, parseJsonBody, sendError } from './_lib/http.js';
import {
  clampInt,
  ensureSchema,
  sanitizeHttpsUrl,
  sanitizeIdList,
  sanitizeSeasonId,
  sanitizeTier,
  sanitizeTitleRarity,
  sanitizeUsername,
  TursoConfigError,
} from './_lib/turso.js';

function parseStringList(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    return sanitizeIdList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  try {
    const client = await ensureSchema();

    if (method === 'GET') {
      const uid = getQueryParam(req, 'uid');
      if (!uid) {
        sendError(res, 400, 'Parameter uid wajib disertakan.');
        return;
      }

      await requireFirebaseAuth(req, uid);

      const result = await client.execute({
        sql: `SELECT
                u.uid, u.email, u.display_name, u.username, u.avatar_id, u.photo_url,
                u.is_online, u.last_active_at_ms,
                p.rp, p.tier, p.wins, p.losses, p.lifetime_wins,
                p.total_answers, p.correct_answers, p.total_reaction_ms,
                p.best_reflex_ms, p.best_combo, p.max_step_reached,
                p.pending_promotion_to, p.season_id, p.last_season_id,
                p.last_season_tier, p.last_season_rp,
                p.equipped_title_id, p.equipped_title_label, p.equipped_title_rarity,
                p.unlocked_achievements, p.unlocked_titles
              FROM users u
              LEFT JOIN user_progress p ON p.uid = u.uid
              WHERE u.uid = ?
              LIMIT 1`,
        args: [uid],
      });

      if (result.rows.length === 0) {
        res.status(200).json({ ok: true, profile: null });
        return;
      }

      const r = result.rows[0] as Record<string, unknown>;
      const wins = clampInt(r.wins, 0, 1_000_000, 0);
      const bestReflexRaw = clampInt(r.best_reflex_ms, 0, 600_000, 0);
      const pendingPromo =
        typeof r.pending_promotion_to === 'string' && r.pending_promotion_to
          ? sanitizeTier(r.pending_promotion_to)
          : null;
      const lastSeasonTier =
        typeof r.last_season_tier === 'string' && r.last_season_tier
          ? sanitizeTier(r.last_season_tier)
          : null;

      res.status(200).json({
        ok: true,
        profile: {
          uid: String(r.uid || uid),
          username: sanitizeUsername(r.username),
          avatarId: String(r.avatar_id || 'kendo-student').slice(0, 40),
          customAvatarBase64: null,
          googlePhotoUrl: sanitizeHttpsUrl(r.photo_url) || null,
          rp: clampInt(r.rp, 0, 1_000_000, 0),
          tier: sanitizeTier(r.tier),
          wins,
          losses: clampInt(r.losses, 0, 1_000_000, 0),
          lifetimeWins: Math.max(wins, clampInt(r.lifetime_wins, 0, 1_000_000, wins)),
          totalAnswers: clampInt(r.total_answers, 0, 10_000_000, 0),
          correctAnswers: clampInt(r.correct_answers, 0, 10_000_000, 0),
          totalReactionMs: clampInt(r.total_reaction_ms, 0, 1_000_000_000, 0),
          bestReflexMs: bestReflexRaw > 0 ? bestReflexRaw : null,
          bestCombo: clampInt(r.best_combo, 0, 100_000, 0),
          maxStepReached: clampInt(r.max_step_reached, 2, 15, 6),
          pendingPromotionTo: pendingPromo,
          seasonId: typeof r.season_id === 'string' && r.season_id ? r.season_id : 'S1',
          lastSeasonId: typeof r.last_season_id === 'string' ? r.last_season_id : '',
          lastSeasonTier,
          lastSeasonRp: clampInt(r.last_season_rp, 0, 1_000_000, 0),
          isOnline: Number(r.is_online) === 1,
          lastActiveAtMs: clampInt(r.last_active_at_ms, 0, 9_999_999_999_999, 0),
          equippedTitleId: typeof r.equipped_title_id === 'string' ? r.equipped_title_id : '',
          equippedTitleLabel:
            typeof r.equipped_title_label === 'string' ? r.equipped_title_label : '',
          equippedTitleRarity: sanitizeTitleRarity(r.equipped_title_rarity),
          unlockedAchievements: parseStringList(r.unlocked_achievements),
          unlockedTitles: parseStringList(r.unlocked_titles),
        },
      });
      return;
    }

    if (method === 'POST') {
      const body = parseJsonBody<{
        uid?: string;
        email?: string;
        displayName?: string;
        action?: string;
        isOnline?: boolean;
        profile?: Record<string, unknown>;
      }>(req);

      const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
      if (!uid) {
        sendError(res, 400, 'Field uid wajib disertakan.');
        return;
      }

      const authUser = await requireFirebaseAuth(req, uid);
      const now = Date.now();

      if (body.action === 'presence') {
        const onlineFlag = body.isOnline !== false ? 1 : 0;
        await client.batch(
          [
            {
              sql: `UPDATE users SET is_online = ?, last_active_at_ms = ?, updated_at_ms = ? WHERE uid = ?`,
              args: [onlineFlag, now, now, uid],
            },
            {
              sql: `UPDATE leaderboard SET is_online = ?, last_active_at_ms = ?, updated_at_ms = ? WHERE uid = ?`,
              args: [onlineFlag, now, now, uid],
            },
          ],
          'write'
        );
        res.status(200).json({ ok: true, isOnline: onlineFlag === 1, lastActiveAtMs: now });
        return;
      }

      const p = body.profile ?? {};
      const email = (authUser.email || (typeof body.email === 'string' ? body.email : '')).slice(
        0,
        160
      );
      const displayName = (
        authUser.displayName || (typeof body.displayName === 'string' ? body.displayName : '')
      ).slice(0, 80);

      const username = sanitizeUsername(p.username ?? displayName);
      const avatarId = String(p.avatarId || 'kendo-student').trim().slice(0, 40) || 'kendo-student';
      const photoUrl = avatarId === 'google' ? sanitizeHttpsUrl(p.googlePhotoUrl) : '';
      const rp = clampInt(p.rp, 0, 1_000_000, 0);
      const tier = sanitizeTier(p.tier);
      const wins = clampInt(p.wins, 0, 1_000_000, 0);
      const losses = clampInt(p.losses, 0, 1_000_000, 0);
      const lifetimeWins = Math.max(wins, clampInt(p.lifetimeWins, 0, 1_000_000, wins));
      const totalAnswers = clampInt(p.totalAnswers, 0, 10_000_000, 0);
      const correctAnswers = Math.min(
        totalAnswers,
        clampInt(p.correctAnswers, 0, totalAnswers, 0)
      );
      const totalReactionMs = clampInt(p.totalReactionMs, 0, 1_000_000_000, 0);
      const bestReflexMs = clampInt(p.bestReflexMs, 0, 600_000, 0);
      const bestCombo = clampInt(p.bestCombo, 0, 100_000, 0);
      const maxStepReached = clampInt(p.maxStepReached, 2, 15, 6);
      const pendingPromotionTo =
        typeof p.pendingPromotionTo === 'string' && p.pendingPromotionTo
          ? sanitizeTier(p.pendingPromotionTo)
          : '';
      const seasonId = sanitizeSeasonId(p.seasonId);
      const lastSeasonId =
        typeof p.lastSeasonId === 'string' ? p.lastSeasonId.trim().slice(0, 16) : '';
      const lastSeasonTier =
        typeof p.lastSeasonTier === 'string' && p.lastSeasonTier
          ? sanitizeTier(p.lastSeasonTier)
          : '';
      const lastSeasonRp = clampInt(p.lastSeasonRp, 0, 1_000_000, 0);
      const isOnline = p.isOnline !== false ? 1 : 0;

      const equippedTitleId =
        typeof p.equippedTitleId === 'string' ? p.equippedTitleId.trim().slice(0, 48) : '';
      const equippedTitleLabel = equippedTitleId
        ? String(p.equippedTitleLabel || '').trim().slice(0, 36)
        : '';
      const equippedTitleRarity = equippedTitleId
        ? sanitizeTitleRarity(p.equippedTitleRarity)
        : '';

      const unlockedAchievements = JSON.stringify(sanitizeIdList(p.unlockedAchievements));
      const unlockedTitles = JSON.stringify(sanitizeIdList(p.unlockedTitles));

      const accuracy = totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;
      const avgReflex =
        correctAnswers > 0 ? Math.round(totalReactionMs / correctAnswers) : 0;
      const boardReflex = bestReflexMs > 0 ? bestReflexMs : avgReflex;

      await client.batch(
        [
          {
            sql: `INSERT INTO users (
                    uid, email, display_name, username, avatar_id, photo_url,
                    is_online, last_active_at_ms, created_at_ms, updated_at_ms
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(uid) DO UPDATE SET
                    email = excluded.email,
                    display_name = excluded.display_name,
                    username = excluded.username,
                    avatar_id = excluded.avatar_id,
                    photo_url = excluded.photo_url,
                    is_online = excluded.is_online,
                    last_active_at_ms = excluded.last_active_at_ms,
                    updated_at_ms = excluded.updated_at_ms`,
            args: [uid, email, displayName, username, avatarId, photoUrl, isOnline, now, now, now],
          },
          {
            sql: `INSERT INTO user_progress (
                    uid, rp, tier, wins, losses, lifetime_wins,
                    total_answers, correct_answers, total_reaction_ms,
                    best_reflex_ms, best_combo, max_step_reached,
                    pending_promotion_to, season_id, last_season_id,
                    last_season_tier, last_season_rp,
                    equipped_title_id, equipped_title_label, equipped_title_rarity,
                    unlocked_achievements, unlocked_titles, updated_at_ms
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(uid) DO UPDATE SET
                    rp = excluded.rp,
                    tier = excluded.tier,
                    wins = excluded.wins,
                    losses = excluded.losses,
                    lifetime_wins = excluded.lifetime_wins,
                    total_answers = excluded.total_answers,
                    correct_answers = excluded.correct_answers,
                    total_reaction_ms = excluded.total_reaction_ms,
                    best_reflex_ms = excluded.best_reflex_ms,
                    best_combo = excluded.best_combo,
                    max_step_reached = excluded.max_step_reached,
                    pending_promotion_to = excluded.pending_promotion_to,
                    season_id = excluded.season_id,
                    last_season_id = excluded.last_season_id,
                    last_season_tier = excluded.last_season_tier,
                    last_season_rp = excluded.last_season_rp,
                    equipped_title_id = excluded.equipped_title_id,
                    equipped_title_label = excluded.equipped_title_label,
                    equipped_title_rarity = excluded.equipped_title_rarity,
                    unlocked_achievements = excluded.unlocked_achievements,
                    unlocked_titles = excluded.unlocked_titles,
                    updated_at_ms = excluded.updated_at_ms`,
            args: [
              uid,
              rp,
              tier,
              wins,
              losses,
              lifetimeWins,
              totalAnswers,
              correctAnswers,
              totalReactionMs,
              bestReflexMs,
              bestCombo,
              maxStepReached,
              pendingPromotionTo,
              seasonId,
              lastSeasonId,
              lastSeasonTier,
              lastSeasonRp,
              equippedTitleId,
              equippedTitleLabel,
              equippedTitleRarity,
              unlockedAchievements,
              unlockedTitles,
              now,
            ],
          },
          {
            sql: `INSERT INTO leaderboard (
                    uid, username, avatar_id, photo_url, rp, tier, wins, losses, lifetime_wins,
                    best_reflex_ms, accuracy, max_step, season_id, last_season_id,
                    last_season_tier, last_season_rp, is_online, last_active_at_ms,
                    equipped_title_label, equipped_title_rarity, updated_at_ms
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(uid) DO UPDATE SET
                    username = excluded.username,
                    avatar_id = excluded.avatar_id,
                    photo_url = excluded.photo_url,
                    rp = excluded.rp,
                    tier = excluded.tier,
                    wins = excluded.wins,
                    losses = excluded.losses,
                    lifetime_wins = excluded.lifetime_wins,
                    best_reflex_ms = excluded.best_reflex_ms,
                    accuracy = excluded.accuracy,
                    max_step = excluded.max_step,
                    season_id = excluded.season_id,
                    last_season_id = excluded.last_season_id,
                    last_season_tier = excluded.last_season_tier,
                    last_season_rp = excluded.last_season_rp,
                    is_online = excluded.is_online,
                    last_active_at_ms = excluded.last_active_at_ms,
                    equipped_title_label = excluded.equipped_title_label,
                    equipped_title_rarity = excluded.equipped_title_rarity,
                    updated_at_ms = excluded.updated_at_ms`,
            args: [
              uid,
              username,
              avatarId,
              photoUrl,
              rp,
              tier,
              wins,
              losses,
              lifetimeWins,
              boardReflex,
              accuracy,
              maxStepReached,
              seasonId,
              lastSeasonId,
              lastSeasonTier,
              lastSeasonRp,
              isOnline,
              now,
              equippedTitleLabel,
              equippedTitleRarity,
              now,
            ],
          },
        ],
        'write'
      );

      res.status(200).json({ ok: true, uid, updatedAtMs: now });
      return;
    }

    sendError(res, 405, 'Metode tidak diizinkan. Gunakan GET atau POST.');
  } catch (err) {
    if (err instanceof ApiAuthError) {
      sendError(res, err.statusCode, err.message, 'UNAUTHORIZED');
      return;
    }
    if (err instanceof TursoConfigError) {
      sendError(res, err.statusCode, err.message, 'TURSO_CONFIG_MISSING');
      return;
    }
    sendError(
      res,
      500,
      err instanceof Error ? err.message : 'Gagal memproses data profil pengguna.'
    );
  }
}
