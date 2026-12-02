import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
};

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.post('/api/upload', (req, res) => {
    try {
      const body = req.body as {
        mimeType?: string;
        dataBase64?: string;
        fileName?: string;
      };

      if (!body || typeof body.mimeType !== 'string' || typeof body.dataBase64 !== 'string') {
        res.status(400).json({ error: 'Invalid upload payload' });
        return;
      }

      const baseMime = body.mimeType.split(';')[0].trim().toLowerCase();
      const ext = ALLOWED_MIME_EXT[baseMime];
      if (!ext) {
        res.status(400).json({ error: 'Unsupported media type. Upload JPG, PNG, WebP, MP4, WebM, or audio.' });
        return;
      }

      const rawBase64 = body.dataBase64.includes(',')
        ? body.dataBase64.split(',')[1]
        : body.dataBase64;

      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
        res.status(400).json({ error: 'File must be between 1 byte and 20 MB.' });
        return;
      }

      const safeName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, safeName);
      fs.writeFileSync(targetPath, buffer);

      res.json({
        url: `/uploads/${safeName}`,
        mimeType: baseMime,
        size: buffer.length,
      });
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'Failed to store uploaded media' });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' || (process.env.SERVE_DIST === 'true' && fs.existsSync(distDir));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STRIKR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
