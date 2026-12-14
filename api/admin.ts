import { ApiAuthError, isSuperGmEmail, requireFirebaseAuth } from './_lib/auth.js';
import { ApiRequest, ApiResponse, parseJsonBody, sendError } from './_lib/http.js';
import {
  clampInt,
  ensureSchema,
  sanitizeUsername,
  TursoConfigError,
} from './_lib/turso.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  try {
    const client = await ensureSchema();

    if (method === 'GET') {
      await requireFirebaseAuth(req);

      const [adminsRes, bankRes] = await Promise.all([
        client.execute({
          sql: `SELECT uid, username, granted_by_uid, granted_at_ms FROM admins ORDER BY granted_at_ms ASC LIMIT 50`,
          args: [],
        }),
        client.execute({
          sql: `SELECT bank_id, entries_json, entry_count, source_name, updated_by_name, updated_at_ms
                FROM question_bank
                WHERE bank_id = 'active'
                LIMIT 1`,
          args: [],
        }),
      ]);

      const admins = adminsRes.rows.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          uid: String(r.uid || ''),
          username: sanitizeUsername(r.username, 'GameMaster'),
          grantedByUid: String(r.granted_by_uid || ''),
          grantedAtMs: clampInt(r.granted_at_ms, 0, 9_999_999_999_999, Date.now()),
        };
      });

      let questionBank: {
        entries: unknown[];
        meta: {
          isCustom: boolean;
          entryCount: number;
          sourceName: string;
          updatedByName: string;
          updatedAtMs: number;
        };
      } | null = null;

      if (bankRes.rows.length > 0) {
        const b = bankRes.rows[0] as Record<string, unknown>;
        try {
          const parsedEntries = JSON.parse(String(b.entries_json || '[]'));
          if (Array.isArray(parsedEntries) && parsedEntries.length >= 4) {
            questionBank = {
              entries: parsedEntries,
              meta: {
                isCustom: true,
                entryCount: parsedEntries.length,
                sourceName: String(b.source_name || 'Bank Soal Kustom'),
                updatedByName: String(b.updated_by_name || 'Game Master'),
                updatedAtMs: clampInt(b.updated_at_ms, 0, 9_999_999_999_999, Date.now()),
              },
            };
          }
        } catch {
          questionBank = null;
        }
      }

      res.status(200).json({ ok: true, admins, questionBank });
      return;
    }

    if (method === 'POST') {
      const body = parseJsonBody<{
        uid?: string;
        action?: string;
        username?: string;
        targetUid?: string;
        targetUsername?: string;
        entries?: unknown[];
        sourceName?: string;
      }>(req);

      const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
      if (!uid) {
        sendError(res, 400, 'Field uid wajib disertakan.');
        return;
      }

      const authUser = await requireFirebaseAuth(req, uid);
      const isSuperGm = isSuperGmEmail(authUser.email);
      const adminCheck = await client.execute({
        sql: `SELECT uid, granted_by_uid FROM admins WHERE uid = ? LIMIT 1`,
        args: [uid],
      });
      const isExistingAdmin = adminCheck.rows.length > 0;
      const isAdmin = isSuperGm || isExistingAdmin;

      const action = String(body.action || '').trim();
      const now = Date.now();

      if (action === 'ensureSuperGm') {
        if (!isSuperGm) {
          sendError(res, 403, 'Hanya Super GM yang dapat menyinkronkan peran utama.');
          return;
        }
        await client.execute({
          sql: `INSERT OR IGNORE INTO admins (uid, username, granted_by_uid, granted_at_ms)
                VALUES (?, ?, ?, ?)`,
          args: [uid, sanitizeUsername(body.username, 'SuperGM'), uid, now],
        });
        res.status(200).json({ ok: true });
        return;
      }

      if (!isAdmin) {
        sendError(res, 403, 'Hanya Game Master yang memiliki akses ke konsol ini.');
        return;
      }

      if (action === 'grantGm') {
        const targetUid = String(body.targetUid || '').trim();
        if (!targetUid) {
          sendError(res, 400, 'Target UID wajib diisi.');
          return;
        }
        await client.execute({
          sql: `INSERT INTO admins (uid, username, granted_by_uid, granted_at_ms)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(uid) DO UPDATE SET
                  username = excluded.username,
                  granted_by_uid = excluded.granted_by_uid`,
          args: [targetUid, sanitizeUsername(body.targetUsername, 'GameMaster'), uid, now],
        });
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'revokeGm') {
        const targetUid = String(body.targetUid || '').trim();
        if (!targetUid || targetUid === uid) {
          sendError(res, 400, 'Tidak dapat mencabut peran Anda sendiri.');
          return;
        }
        const targetRow = await client.execute({
          sql: `SELECT uid, granted_by_uid FROM admins WHERE uid = ? LIMIT 1`,
          args: [targetUid],
        });
        if (targetRow.rows.length > 0) {
          const t = targetRow.rows[0] as Record<string, unknown>;
          const isRoot = String(t.granted_by_uid || '') === String(t.uid || '');
          if (isRoot && !isSuperGm) {
            sendError(res, 403, 'Super GM utama tidak dapat dicabut oleh GM lain.');
            return;
          }
          await client.execute({ sql: `DELETE FROM admins WHERE uid = ?`, args: [targetUid] });
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'publishBank') {
        const rawEntries = Array.isArray(body.entries) ? body.entries : [];
        const cleanEntries = rawEntries
          .slice(0, 1500)
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((rec, idx) => {
            const word = String(rec.word || '').trim().slice(0, 32);
            const wordReading = String(rec.wordReading || '').trim().slice(0, 40);
            if (!word || !wordReading) return null;
            return {
              id: Math.max(1, Math.round(Number(rec.id) || idx + 1)),
              kanji: String(rec.kanji || word.charAt(0)).trim().slice(0, 12),
              kanjiReading: String(rec.kanjiReading || '-').trim().slice(0, 40),
              word,
              wordReading,
              status: rec.status === '再出' ? '再出' : '初出',
              step: clampInt(rec.step, 2, 15, 2),
              lesson: clampInt(rec.lesson, 1, 999, 1),
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (cleanEntries.length < 4) {
          sendError(res, 400, 'Minimal 4 kosakata valid diperlukan untuk bank soal global.');
          return;
        }

        const sourceName = (String(body.sourceName || 'Import Spreadsheet').trim() || 'Import Spreadsheet').slice(
          0,
          80
        );
        const actorName = sanitizeUsername(body.username, 'GameMaster');

        await client.execute({
          sql: `INSERT INTO question_bank (
                  bank_id, entries_json, entry_count, source_name,
                  updated_by_uid, updated_by_name, updated_at_ms
                ) VALUES ('active', ?, ?, ?, ?, ?, ?)
                ON CONFLICT(bank_id) DO UPDATE SET
                  entries_json = excluded.entries_json,
                  entry_count = excluded.entry_count,
                  source_name = excluded.source_name,
                  updated_by_uid = excluded.updated_by_uid,
                  updated_by_name = excluded.updated_by_name,
                  updated_at_ms = excluded.updated_at_ms`,
          args: [
            JSON.stringify(cleanEntries),
            cleanEntries.length,
            sourceName,
            uid,
            actorName,
            now,
          ],
        });

        res.status(200).json({ ok: true, entryCount: cleanEntries.length });
        return;
      }

      if (action === 'resetBank') {
        await client.execute({
          sql: `DELETE FROM question_bank WHERE bank_id = 'active'`,
          args: [],
        });
        res.status(200).json({ ok: true });
        return;
      }

      sendError(res, 400, 'Aksi Game Master tidak dikenali.');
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
      err instanceof Error ? err.message : 'Gagal memproses data Konsol Game Master.'
    );
  }
}
