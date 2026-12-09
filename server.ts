import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

const ALLOWED_ACTIONS = new Set([
  'verifyAndBootstrap',
  'getHistoryData',
  'addCategory',
  'deleteCategory',
  'addProject',
  'updateProject',
  'addVendor',
  'updateVendor',
  'deleteVendor',
  'addQuote',
  'updateQuote',
  'deleteQuote',
  'approveQuote',
  'cancelApproval',
  'archivePackage',
  'unarchivePackage',
  'archiveVendorQuote',
  'unarchiveVendorQuote',
  'archiveProject',
  'unarchiveProject',
]);

function getFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (raw.projectId) return raw.projectId;
  }
  throw new Error('Firebase projectId is not configured.');
}

function validateAppsScriptUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:') {
    throw new Error('Apps Script URL must use HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
    throw new Error('Apps Script URL host is not permitted.');
  }
  return parsed;
}

async function verifyFirebaseToken(authHeader: string | undefined) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const projectId = getFirebaseProjectId();
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  if (!email || !emailVerified) {
    return null;
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : email.split('@')[0];
  return { email, name };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '4.5mb' }));

  app.post('/api/gas', async (req, res) => {
    try {
      const actor = await verifyFirebaseToken(req.headers.authorization);
      if (!actor) {
        res.status(401).json({
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Sesi login Google Anda tidak valid atau telah kedaluwarsa. Silakan masuk kembali.',
        });
        return;
      }

      const rawAppsScriptUrl = process.env.APPS_SCRIPT_URL?.trim();
      if (!rawAppsScriptUrl) {
        res.status(503).json({
          ok: false,
          code: 'APPS_SCRIPT_NOT_CONFIGURED',
          message: 'Sistem belum terhubung ke database ekspansi. Silakan hubungi koordinator tim.',
        });
        return;
      }

      let targetUrl: URL;
      try {
        targetUrl = validateAppsScriptUrl(rawAppsScriptUrl);
      } catch {
        res.status(500).json({
          ok: false,
          code: 'INVALID_BACKEND_CONFIG',
          message: 'Konfigurasi layanan data tidak valid. Silakan hubungi administrator.',
        });
        return;
      }

      const body = req.body as { action?: unknown; payload?: unknown } | undefined;
      const action = typeof body?.action === 'string' ? body.action.trim() : '';
      if (!ALLOWED_ACTIONS.has(action)) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ACTION',
          message: 'Permintaan operasi tidak dikenali.',
        });
        return;
      }

      const upstreamRes = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          action,
          payload: body?.payload ?? {},
          actorEmail: actor.email,
          actorName: actor.name,
        }),
      });

      const responseText = await upstreamRes.text();
      let parsedData: unknown;
      try {
        parsedData = JSON.parse(responseText);
      } catch {
        res.status(502).json({
          ok: false,
          code: 'UPSTREAM_INVALID_RESPONSE',
          message: 'Layanan Google Spreadsheet memberikan respons yang tidak sesuai.',
        });
        return;
      }

      res.status(upstreamRes.ok ? 200 : upstreamRes.status).json(parsedData);
    } catch (error) {
      console.error('Error in /api/gas:', error);
      res.status(500).json({
        ok: false,
        code: 'PROXY_ERROR',
        message: 'Terjadi kendala saat menghubungi layanan data. Silakan coba beberapa saat lagi.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
