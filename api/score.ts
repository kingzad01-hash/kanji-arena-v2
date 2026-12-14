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

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  try {
    const client = await ensureSchema();

    if (method === 'GET') {
      const type = getQueryParam(req, 'type') || 'leaderboard';

      if (type === 'history') {
        const uid = getQueryParam(req, 'uid');
        if (!uid) {
          sendError(res, 400, 'Parameter uid wajib untuk riwayat pertandingan.');
          return;
        }
        await requireFirebaseAuth(req, uid);
        const maxRows = clampInt(getQueryParam(req, 'limit'), 1, 40, 5);

        const result = await client.execute({
          sql: `SELECT match_id, player_uid, opponent_name, opponent_avatar_id, opponent_tier,
                       mode, party_format, stakes, result, player_percent, correct_count,
                       wrong_count, avg_reaction_ms, fastest_ms, max_combo, rp_delta,
                       min_step, max_step, created_at_ms
                FROM match_history
                WHERE player_uid = ?
                ORDER BY created_at_ms DESC
                LIMIT ?`,
          args: [uid, maxRows],
        });

        const matches = result.rows.map((row) => {
          const r = row as Record<string, unknown>;
          return {
            matchId: String(r.match_id || ''),
            playerUid: String(r.player_uid || uid),
            opponentName: String(r.opponent_name || 'Penantang'),
            opponentAvatarId: String(r.opponent_avatar_id || 'kendo-student'),
            opponentTier: sanitizeTier(r.opponent_tier),
            mode:
              r.mode === 'AI_RANKED' || r.mode === 'PROMOTION' ? r.mode : 'PVP_ONLINE',
            partyFormat:
              r.party_format === '2V2' || r.party_format === '4V4' ? r.party_format : '1V1',
            stakes: r.stakes === 'RANKED' ? 'RANKED' : 'FRIENDLY',
            result: r.result === 'WIN' || r.result === 'LOSS' ? r.result : 'DRAW',
            playerPercent: clampInt(r.player_percent, 0, 100, 0),
            correctCount: clampInt(r.correct_count, 0, 10_000, 0),
            wrongCount: clampInt(r.wrong_count, 0, 10_000, 0),
            avgReactionMs: clampInt(r.avg_reaction_ms, 0, 600_000, 0),
            fastestMs: clampInt(r.fastest_ms, 0, 600_000, 0),
            maxCombo: clampInt(r.max_combo, 0, 10_000, 0),
            rpDelta: clampInt(r.rp_delta, -500, 500, 0),
            minStep: clampInt(r.min_step, 2, 15, 2),
            maxStep: clampInt(r.max_step, 2, 15, 6),
            createdAtMs: clampInt(r.created_at_ms, 0, 9_999_999_999_999, Date.now()),
          };
        });

        res.status(200).json({ ok: true, matches });
        return;
      }

      if (type === 'seasonWinners') {
        await requireFirebaseAuth(req);
        const seasonId = getQueryParam(req, 'seasonId');
        const maxRows = clampInt(getQueryParam(req, 'limit'), 1, 20, 12);

        const result = seasonId
          ? await client.execute({
              sql: `SELECT season_id, winners_json, finalized_by_uid, finalized_at_ms
                    FROM season_winners
                    WHERE season_id = ?
                    LIMIT 1`,
              args: [sanitizeSeasonId(seasonId)],
            })
          : await client.execute({
              sql: `SELECT season_id, winners_json, finalized_by_uid, finalized_at_ms
                    FROM season_winners
                    ORDER BY finalized_at_ms DESC
                    LIMIT ?`,
              args: [maxRows],
            });

        const records = result.rows.map((row) => {
          const r = row as Record<string, unknown>;
          let winners: unknown[] = [];
          try {
            winners = JSON.parse(String(r.winners_json || '[]'));
          } catch {
            winners = [];
          }
          return {
            seasonId: String(r.season_id || ''),
            winners: Array.isArray(winners) ? winners : [],
            finalizedByUid: String(r.finalized_by_uid || ''),
            finalizedAtMs: clampInt(r.finalized_at_ms, 0, 9_999_999_999_999, Date.now()),
          };
        });

        res.status(200).json({ ok: true, records });
        return;
      }

      // Default GET: public leaderboard rankings (zero PII)
      const maxRows = clampInt(getQueryParam(req, 'limit'), 1, 150, 100);
      const result = await client.execute({
        sql: `SELECT uid, username, avatar_id, photo_url, rp, tier, best_reflex_ms,
                     accuracy, max_step, season_id, is_online, last_active_at_ms,
                     equipped_title_label, equipped_title_rarity
              FROM leaderboard
              ORDER BY rp DESC, accuracy DESC
              LIMIT ?`,
        args: [maxRows],
      });

      const entries = result.rows.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          id: `online-${String(r.uid || '')}`,
          username: sanitizeUsername(r.username, 'Challenger'),
          avatarId: String(r.avatar_id || 'kendo-student').slice(0, 40),
          customAvatarBase64: sanitizeHttpsUrl(r.photo_url) || null,
          tier: sanitizeTier(r.tier),
          rp: clampInt(r.rp, 0, 1_000_000, 0),
          bestReflexMs: clampInt(r.best_reflex_ms, 0, 600_000, 0),
          accuracy: clampInt(r.accuracy, 0, 100, 0),
          maxStep: clampInt(r.max_step, 2, 15, 2),
          source: 'ONLINE',
          seasonId: typeof r.season_id === 'string' ? r.season_id : 'S1',
          isOnline: Number(r.is_online) === 1,
          lastActiveAtMs: clampInt(r.last_active_at_ms, 0, 9_999_999_999_999, 0),
          equippedTitleLabel:
            typeof r.equipped_title_label === 'string' ? r.equipped_title_label.slice(0, 36) : '',
          equippedTitleRarity: sanitizeTitleRarity(r.equipped_title_rarity),
        };
      });

      res.status(200).json({ ok: true, entries });
      return;
    }

    if (method === 'POST') {
      const body = parseJsonBody<{
        uid?: string;
        email?: string;
        displayName?: string;
        action?: string;
        prevSeasonId?: string;
        profile?: Record<string, unknown>;
        matchRecord?: Record<string, unknown>;
      }>(req);

      const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
      if (!uid) {
        sendError(res, 400, 'Field uid wajib disertakan.');
        return;
      }

      const authUser = await requireFirebaseAuth(req, uid);
      const now = Date.now();

      if (body.action === 'finalizeSeason') {
        const prevSeasonId = sanitizeSeasonId(body.prevSeasonId);
        const existingSnap = await client.execute({
          sql: `SELECT season_id, winners_json, finalized_by_uid, finalized_at_ms
                FROM season_winners
                WHERE season_id = ?
                LIMIT 1`,
          args: [prevSeasonId],
        });

        if (existingSnap.rows.length > 0) {
          const r = existingSnap.rows[0] as Record<string, unknown>;
          let winners = [];
          try {
            winners = JSON.parse(String(r.winners_json || '[]'));
          } catch {
            winners = [];
          }
          res.status(200).json({
            ok: true,
            record: {
              seasonId: prevSeasonId,
              winners,
              finalizedByUid: String(r.finalized_by_uid || ''),
              finalizedAtMs: clampInt(r.finalized_at_ms, 0, 9_999_999_999_999, now),
            },
          });
          return;
        }

        const candidatesSnap = await client.execute({
          sql: `SELECT uid, username, avatar_id, photo_url, tier, rp,
                       last_season_tier, last_season_rp, season_id, last_season_id,
                       best_reflex_ms, accuracy
                FROM leaderboard
                WHERE season_id = ? OR last_season_id = ?`,
          args: [prevSeasonId, prevSeasonId],
        });

        const rankedCandidates = candidatesSnap.rows
          .map((row) => {
            const r = row as Record<string, unknown>;
            const matchedCurrent = String(r.season_id || '') === prevSeasonId;
            const rpForPrev = matchedCurrent
              ? clampInt(r.rp, 0, 1_000_000, 0)
              : clampInt(r.last_season_rp, 0, 1_000_000, 0);
            const tierForPrev = matchedCurrent
              ? sanitizeTier(r.tier)
              : sanitizeTier(r.last_season_tier);
            const reflex = clampInt(r.best_reflex_ms, 0, 600_000, 0);
            return {
              uid: String(r.uid || ''),
              username: sanitizeUsername(r.username, 'Challenger'),
              avatarId: String(r.avatar_id || 'kendo-student').slice(0, 40),
              photoUrl: sanitizeHttpsUrl(r.photo_url),
              tier: tierForPrev,
              rp: rpForPrev,
              bestReflexMs: reflex > 0 ? reflex : 999999,
              accuracy: clampInt(r.accuracy, 0, 100, 0),
            };
          })
          .filter((c) => c.uid && c.rp > 0)
          .sort(
            (a, b) =>
              b.rp - a.rp || a.bestReflexMs - b.bestReflexMs || b.accuracy - a.accuracy
          )
          .slice(0, 3);

        const winners = rankedCandidates.map((item, idx) => ({
          rank: (idx + 1) as 1 | 2 | 3,
          uid: item.uid,
          username: item.username,
          avatarId: item.avatarId,
          photoUrl: item.photoUrl,
          tier: item.tier,
          rp: item.rp,
        }));

        await client.execute({
          sql: `INSERT OR IGNORE INTO season_winners (
                  season_id, winners_json, finalized_by_uid, finalized_at_ms
                ) VALUES (?, ?, ?, ?)`,
          args: [prevSeasonId, JSON.stringify(winners), uid, now],
        });

        const reread = await client.execute({
          sql: `SELECT season_id, winners_json, finalized_by_uid, finalized_at_ms
                FROM season_winners
                WHERE season_id = ?
                LIMIT 1`,
          args: [prevSeasonId],
        });

        const rowOut = reread.rows[0] as Record<string, unknown> | undefined;
        let finalWinners = winners;
        if (rowOut) {
          try {
            finalWinners = JSON.parse(String(rowOut.winners_json || '[]'));
          } catch {
            finalWinners = winners;
          }
        }

        res.status(200).json({
          ok: true,
          record: {
            seasonId: prevSeasonId,
            winners: finalWinners,
            finalizedByUid: String(rowOut?.finalized_by_uid || uid),
            finalizedAtMs: clampInt(rowOut?.finalized_at_ms, 0, 9_999_999_999_999, now),
          },
        });
        return;
      }

      // Update user progress + leaderboard (+ optional match_history row)
      const p = body.profile;
      const statements: Array<{ sql: string; args: Array<string | number> }> = [];
      let createdMatchId: string | null = null;

      if (p) {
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

        statements.push(
          {
            sql: `INSERT INTO users (
                    uid, email, display_name, username, avatar_id, photo_url,
                    is_online, last_active_at_ms, created_at_ms, updated_at_ms
                  ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                  ON CONFLICT(uid) DO UPDATE SET
                    email = excluded.email,
                    display_name = excluded.display_name,
                    username = excluded.username,
                    avatar_id = excluded.avatar_id,
                    photo_url = excluded.photo_url,
                    is_online = 1,
                    last_active_at_ms = excluded.last_active_at_ms,
                    updated_at_ms = excluded.updated_at_ms`,
            args: [uid, email, displayName, username, avatarId, photoUrl, now, now, now],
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
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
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
                    is_online = 1,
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
              now,
              equippedTitleLabel,
              equippedTitleRarity,
              now,
            ],
          }
        );
      }

      if (body.matchRecord) {
        const m = body.matchRecord;
        const safeUidPrefix = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18) || 'player';
        const randSuffix =
          Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6) || '001';
        createdMatchId = `${safeUidPrefix}_${now}_${randSuffix}`;

        const minStep = clampInt(m.minStep, 2, 15, 2);
        const maxStep = clampInt(m.maxStep, minStep, 15, 6);
        const opponentName = String(m.opponentName || 'Penantang').trim().slice(0, 24) || 'Penantang';
        const opponentAvatarId =
          String(m.opponentAvatarId || 'kendo-student').trim().slice(0, 40) || 'kendo-student';
        const opponentTier = sanitizeTier(m.opponentTier);
        const mode =
          m.mode === 'AI_RANKED' || m.mode === 'PROMOTION' ? m.mode : 'PVP_ONLINE';
        const partyFormat =
          m.partyFormat === '2V2' || m.partyFormat === '4V4' ? m.partyFormat : '1V1';
        const stakes = m.stakes === 'RANKED' ? 'RANKED' : 'FRIENDLY';
        const result = m.result === 'WIN' || m.result === 'LOSS' ? m.result : 'DRAW';

        statements.push({
          sql: `INSERT INTO match_history (
                  match_id, player_uid, opponent_name, opponent_avatar_id, opponent_tier,
                  mode, party_format, stakes, result, player_percent, correct_count,
                  wrong_count, avg_reaction_ms, fastest_ms, max_combo, rp_delta,
                  min_step, max_step, created_at_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            createdMatchId,
            uid,
            opponentName,
            opponentAvatarId,
            opponentTier,
            mode,
            partyFormat,
            stakes,
            result,
            clampInt(m.playerPercent, 0, 100, 50),
            clampInt(m.correctCount, 0, 10_000, 0),
            clampInt(m.wrongCount, 0, 10_000, 0),
            clampInt(m.avgReactionMs, 0, 600_000, 0),
            clampInt(m.fastestMs, 0, 600_000, 0),
            clampInt(m.maxCombo, 0, 10_000, 0),
            clampInt(m.rpDelta, -500, 500, 0),
            minStep,
            maxStep,
            now,
          ],
        });
      }

      if (statements.length === 0) {
        sendError(res, 400, 'Tidak ada data skor atau progres yang dikirim.');
        return;
      }

      await client.batch(statements, 'write');

      res.status(200).json({
        ok: true,
        matchId: createdMatchId,
        updatedAtMs: now,
      });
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
      err instanceof Error ? err.message : 'Gagal memproses skor dan peringkat.'
    );
  }
}
