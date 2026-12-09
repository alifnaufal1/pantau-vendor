import { createRemoteJWKSet, jwtVerify } from 'jose';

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

export async function POST(request: Request): Promise<Response> {
  try {
    const authHeader = request.headers.get('authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return Response.json(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Sesi login Google Anda tidak valid atau telah kedaluwarsa. Silakan masuk kembali.',
        },
        { status: 401 },
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    if (!projectId) {
      return Response.json(
        {
          ok: false,
          code: 'SERVER_CONFIG_ERROR',
          message: 'FIREBASE_PROJECT_ID belum diatur di Vercel.',
        },
        { status: 500 },
      );
    }

    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const emailVerified = payload.email_verified === true;
    if (!email || !emailVerified) {
      return Response.json(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Akun Google Anda belum terverifikasi.',
        },
        { status: 401 },
      );
    }

    const rawAppsScriptUrl = process.env.APPS_SCRIPT_URL?.trim();
    if (!rawAppsScriptUrl) {
      return Response.json(
        {
          ok: false,
          code: 'APPS_SCRIPT_NOT_CONFIGURED',
          message: 'Sistem belum terhubung ke database ekspansi. Silakan hubungi koordinator tim.',
        },
        { status: 503 },
      );
    }

    let targetUrl: URL;
    try {
      targetUrl = validateAppsScriptUrl(rawAppsScriptUrl);
    } catch {
      return Response.json(
        {
          ok: false,
          code: 'INVALID_BACKEND_CONFIG',
          message: 'Konfigurasi layanan data tidak valid. Silakan hubungi administrator.',
        },
        { status: 500 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as { action?: unknown; payload?: unknown };
    const action = typeof body?.action === 'string' ? body.action.trim() : '';
    if (!ALLOWED_ACTIONS.has(action)) {
      return Response.json(
        {
          ok: false,
          code: 'INVALID_ACTION',
          message: 'Permintaan operasi tidak dikenali.',
        },
        { status: 400 },
      );
    }

    const requestPayload =
      typeof body.payload === 'object' && body.payload !== null
        ? (body.payload as Record<string, unknown>)
        : {};
    const actorName =
      typeof requestPayload.name === 'string' ? requestPayload.name.trim() : email.split('@')[0];

    const upstreamRes = await fetch(targetUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        action,
        payload: requestPayload,
        actorEmail: email,
        actorName,
      }),
    });

    const text = await upstreamRes.text();
    try {
      const data = JSON.parse(text);
      return Response.json(data, { status: upstreamRes.ok ? 200 : upstreamRes.status });
    } catch {
      return Response.json(
        {
          ok: false,
          code: 'UPSTREAM_INVALID_RESPONSE',
          message: 'Layanan Google Spreadsheet memberikan respons yang tidak sesuai.',
        },
        { status: 502 },
      );
    }
  } catch (error) {
    console.error('Vercel /api/gas error:', error);
    return Response.json(
      {
        ok: false,
        code: 'PROXY_ERROR',
        message: 'Terjadi kendala saat menghubungi layanan data. Silakan coba beberapa saat lagi.',
      },
      { status: 500 },
    );
  }
}