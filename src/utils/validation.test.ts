import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySeriesFromLogs,
  contactFormSchema,
  formatPhoneDisplay,
  isSafeMediaUrl,
  isValidIpRuleClient,
  normalizeTurkishPhone,
  sanitizePlainText,
  sanitizeReferrerClient,
  siteThemeSchema,
  summarizeBrowserAndOs,
  toIsoTimestamp,
  toPhoneHref,
  toSafeDocId,
} from './validation';
import {
  detectDeviceType,
  FailedAttemptTracker,
  formatCountdown,
  isIpBlocked,
  isValidIpRule,
  normalizeIp,
  sanitizePath,
  SlidingWindowRateLimiter,
} from '../../server/security';

test('normalizeIp strips IPv4-mapped prefix and extracts first proxy hop', () => {
  assert.equal(normalizeIp('::ffff:192.168.1.50'), '192.168.1.50');
  assert.equal(normalizeIp('203.0.113.10, 10.0.0.1'), '203.0.113.10');
  assert.equal(normalizeIp('::1'), '127.0.0.1');
});

test('isValidIpRule validates IPv4, CIDR, and rejects invalid addresses', () => {
  assert.equal(isValidIpRule('185.44.12.9'), true);
  assert.equal(isValidIpRule('10.20.30.0/24'), true);
  assert.equal(isValidIpRule('999.10.20.30'), false);
  assert.equal(isValidIpRule('10.0.0.1/99'), false);
  assert.equal(isValidIpRule('not-an-ip'), false);
});

test('isIpBlocked matches exact IPs and CIDR subnets', () => {
  const rules = ['185.44.12.9', '192.168.50.0/24'];
  assert.equal(isIpBlocked('185.44.12.9', rules), true);
  assert.equal(isIpBlocked('192.168.50.144', rules), true);
  assert.equal(isIpBlocked('192.168.51.10', rules), false);
  assert.equal(isIpBlocked('::ffff:185.44.12.9', rules), true);
});

test('SlidingWindowRateLimiter enforces limit and recovers after window', () => {
  const limiter = new SlidingWindowRateLimiter(2, 1000);
  assert.equal(limiter.allow('ip-a', 100), true);
  assert.equal(limiter.allow('ip-a', 200), true);
  assert.equal(limiter.allow('ip-a', 300), false);
  assert.equal(limiter.allow('ip-a', 1201), true);
});

test('isSafeMediaUrl permits https/http/relative/raster data URLs and blocks javascript/svg/html schemes', () => {
  assert.equal(isSafeMediaUrl('/src/assets/images/hero.jpg'), true);
  assert.equal(isSafeMediaUrl('https://delharifyat.com/foto.jpg'), true);
  assert.equal(isSafeMediaUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeMediaUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isSafeMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('data:text/html,<script>'), false);
  assert.equal(isSafeMediaUrl('//evil.example/x.png'), false);
});

test('siteThemeSchema accepts valid 6-digit hex theme and rejects invalid colors', () => {
  const valid = siteThemeSchema.safeParse({
    bgPrimary: '#0d0d0d',
    bgSecondary: '#171717',
    bgDark: '#050505',
    accent: '#facc15',
    accentHover: '#fde047',
    textPrimary: '#ffffff',
    borderColor: '#2a2a2a',
    callBg: '#facc15',
    whatsappBg: '#25d366',
  });
  assert.equal(valid.success, true);

  const invalid = siteThemeSchema.safeParse({
    bgPrimary: 'red; background:url(javascript:alert(1))',
    bgSecondary: '#171717',
    bgDark: '#050505',
    accent: '#facc15',
    accentHover: '#fde047',
    textPrimary: '#ffffff',
    borderColor: '#2a2a2a',
    callBg: '#facc15',
    whatsappBg: '#25d366',
  });
  assert.equal(invalid.success, false);
});

test('contactFormSchema accepts valid Turkish inquiry with KVKK consent and blocks spam or missing consent', () => {
  const valid = contactFormSchema.safeParse({
    senderName: 'Mehmet Yılmaz',
    phone: '0532 446 69 21',
    email: 'mehmet@ornek.com',
    serviceType: 'Büyük Ölçekli Temel Kazısı',
    message: 'Şantiye temel kazısı için teklif talep ediyoruz.',
    kvkkAccepted: true,
    website: '',
  });
  assert.equal(valid.success, true);

  const missingKvkk = contactFormSchema.safeParse({
    senderName: 'Mehmet Yılmaz',
    phone: '0532 446 69 21',
    email: 'mehmet@ornek.com',
    serviceType: 'Genel',
    message: 'Şantiye temel kazısı için teklif talep ediyoruz.',
    kvkkAccepted: false,
    website: '',
  });
  assert.equal(missingKvkk.success, false);

  const spam = contactFormSchema.safeParse({
    senderName: 'Bot',
    phone: '0532 111 22 33',
    email: '',
    serviceType: 'Genel',
    message: 'Spam link here',
    kvkkAccepted: true,
    website: 'http://spam.example',
  });
  assert.equal(spam.success, false);
});

