import { Client } from '@libsql/client';
import { ApiAuthError, requireFirebaseAuth } from './_lib/auth.js';
import { ApiRequest, ApiResponse, getQueryParam, parseJsonBody, sendError } from './_lib/http.js';
import {
  clampInt,
  ensureSchema,
  sanitizeHttpsUrl,
  sanitizeTier,
  sanitizeTitleRarity,
  sanitizeUsername,
  TursoConfigError,
} from './_lib/turso.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ABANDONED_SOLO_ROOM_MS = 45_000;
const ABANDONED_GROUP_ROOM_MS = 95_000;
const FINISHED_ROOM_CLEANUP_MS = 22_000;
const ABANDONED_PLAYING_ROOM_MS = 185_000;
const STALE_PEER_MS = 15_000;

function generateSixCharCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return out;
}

function getPartyCfg(mode: string): { mode: '1V1' | '2V2' | '4V4'; teamSize: number; maxPlayers: number } {
  if (mode === '2V2') return { mode: '2V2', teamSize: 2, maxPlayers: 4 };
  if (mode === '4V4') return { mode: '4V4', teamSize: 4, maxPlayers: 8 };
  return { mode: '1V1', teamSize: 1, maxPlayers: 2 };
}

function mapRowToRoom(r: Record<string, unknown>) {
  const cfg = getPartyCfg(String(r.mode || '1V1'));
  return {
    roomCode: String(r.room_code || ''),
    mode: cfg.mode,
    teamSize: clampInt(r.team_size, 1, 4, cfg.teamSize),
    maxPlayers: clampInt(r.max_players, 2, 8, cfg.maxPlayers),
    playerCount: clampInt(r.player_count, 1, 8, 1),
    visibility: r.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
    hostUid: String(r.host_uid || ''),
    hostName: sanitizeUsername(r.host_name, 'Host'),
    hostAvatarId: String(r.host_avatar_id || 'kendo-student').slice(0, 40),
    hostPhotoUrl: sanitizeHttpsUrl(r.host_photo_url),
    hostTier: sanitizeTier(r.host_tier),
    hostRp: clampInt(r.host_rp, 0, 1_000_000, 0),
    hostTitleLabel: typeof r.host_title_label === 'string' ? r.host_title_label : '',
    hostTitleRarity: sanitizeTitleRarity(r.host_title_rarity),
    minStep: clampInt(r.min_step, 2, 15, 2),
    maxStep: clampInt(r.max_step, 2, 15, 6),
    stakes: r.stakes === 'RANKED' ? 'RANKED' : 'FRIENDLY',
    status:
      r.status === 'ready' || r.status === 'playing' || r.status === 'finished'
        ? r.status
        : 'waiting',
    questionSeed: clampInt(r.question_seed, 1, 99999999, 12345),
    winnerTeam:
      r.winner_team === 'TEAM_A' || r.winner_team === 'TEAM_B' || r.winner_team === 'DRAW'
        ? r.winner_team
        : '',
    startedAtMs: clampInt(r.started_at_ms, 0, 9_999_999_999_999, Date.now()),
    updatedAtMs: clampInt(r.updated_at_ms, 0, 9_999_999_999_999, Date.now()),
  };
}

function mapRowToParticipant(r: Record<string, unknown>) {
  return {
    uid: String(r.uid || ''),
    username: sanitizeUsername(r.username, 'Penantang'),
    avatarId: String(r.avatar_id || 'kendo-student').slice(0, 40),
    photoUrl: sanitizeHttpsUrl(r.photo_url),
    tier: sanitizeTier(r.tier),
    rp: clampInt(r.rp, 0, 1_000_000, 0),
    titleLabel: typeof r.title_label === 'string' ? r.title_label : '',
    titleRarity: sanitizeTitleRarity(r.title_rarity),
    team: r.team === 'B' ? 'B' : 'A',
    score: clampInt(r.score, 0, 5000, 0),
    combo: clampInt(r.combo, 0, 1000, 0),
    lastEvent: typeof r.last_event === 'string' ? r.last_event : '',
    online: Number(r.online) === 1,
    lastSeenAtMs: clampInt(r.last_seen_at_ms, 0, 9_999_999_999_999, Date.now()),
    joinedAtMs: clampInt(r.joined_at_ms, 0, 9_999_999_999_999, Date.now()),
  };
}

