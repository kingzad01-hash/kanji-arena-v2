import { ApiRequest, ApiResponse, sendError } from './_lib/http.js';
import { ensureSchema, getTursoConnectionMode, TursoConfigError } from './_lib/turso.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    sendError(res, 405, 'Metode tidak diizinkan. Gunakan GET atau POST.');
    return;
  }

  try {
    await ensureSchema(true);
    res.status(200).json({
      ok: true,
      mode: getTursoConnectionMode(),
      tables: [
        'users',
        'leaderboard',
        'user_progress',
        'match_history',
        'season_winners',
        'admins',
        'question_bank',
        'rooms',
        'room_participants',
      ],
      initializedAtMs: Date.now(),
    });
  } catch (err) {
    if (err instanceof TursoConfigError) {
      sendError(res, err.statusCode, err.message, 'TURSO_CONFIG_MISSING');
      return;
    }
    sendError(
      res,
      500,
      err instanceof Error ? err.message : 'Gagal menginisialisasi tabel database Turso.'
    );
  }
}
