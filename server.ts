import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

dotenv.config({ path: '.env.local' });
dotenv.config();
import initDbHandler from './api/init-db.js';
import userHandler from './api/user.js';
import scoreHandler from './api/score.js';
import roomsHandler from './api/rooms.js';
import adminHandler from './api/admin.js';
import { ApiRequest, ApiResponse } from './api/_lib/http.js';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function createAppServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  const wrapHandler =
    (handler: (req: ApiRequest, res: ApiResponse) => Promise<void>) =>
    async (req: express.Request, res: express.Response) => {
      try {
        await handler(req as unknown as ApiRequest, res as unknown as ApiResponse);
      } catch (err) {
        if (!res.headersSent) {
          res.status(500).json({
            ok: false,
            error: err instanceof Error ? err.message : 'Kesalahan server internal.',
          });
        }
      }
    };

  app.all('/api/init-db', wrapHandler(initDbHandler));
  app.all('/api/user', wrapHandler(userHandler));
  app.all('/api/score', wrapHandler(scoreHandler));
  app.all('/api/rooms', wrapHandler(roomsHandler));
  app.all('/api/admin', wrapHandler(adminHandler));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kanji Arena server listening on http://0.0.0.0:${PORT}`);
  });
}

void createAppServer();