async function purgeGhostRooms(client: Client, now: number): Promise<void> {
  const cutoffFinished = now - FINISHED_ROOM_CLEANUP_MS;
  const cutoffPlaying = now - ABANDONED_PLAYING_ROOM_MS;
  const cutoffSolo = now - ABANDONED_SOLO_ROOM_MS;
  const cutoffGroup = now - ABANDONED_GROUP_ROOM_MS;

  const staleRes = await client.execute({
    sql: `SELECT room_code FROM rooms
          WHERE (status = 'finished' AND updated_at_ms < ?)
             OR (status = 'playing' AND updated_at_ms < ?)
             OR (status IN ('waiting', 'ready') AND player_count <= 1 AND updated_at_ms < ?)
             OR (status IN ('waiting', 'ready') AND updated_at_ms < ?)`,
    args: [cutoffFinished, cutoffPlaying, cutoffSolo, cutoffGroup],
  });

  if (staleRes.rows.length === 0) return;

  const stmts: Array<{ sql: string; args: Array<string | number> }> = [];
  for (const row of staleRes.rows) {
    const code = String((row as Record<string, unknown>).room_code || '');
    if (!code) continue;
    stmts.push(
      { sql: `DELETE FROM room_participants WHERE room_code = ?`, args: [code] },
      { sql: `DELETE FROM rooms WHERE room_code = ?`, args: [code] }
    );
  }
  if (stmts.length > 0) {
    await client.batch(stmts, 'write');
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  try {
    const client = await ensureSchema();

    if (method === 'GET') {
      await requireFirebaseAuth(req);
      const roomCode = getQueryParam(req, 'roomCode').toUpperCase();
      const now = Date.now();

      if (roomCode) {
        if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
          sendError(res, 400, 'Kode Room harus 6 huruf/angka.');
          return;
        }
        const [roomRes, partsRes] = await Promise.all([
          client.execute({
            sql: `SELECT * FROM rooms WHERE room_code = ? LIMIT 1`,
            args: [roomCode],
          }),
          client.execute({
            sql: `SELECT * FROM room_participants WHERE room_code = ? ORDER BY joined_at_ms ASC`,
            args: [roomCode],
          }),
        ]);

        const room =
          roomRes.rows.length > 0
            ? mapRowToRoom(roomRes.rows[0] as Record<string, unknown>)
            : null;
        const participants = partsRes.rows.map((r) =>
          mapRowToParticipant(r as Record<string, unknown>)
        );

        res.status(200).json({ ok: true, room, participants });
        return;
      }

      await purgeGhostRooms(client, now);
      const publicRes = await client.execute({
        sql: `SELECT * FROM rooms
              WHERE visibility = 'PUBLIC'
                AND status = 'waiting'
                AND player_count < max_players
              ORDER BY updated_at_ms DESC
              LIMIT 100`,
        args: [],
      });

      const rooms = publicRes.rows.map((r) => mapRowToRoom(r as Record<string, unknown>));
      res.status(200).json({ ok: true, rooms });
      return;
    }

    if (method === 'POST') {
      const body = parseJsonBody<{
        uid?: string;
        action?: string;
        roomCode?: string;
        targetUid?: string;
        targetTeam?: string;
        mode?: string;
        minStep?: number;
        maxStep?: number;
        stakes?: string;
        visibility?: string;
        isHost?: boolean;
        bumpRoomTimestamp?: boolean;
        score?: number;
        combo?: number;
        lastEvent?: string;
        winnerTeam?: string;
        profile?: Record<string, unknown>;
      }>(req);

      const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
      if (!uid) {
        sendError(res, 400, 'Field uid wajib disertakan.');
        return;
      }
      await requireFirebaseAuth(req, uid);

      const action = String(body.action || '').trim();
      const now = Date.now();

      if (action === 'create') {
        await purgeGhostRooms(client, now);

        // Clean any orphaned waiting rooms hosted by uid
        const oldHostRooms = await client.execute({
          sql: `SELECT room_code FROM rooms WHERE host_uid = ? AND status IN ('waiting', 'ready')`,
          args: [uid],
        });
        const cleanStmts: Array<{ sql: string; args: Array<string | number> }> = [];
        for (const r of oldHostRooms.rows) {
          const code = String((r as Record<string, unknown>).room_code || '');
          if (!code) continue;
          cleanStmts.push(
            { sql: `DELETE FROM room_participants WHERE room_code = ?`, args: [code] },
            { sql: `DELETE FROM rooms WHERE room_code = ?`, args: [code] }
          );
        }
        if (cleanStmts.length > 0) {
          await client.batch(cleanStmts, 'write');
        }

        let roomCode = generateSixCharCode();
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = await client.execute({
            sql: `SELECT room_code FROM rooms WHERE room_code = ? LIMIT 1`,
            args: [roomCode],
          });
          if (exists.rows.length === 0) break;
          roomCode = generateSixCharCode();
        }

        const cfg = getPartyCfg(String(body.mode || '1V1'));
        const p = body.profile ?? {};
        const username = sanitizeUsername(p.username, 'Challenger');
        const avatarId =
          p.avatarId === 'custom' || !p.avatarId
            ? 'kendo-student'
            : String(p.avatarId).slice(0, 40);
        const photoUrl = avatarId === 'google' ? sanitizeHttpsUrl(p.googlePhotoUrl) : '';
        const tier = sanitizeTier(p.tier);
        const rp = clampInt(p.rp, 0, 1_000_000, 0);
        const titleLabel =
          typeof p.equippedTitleLabel === 'string' ? p.equippedTitleLabel.trim().slice(0, 36) : '';
        const titleRarity = titleLabel ? sanitizeTitleRarity(p.equippedTitleRarity) : '';
        const minStep = clampInt(body.minStep, 2, 15, 2);
        const maxStep = clampInt(body.maxStep, minStep, 15, 6);
        const stakes = body.stakes === 'RANKED' ? 'RANKED' : 'FRIENDLY';
        const visibility = body.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
        const seed = Math.floor(100000 + Math.random() * 899999);

        await client.batch(
          [
            {
              sql: `INSERT INTO rooms (
                      room_code, mode, team_size, max_players, player_count,
                      visibility, host_uid, host_name, host_avatar_id, host_photo_url,
                      host_tier, host_rp, host_title_label, host_title_rarity,
                      min_step, max_step, stakes, status, question_seed, winner_team,
                      created_at_ms, started_at_ms, updated_at_ms
                    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?, '', ?, ?, ?)`,
              args: [
                roomCode,
                cfg.mode,
                cfg.teamSize,
                cfg.maxPlayers,
                visibility,
                uid,
                username,
                avatarId,
                photoUrl,
                tier,
                rp,
                titleLabel,
                titleRarity,
                minStep,
                maxStep,
                stakes,
                seed,
                now,
                now,
                now,
              ],
            },
            {
              sql: `INSERT INTO room_participants (
                      room_code, uid, username, avatar_id, photo_url, tier, rp,
                      title_label, title_rarity, team, score, combo, last_event,
                      online, last_seen_at_ms, joined_at_ms
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'A', 0, 0, '', 1, ?, ?)`,
              args: [
                roomCode,
                uid,
                username,
                avatarId,
                photoUrl,
                tier,
                rp,
                titleLabel,
                titleRarity,
                now,
                now,
              ],
            },
          ],
          'write'
        );

        res.status(200).json({ ok: true, roomCode });
        return;
      }

      if (action === 'cleanupOrphanedHost') {
        await purgeGhostRooms(client, now);
        const oldHostRooms = await client.execute({
          sql: `SELECT room_code FROM rooms WHERE host_uid = ? AND status IN ('waiting', 'ready')`,
          args: [uid],
        });
        const cleanStmts: Array<{ sql: string; args: Array<string | number> }> = [];
        for (const r of oldHostRooms.rows) {
          const code = String((r as Record<string, unknown>).room_code || '');
          if (!code) continue;
          cleanStmts.push(
            { sql: `DELETE FROM room_participants WHERE room_code = ?`, args: [code] },
            { sql: `DELETE FROM rooms WHERE room_code = ?`, args: [code] }
          );
        }
        if (cleanStmts.length > 0) {
          await client.batch(cleanStmts, 'write');
        }
        res.status(200).json({ ok: true });
        return;
      }

      const roomCode = String(body.roomCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
        sendError(res, 400, 'Kode Room harus 6 huruf/angka (contoh: K7M9P2).');
        return;
      }

      if (action === 'join') {
        await purgeGhostRooms(client, now);

        const [roomRes, partsRes] = await Promise.all([
          client.execute({ sql: `SELECT * FROM rooms WHERE room_code = ? LIMIT 1`, args: [roomCode] }),
          client.execute({
            sql: `SELECT * FROM room_participants WHERE room_code = ? ORDER BY joined_at_ms ASC`,
            args: [roomCode],
          }),
        ]);

        if (roomRes.rows.length === 0) {
          sendError(res, 404, `Room "${roomCode}" tidak ditemukan.`);
          return;
        }

        const room = mapRowToRoom(roomRes.rows[0] as Record<string, unknown>);
        const participants = partsRes.rows.map((r) =>
          mapRowToParticipant(r as Record<string, unknown>)
        );

        const existingMember = participants.find((part) => part.uid === uid);
        if (existingMember) {
          await client.execute({
            sql: `UPDATE room_participants SET online = 1, last_seen_at_ms = ? WHERE room_code = ? AND uid = ?`,
            args: [now, roomCode, uid],
          });
          res.status(200).json({ ok: true, room });
          return;
        }

        if (room.status !== 'waiting' || room.playerCount >= room.maxPlayers) {
          sendError(res, 409, 'Room sudah penuh atau pertandingan sedang berjalan.');
          return;
        }

        const teamACount = participants.filter((p) => p.team === 'A').length;
        const teamBCount = participants.filter((p) => p.team === 'B').length;
        let chosenTeam: 'A' | 'B' = 'B';
        if (teamACount < room.teamSize && teamACount <= teamBCount) chosenTeam = 'A';
        else if (teamBCount < room.teamSize) chosenTeam = 'B';
        else if (teamACount < room.teamSize) chosenTeam = 'A';

        const p = body.profile ?? {};
        const username = sanitizeUsername(p.username, 'Challenger');
        const avatarId =
          p.avatarId === 'custom' || !p.avatarId
            ? 'kendo-student'
            : String(p.avatarId).slice(0, 40);
        const photoUrl = avatarId === 'google' ? sanitizeHttpsUrl(p.googlePhotoUrl) : '';
        const tier = sanitizeTier(p.tier);
        const rp = clampInt(p.rp, 0, 1_000_000, 0);
        const titleLabel =
          typeof p.equippedTitleLabel === 'string' ? p.equippedTitleLabel.trim().slice(0, 36) : '';
        const titleRarity = titleLabel ? sanitizeTitleRarity(p.equippedTitleRarity) : '';

        const nextCount = room.playerCount + 1;
        const nextStatus = nextCount >= room.maxPlayers ? 'ready' : 'waiting';

        const updateRes = await client.execute({
          sql: `UPDATE rooms
                SET player_count = ?, status = ?, updated_at_ms = ?
                WHERE room_code = ? AND status = 'waiting' AND player_count = ?`,
          args: [nextCount, nextStatus, now, roomCode, room.playerCount],
        });

        if (updateRes.rowsAffected === 0) {
          sendError(res, 409, 'Room baru saja penuh. Coba room lain.');
          return;
        }

        await client.execute({
          sql: `INSERT OR REPLACE INTO room_participants (
                  room_code, uid, username, avatar_id, photo_url, tier, rp,
                  title_label, title_rarity, team, score, combo, last_event,
                  online, last_seen_at_ms, joined_at_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '', 1, ?, ?)`,
          args: [
            roomCode,
            uid,
            username,
            avatarId,
            photoUrl,
            tier,
            rp,
            titleLabel,
            titleRarity,
            chosenTeam,
            now,
            now,
          ],
        });

        res.status(200).json({
          ok: true,
          room: {
            ...room,
            playerCount: nextCount,
            status: nextStatus,
            updatedAtMs: now,
          },
        });
        return;
      }

      if (action === 'switchTeam') {
        const targetTeam = body.targetTeam === 'B' ? 'B' : 'A';
        await client.execute({
          sql: `UPDATE room_participants SET team = ?, online = 1, last_seen_at_ms = ? WHERE room_code = ? AND uid = ?`,
          args: [targetTeam, now, roomCode, uid],
        });
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'heartbeat') {
        const stmts: Array<{ sql: string; args: Array<string | number> }> = [
          {
            sql: `UPDATE room_participants SET online = 1, last_seen_at_ms = ? WHERE room_code = ? AND uid = ?`,
            args: [now, roomCode, uid],
          },
        ];
        if (body.isHost && body.bumpRoomTimestamp) {
          stmts.push({
            sql: `UPDATE rooms SET updated_at_ms = ? WHERE room_code = ? AND host_uid = ?`,
            args: [now, roomCode, uid],
          });
        }
        await client.batch(stmts, 'write');
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'start') {
        const seed = Math.floor(100000 + Math.random() * 899999);
        const startRes = await client.execute({
          sql: `UPDATE rooms
                SET status = 'playing', question_seed = ?, winner_team = '', started_at_ms = ?, updated_at_ms = ?
                WHERE room_code = ? AND host_uid = ? AND status IN ('waiting', 'ready')
                  AND (status = 'ready' OR (stakes = 'FRIENDLY' AND player_count >= 2))`,
          args: [seed, now, now, roomCode, uid],
        });
        if (startRes.rowsAffected === 0) {
          sendError(res, 400, 'Belum siap memulai duel atau hanya Host yang dapat memulai.');
          return;
        }
        res.status(200).json({ ok: true, questionSeed: seed });
        return;
      }

      if (action === 'answer') {
        const nextScore = clampInt(body.score, 0, 5000, 0);
        const nextCombo = clampInt(body.combo, 0, 1000, 0);
        const lastEvent = String(body.lastEvent || '').slice(0, 32);
        await client.execute({
          sql: `UPDATE room_participants
                SET score = MAX(score, ?), combo = ?, last_event = ?, online = 1, last_seen_at_ms = ?
                WHERE room_code = ? AND uid = ?`,
          args: [nextScore, nextCombo, lastEvent, now, roomCode, uid],
        });
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'finish') {
        const winnerTeam =
          body.winnerTeam === 'TEAM_A' || body.winnerTeam === 'TEAM_B' || body.winnerTeam === 'DRAW'
            ? body.winnerTeam
            : 'DRAW';
        await client.execute({
          sql: `UPDATE rooms
                SET status = 'finished', winner_team = ?, updated_at_ms = ?
                WHERE room_code = ? AND status = 'playing'`,
          args: [winnerTeam, now, roomCode],
        });
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'leave' || action === 'evict') {
        const targetUid =
          action === 'evict' && typeof body.targetUid === 'string' && body.targetUid.trim()
            ? body.targetUid.trim()
            : uid;

        const [roomRes, partsRes] = await Promise.all([
          client.execute({ sql: `SELECT * FROM rooms WHERE room_code = ? LIMIT 1`, args: [roomCode] }),
          client.execute({
            sql: `SELECT * FROM room_participants WHERE room_code = ? ORDER BY joined_at_ms ASC`,
            args: [roomCode],
          }),
        ]);

        if (roomRes.rows.length === 0) {
          res.status(200).json({ ok: true });
          return;
        }

        const room = mapRowToRoom(roomRes.rows[0] as Record<string, unknown>);
        const participants = partsRes.rows.map((r) =>
          mapRowToParticipant(r as Record<string, unknown>)
        );

        if (action === 'evict') {
          const target = participants.find((p) => p.uid === targetUid);
          if (!target || now - target.lastSeenAtMs <= STALE_PEER_MS) {
            res.status(200).json({ ok: true });
            return;
          }
        }

        const others = participants.filter((p) => p.uid !== targetUid);
        const stmts: Array<{ sql: string; args: Array<string | number> }> = [
          {
            sql: `DELETE FROM room_participants WHERE room_code = ? AND uid = ?`,
            args: [roomCode, targetUid],
          },
        ];

        if (others.length === 0 && (room.status === 'waiting' || room.status === 'ready')) {
          stmts.push({ sql: `DELETE FROM rooms WHERE room_code = ?`, args: [roomCode] });
        } else if (room.status === 'waiting' || room.status === 'ready') {
          if (room.hostUid === targetUid && others.length > 0) {
            const nextHost = others.find((p) => p.uid === uid) ?? others[0];
            stmts.push({
              sql: `UPDATE rooms
                    SET player_count = ?, status = 'waiting',
                        host_uid = ?, host_name = ?, host_avatar_id = ?, host_photo_url = ?,
                        host_tier = ?, host_rp = ?, host_title_label = ?, host_title_rarity = ?,
                        updated_at_ms = ?
                    WHERE room_code = ?`,
              args: [
                others.length,
                nextHost.uid,
                nextHost.username,
                nextHost.avatarId,
                nextHost.photoUrl,
                nextHost.tier,
                nextHost.rp,
                nextHost.titleLabel,
                nextHost.titleRarity,
                now,
                roomCode,
              ],
            });
          } else {
            stmts.push({
              sql: `UPDATE rooms SET player_count = ?, status = 'waiting', updated_at_ms = ? WHERE room_code = ?`,
              args: [Math.max(1, others.length), now, roomCode],
            });
          }
        }

        await client.batch(stmts, 'write');
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'dissolve') {
        const roomRes = await client.execute({
          sql: `SELECT host_uid FROM rooms WHERE room_code = ? LIMIT 1`,
          args: [roomCode],
        });
        if (roomRes.rows.length > 0 && String((roomRes.rows[0] as Record<string, unknown>).host_uid) === uid) {
          await client.batch(
            [
              { sql: `DELETE FROM room_participants WHERE room_code = ?`, args: [roomCode] },
              { sql: `DELETE FROM rooms WHERE room_code = ?`, args: [roomCode] },
            ],
            'write'
          );
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'markOffline') {
        const targetUid =
          typeof body.targetUid === 'string' && body.targetUid.trim()
            ? body.targetUid.trim()
            : uid;
        if (targetUid === uid) {
          await client.execute({
            sql: `UPDATE room_participants SET online = 0 WHERE room_code = ? AND uid = ?`,
            args: [roomCode, uid],
          });
        } else {
          await client.execute({
            sql: `UPDATE room_participants SET online = 0
                  WHERE room_code = ? AND uid = ? AND last_seen_at_ms < ?`,
            args: [roomCode, targetUid, now - STALE_PEER_MS],
          });
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'cleanup') {
        await purgeGhostRooms(client, now);
        res.status(200).json({ ok: true });
        return;
      }

      sendError(res, 400, 'Aksi room tidak dikenali.');
      return;
    }

    sendError(res, 405, 'Metode tidak diizinkan.');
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
      err instanceof Error ? err.message : 'Gagal memproses operasi room PvP.'
    );
  }
}