test('helper utilities sanitize ids, text, paths, and phone links', () => {
  assert.equal(toSafeDocId('185.44.12.9/24'), '185_44_12_9_24');
  assert.equal(toPhoneHref('0532 446 69 21'), 'tel:05324466921');
  assert.equal(sanitizePath('/admin?tab=ips#top'), '/admin');
  assert.equal(detectDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'mobile');
  assert.equal(detectDeviceType('Mozilla/5.0 (X11; Linux x86_64)'), 'desktop');
  assert.equal(sanitizePlainText('  DEL HAFRİYAT \u0007 ', 20), 'DEL HAFRİYAT');
});

test('static-host helpers validate IP rules, referrers, timestamps, and 7-day chart series', () => {
  assert.equal(isValidIpRuleClient('185.44.12.9'), true);
  assert.equal(isValidIpRuleClient('10.0.0.0/24'), true);
  assert.equal(isValidIpRuleClient('999.0.0.1'), false);
  assert.equal(sanitizeReferrerClient('https://www.google.com/search?q=del'), 'www.google.com');
  assert.equal(sanitizeReferrerClient('javascript:alert(1)'), 'Doğrudan');
  assert.equal(sanitizeReferrerClient(''), 'Doğrudan');

  assert.equal(
    toIsoTimestamp({ toDate: () => new Date('2026-12-20T10:00:00.000Z') }),
    '2026-12-20T10:00:00.000Z'
  );
  assert.equal(toIsoTimestamp(null, '2026-12-25'), '2026-12-25T12:00:00.000Z');

  const series = buildDailySeriesFromLogs(
    [
      { dateKey: '2026-12-29', deviceType: 'desktop' },
      { dateKey: '2026-12-29', deviceType: 'mobile' },
      { dateKey: '2026-12-27', deviceType: 'mobile' },
    ],
    new Date('2026-12-29T12:00:00.000Z')
  );
  assert.equal(series.length, 7);
  assert.deepEqual(series[6], { date: '2026-12-29', total: 2, desktop: 1, mobile: 1 });
  assert.deepEqual(series[4], { date: '2026-12-27', total: 1, desktop: 0, mobile: 1 });
});

test('normalizeTurkishPhone and formatPhoneDisplay handle Turkish mobile numbers', () => {
  assert.equal(normalizeTurkishPhone('0530 047 95 35'), '+905300479535');
  assert.equal(normalizeTurkishPhone('5300479535'), '+905300479535');
  assert.equal(normalizeTurkishPhone('+90 530 047 95 35'), '+905300479535');
  assert.equal(normalizeTurkishPhone('00905300479535'), '+905300479535');
  assert.equal(normalizeTurkishPhone('0212 555 44 33'), null);
  assert.equal(normalizeTurkishPhone('12345'), null);
  assert.equal(formatPhoneDisplay('+905300479535'), '0530 047 95 35');
});

test('summarizeBrowserAndOs parses common desktop and mobile user agents', () => {
  assert.deepEqual(
    summarizeBrowserAndOs(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36'
    ),
    { browser: 'Chrome', os: 'Windows' }
  );
  assert.deepEqual(
    summarizeBrowserAndOs(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
    ),
    { browser: 'Safari', os: 'iOS' }
  );
  assert.deepEqual(
    summarizeBrowserAndOs(
      'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 Chrome/127.0.0.0 Mobile Safari/537.36 EdgA/127.0.0.0'
    ),
    { browser: 'Edge', os: 'Android' }
  );
  assert.deepEqual(summarizeBrowserAndOs(''), { browser: 'Bilinmiyor', os: 'Bilinmiyor' });
});

test('FailedAttemptTracker locks after 3 failures for 1 hour and resets after expiry or clear', () => {
  const tracker = new FailedAttemptTracker(3, 60 * 60 * 1000);
  const t0 = 1_000_000;

  assert.equal(tracker.getStatus('ip1', t0).locked, false);
  const f1 = tracker.recordFailure('ip1', t0);
  assert.equal(f1.locked, false);
  assert.equal(f1.remainingAttempts, 2);

  const f2 = tracker.recordFailure('ip1', t0 + 1000);
  assert.equal(f2.locked, false);
  assert.equal(f2.remainingAttempts, 1);

  const f3 = tracker.recordFailure('ip1', t0 + 2000);
  assert.equal(f3.locked, true);
  assert.equal(f3.remainingAttempts, 0);
  assert.equal(f3.remainingSeconds, 3600);
  assert.equal(formatCountdown(3599), '59:59');
  assert.equal(formatCountdown(65), '01:05');

  // Still locked after 59 minutes
  assert.equal(tracker.getStatus('ip1', t0 + 2000 + 59 * 60 * 1000).locked, true);
  // Unlocked after 60 minutes
  assert.equal(tracker.getStatus('ip1', t0 + 2000 + 60 * 60 * 1000).locked, false);

  // Clear resets immediately
  tracker.recordFailure('ip2', t0);
  tracker.recordFailure('ip2', t0);
  tracker.clear('ip2');
  assert.equal(tracker.getStatus('ip2', t0).attempts, 0);
});


