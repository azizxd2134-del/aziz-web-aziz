import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import {
  detectDeviceType,
  FailedAttemptTracker,
  formatCountdown,
  isIpBlocked,
  isValidIpRule,
  normalizeIp,
  sanitizePath,
  sanitizeReferrer,
  SlidingWindowRateLimiter,
} from './server/security';
import { contactFormSchema, getTodayDateKey, summarizeBrowserAndOs } from './src/utils/validation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir =
  path.basename(__dirname) === 'dist-server'
    ? path.resolve(__dirname, '..')
    : __dirname;

const PORT = Number(process.env.PORT || 3000);
const isBundledServer =
  path.basename(__filename).endsWith('.mjs') || path.basename(__filename).endsWith('.js');
const isProduction = process.env.NODE_ENV === 'production' || isBundledServer;

// Load Firebase projectId from firebase-applet-config.json (verifyIdToken requires NO IAM)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(rootDir, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (parsed.projectId) firebaseProjectId = parsed.projectId;
  }
} catch {
  // Handled cleanly below
}

const DEFAULT_ADMIN_EMAIL = 'azizxd2134@gmail.com';
const configuredAdminEmail = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();

const adminApp =
  firebaseProjectId && firebaseProjectId !== 'remixed-project-id'
    ? getApps().length > 0
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

// Authoritative server-side runtime state synced with Firestore by authenticated admin
interface BlockedRuleRecord {
  ip: string;
  reason: string;
  blockedBy: string;
  createdAt: string;
}

interface AccessLogRecord {
  ip: string;
  path: string;
  deviceType: 'desktop' | 'mobile';
  referrer: string;
  dateKey: string;
  browser: string;
  os: string;
  screenSize: string;
  language: string;
  timezone: string;
  timestamp: string;
}

const blockedIpRules = new Map<string, BlockedRuleRecord>();
const accessLogs: AccessLogRecord[] = [];
const uniqueIps = new Set<string>();
const pathCounts = new Map<string, number>();
let blockedAttempts = 0;

// Rate limiters & 3-strike 1-hour login lockout
const apiRateLimiter = new SlidingWindowRateLimiter(120, 60_000);
const contactRateLimiter = new SlidingWindowRateLimiter(5, 10 * 60_000);
const trackRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
const loginLockoutTracker = new FailedAttemptTracker(3, 60 * 60 * 1000);

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : xff || req.ip || req.socket.remoteAddress;
  return normalizeIp(raw);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBlockedPage(clientIp: string, remainingSeconds?: number): string {
  const safeIp = escapeHtml(clientIp);
  const lockNote =
    remainingSeconds && remainingSeconds > 0
      ? `<p>3 hatalı yönetici giriş denemesi nedeniyle erişiminiz <strong>${escapeHtml(formatCountdown(remainingSeconds))}</strong> boyunca otomatik olarak kilitlendi.</p>`
      : `<p>IP adresiniz DEL HAFRİYAT güvenlik politikası kapsamında sunucu tarafından geçici veya kalıcı olarak engellenmiştir. Hatalı olduğunu düşünüyorsanız proje yönetimiyle iletişime geçiniz.</p>`;
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Erişim Engellendi — DEL HAFRİYAT</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #1a2535; color: #eef2f7; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 480px; width: 100%; background: #1e2d42; border: 1px solid #243247; padding: 40px 32px; }
    .mark { display: inline-block; background: #f59e0b; color: #1a2535; font-weight: 800; font-size: 12px; letter-spacing: 0.08em; padding: 4px 10px; margin-bottom: 20px; }
    h1 { margin: 0 0 12px; font-size: 28px; letter-spacing: -0.02em; }
    p { margin: 0 0 16px; color: #cbd5e1; line-height: 1.6; font-size: 15px; }
    .ip { font-family: monospace; color: #f59e0b; background: #162030; border: 1px solid #243247; padding: 10px 14px; font-size: 13px; }
  </style>
</head>
<body>
  <main class="card">
    <div class="mark">HTTP 403 · GÜVENLİK</div>
    <h1>Erişiminiz Engellendi</h1>
    ${lockNote}
    <div class="ip">Tespit edilen IP: ${safeIp}</div>
  </main>
</body>
</html>`;
}

interface AuthenticatedRequest extends Request {
  adminEmail?: string;
  adminUid?: string;
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Yetkisiz erişim. Yönetici oturumu gerekli.' });
    return;
  }

  if (!adminApp) {
    res.status(503).json({ error: 'Kimlik doğrulama servisi yapılandırılmadı.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Geçersiz oturum anahtarı.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();

    if (!email || !decoded.email_verified || (email !== configuredAdminEmail && email !== DEFAULT_ADMIN_EMAIL)) {
      res.status(403).json({
        error: 'Bu panele yalnızca doğrulanmış yetkili e-posta adresi erişebilir.',
      });
      return;
    }

    req.adminEmail = email;
    req.adminUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Oturum doğrulaması başarısız veya süresi dolmuş.' });
  }
}

function recordVisit(
  ip: string,
  reqPath: string,
  deviceType: 'desktop' | 'mobile',
  referrer: string,
  meta?: { browser?: string; os?: string; screenSize?: string; language?: string; timezone?: string }
) {
  const dateKey = getTodayDateKey();
  const entry: AccessLogRecord = {
    ip,
    path: reqPath,
    deviceType,
    referrer,
    dateKey,
    browser: (meta?.browser || '').slice(0, 60),
    os: (meta?.os || '').slice(0, 60),
    screenSize: (meta?.screenSize || '').slice(0, 40),
    language: (meta?.language || '').slice(0, 32),
    timezone: (meta?.timezone || '').slice(0, 80),
    timestamp: new Date().toISOString(),
  };
  accessLogs.unshift(entry);
  if (accessLogs.length > 500) {
    accessLogs.pop();
  }
  uniqueIps.add(ip);
  pathCounts.set(reqPath, (pathCounts.get(reqPath) || 0) + 1);
  return entry;
}

function buildAnalyticsSnapshot() {
  let desktopVisits = 0;
  let mobileVisits = 0;
  const dailyMap = new Map<string, { date: string; total: number; desktop: number; mobile: number }>();

  // Prepare last 7 days skeleton
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = getTodayDateKey(d);
    dailyMap.set(key, { date: key, total: 0, desktop: 0, mobile: 0 });
  }

  for (const log of accessLogs) {
    if (log.deviceType === 'mobile') mobileVisits += 1;
    else desktopVisits += 1;

    const bucket = dailyMap.get(log.dateKey) || { date: log.dateKey, total: 0, desktop: 0, mobile: 0 };
    bucket.total += 1;
    if (log.deviceType === 'mobile') bucket.mobile += 1;
    else bucket.desktop += 1;
    dailyMap.set(log.dateKey, bucket);
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const topPaths = Array.from(pathCounts.entries())
    .map(([p, count]) => ({ path: p, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    totalVisits: accessLogs.length,
    desktopVisits,
    mobileVisits,
    uniqueIpCount: uniqueIps.size,
    blockedAttempts,
    dailySeries,
    recentLogs: accessLogs.slice(0, 50).map((l) => ({
      ip: l.ip,
      path: l.path,
      deviceType: l.deviceType,
      referrer: l.referrer,
      browser: l.browser,
      os: l.os,
      screenSize: l.screenSize,
      language: l.language,
      timezone: l.timezone,
      timestamp: l.timestamp,
    })),
    topPaths,
  };
}

const blockedIpSchema = z.object({
  ip: z
    .string()
    .trim()
    .refine(isValidIpRule, 'Geçerli bir IPv4, IPv6 veya CIDR adresi giriniz.'),
  reason: z.string().trim().max(240).optional().default('Yönetici tarafından engellendi'),
});

const syncBlockedSchema = z.object({
  rules: z
    .array(
      z.object({
        ip: z.string().trim().refine(isValidIpRule),
        reason: z.string().trim().max(240).optional().default(''),
        blockedBy: z.string().trim().max(120).optional().default(''),
        createdAt: z.string().optional(),
      })
    )
    .max(500),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Strict security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // Authoritative server-side IP blocking & 1-hour login lockout middleware
  app.use((req, res, next) => {
    if (req.path === '/api/health' || req.path === '/api/auth/lock-status') {
      next();
      return;
    }

    const clientIp = getClientIp(req);
    const hasBearer = req.headers.authorization?.startsWith('Bearer ');
    const lockStatus = loginLockoutTracker.getStatus(clientIp);
    const permanentlyBlocked = isIpBlocked(clientIp, blockedIpRules.keys());

    if (
      !hasBearer &&
      req.path !== '/api/auth/login-failure' &&
      !req.path.startsWith('/api/admin/') &&
      (lockStatus.locked || (req.path !== '/admin' && permanentlyBlocked))
    ) {
      blockedAttempts += 1;
      if (req.path.startsWith('/api/')) {
        res.status(403).json({
          error: lockStatus.locked
            ? `3 hatalı giriş denemesi nedeniyle erişiminiz ${formatCountdown(lockStatus.remainingSeconds)} boyunca engellendi.`
            : 'IP adresiniz güvenlik nedeniyle engellenmiştir.',
          ip: clientIp,
          locked: lockStatus.locked,
          lockedUntil: lockStatus.lockedUntil,
          remainingSeconds: lockStatus.remainingSeconds,
        });
        return;
      }
      res
        .status(403)
        .type('html')
        .send(renderBlockedPage(clientIp, lockStatus.locked ? lockStatus.remainingSeconds : undefined));
      return;
    }

    next();
  });

  // General API rate limit
  app.use('/api/', (req, res, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    const clientIp = getClientIp(req);
    if (!apiRateLimiter.allow(clientIp)) {
      res.status(429).json({ error: 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.' });
      return;
    }
    next();
  });

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'del-hafriyat-server',
      blockedCount: blockedIpRules.size,
      timestamp: new Date().toISOString(),
    });
  });

  // Login lockout endpoints (3 failed attempts -> 1-hour IP block)
  app.get('/api/auth/lock-status', (req, res) => {
    const clientIp = getClientIp(req);
    res.json(loginLockoutTracker.getStatus(clientIp));
  });

  app.post('/api/auth/login-failure', (req, res) => {
    const clientIp = getClientIp(req);
    const status = loginLockoutTracker.recordFailure(clientIp);
    if (status.locked) {
      blockedAttempts += 1;
    }
    res.status(status.locked ? 403 : 200).json(status);
  });

  app.post('/api/auth/login-success', requireAdmin, (req, res) => {
    const clientIp = getClientIp(req);
    loginLockoutTracker.clear(clientIp);
    res.json({ ok: true });
  });

  // Public visitor tracking endpoint (returns normalized metadata for Firestore audit log)
  app.post('/api/analytics/track', (req, res) => {
    const clientIp = getClientIp(req);
    if (!trackRateLimiter.allow(clientIp)) {
      res.status(429).json({ error: 'Hız sınırı aşıldı.' });
      return;
    }

    const rawPath = typeof req.body?.path === 'string' ? req.body.path : '/';
    const rawRef = typeof req.body?.referrer === 'string' ? req.body.referrer : '';
    const clientViewport = req.body?.deviceType === 'mobile' ? 'mobile' : null;
    const reqPath = sanitizePath(rawPath);
    const referrer = sanitizeReferrer(rawRef);
    const deviceType = clientViewport ?? detectDeviceType(req.headers['user-agent']);
    const parsedUa = summarizeBrowserAndOs(
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : ''
    );
    const browser =
      typeof req.body?.browser === 'string' && req.body.browser.trim()
        ? req.body.browser.trim().slice(0, 60)
        : parsedUa.browser;
    const os =
      typeof req.body?.os === 'string' && req.body.os.trim()
        ? req.body.os.trim().slice(0, 60)
        : parsedUa.os;
    const screenSize =
      typeof req.body?.screenSize === 'string' ? req.body.screenSize.trim().slice(0, 40) : '';
    const language =
      typeof req.body?.language === 'string' ? req.body.language.trim().slice(0, 32) : '';
    const timezone =
      typeof req.body?.timezone === 'string' ? req.body.timezone.trim().slice(0, 80) : '';

    const entry = recordVisit(clientIp, reqPath, deviceType, referrer, {
      browser,
      os,
      screenSize,
      language,
      timezone,
    });
    res.json({
      ok: true,
      ip: entry.ip,
      path: entry.path,
      deviceType: entry.deviceType,
      referrer: entry.referrer,
      dateKey: entry.dateKey,
      browser: entry.browser,
      os: entry.os,
      screenSize: entry.screenSize,
      language: entry.language,
      timezone: entry.timezone,
    });
  });

  // Public contact form server-side validation & rate limiting
  app.post('/api/contact/validate', (req, res) => {
    const clientIp = getClientIp(req);
    if (isIpBlocked(clientIp, blockedIpRules.keys())) {
      blockedAttempts += 1;
      res.status(403).json({ error: 'IP adresiniz engellendiği için mesaj gönderilemedi.' });
      return;
    }

    if (!contactRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Çok sık mesaj gönderildi. Lütfen 10 dakika sonra tekrar deneyiniz.',
      });
      return;
    }

    const parsed = contactFormSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message || 'Form bilgilerini kontrol ediniz.',
      });
      return;
    }

    // Honeypot triggered
    if (parsed.data.website && parsed.data.website.length > 0) {
      res.status(400).json({ error: 'Spam koruması tarafından reddedildi.' });
      return;
    }

    const deviceType =
      req.body?.deviceType === 'mobile' ? 'mobile' : detectDeviceType(req.headers['user-agent']);

    res.json({
      ok: true,
      ipAddress: clientIp,
      deviceType,
      sanitized: {
        senderName: parsed.data.senderName,
        phone: parsed.data.phone,
        email: parsed.data.email,
        serviceType: parsed.data.serviceType || 'Genel Teklif Talebi',
        message: parsed.data.message,
        kvkkAccepted: parsed.data.kvkkAccepted,
      },
    });
  });

  // Admin-only endpoints (verified Firebase ID token)
  app.get('/api/admin/status', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      email: req.adminEmail,
      clientIp: getClientIp(req),
      blockedCount: blockedIpRules.size,
      totalVisits: accessLogs.length,
    });
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    res.json(buildAnalyticsSnapshot());
  });

  app.get('/api/admin/blocked-ips', requireAdmin, (_req, res) => {
    res.json({
      rules: Array.from(blockedIpRules.values()),
    });
  });

  app.post('/api/admin/blocked-ips', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = blockedIpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz IP kuralı.' });
      return;
    }

    const ip = normalizeIp(parsed.data.ip);
    const clientIp = getClientIp(req);
    if (ip === clientIp) {
      res.status(400).json({ error: 'Kendi aktif IP adresinizi engelleyemezsiniz.' });
      return;
    }

    const record: BlockedRuleRecord = {
      ip,
      reason: parsed.data.reason || 'Yönetici tarafından engellendi',
      blockedBy: req.adminEmail || DEFAULT_ADMIN_EMAIL,
      createdAt: new Date().toISOString(),
    };
    blockedIpRules.set(ip, record);
    res.status(201).json({ ok: true, rule: record });
  });

  app.delete('/api/admin/blocked-ips', requireAdmin, (req, res) => {
    const rawIp =
      typeof req.query.ip === 'string'
        ? req.query.ip
        : typeof req.body?.ip === 'string'
          ? req.body.ip
          : '';
    if (!rawIp) {
      res.status(400).json({ error: 'Silinecek IP adresi belirtilmedi.' });
      return;
    }
    const targetIp = normalizeIp(rawIp);
    blockedIpRules.delete(targetIp);
    res.json({ ok: true, removed: targetIp });
  });

  app.delete('/api/admin/blocked-ips/:ip', requireAdmin, (req, res) => {
    const targetIp = normalizeIp(decodeURIComponent(req.params.ip || ''));
    blockedIpRules.delete(targetIp);
    res.json({ ok: true, removed: targetIp });
  });

  app.post('/api/admin/blocked-ips/sync', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = syncBlockedSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Geçersiz senkronizasyon verisi.' });
      return;
    }

    blockedIpRules.clear();
    for (const r of parsed.data.rules) {
      const normalized = normalizeIp(r.ip);
      blockedIpRules.set(normalized, {
        ip: normalized,
        reason: r.reason || 'Engelli IP',
        blockedBy: r.blockedBy || req.adminEmail || DEFAULT_ADMIN_EMAIL,
        createdAt: r.createdAt || new Date().toISOString(),
      });
    }

    res.json({ ok: true, activeRules: blockedIpRules.size });
  });

  // Return 404 for unknown API paths
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API uç noktası bulunamadı.' });
  });

  // Vite middleware in dev, static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DEL HAFRİYAT server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
