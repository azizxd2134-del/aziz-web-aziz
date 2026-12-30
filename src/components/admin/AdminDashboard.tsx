import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Database,
  FileText,
  Layers,
  LogOut,
  Mail,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Check,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteData } from '../../contexts/SiteDataContext';
import { DEFAULT_THEME, HERO_IMAGE, THEME_PRESETS } from '../../data/defaultContent';
import {
  adminApiFetch,
  ApiUnavailableError,
  db,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import type {
  BlockedIpItem,
  CustomerMessage,
  MessageStatus,
  ServerAnalyticsSnapshot,
  ServiceItem,
  SiteContent,
  SiteTheme,
  VisitorLogItem,
} from '../../types/site';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';
import {
  buildDailySeriesFromLogs,
  isValidIpRuleClient,
  sanitizePlainText,
  serviceSchema,
  siteContentSchema,
  toIsoTimestamp,
  toSafeDocId,
} from '../../utils/validation';
import { SafeImage } from '../SafeImage';
import { VisitorChart } from './VisitorChart';

type AdminSection =
  | 'content'
  | 'theme'
  | 'services'
  | 'contacts'
  | 'messages'
  | 'analytics'
  | 'security';

interface AdminDashboardProps {
  onBackHome: () => void;
}

const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: typeof FileText }> = [
  { id: 'content', label: 'Ana Sayfa Yazıları', icon: FileText },
  { id: 'theme', label: 'Tasarım & Renkler', icon: Palette },
  { id: 'services', label: 'Hizmetler', icon: Layers },
  { id: 'contacts', label: 'İletişim Bilgileri', icon: Phone },
  { id: 'messages', label: 'Müşteri Mesajları', icon: Mail },
  { id: 'analytics', label: 'Ziyaretçi İstatistikleri', icon: BarChart3 },
  { id: 'security', label: 'IP Engelleme', icon: Shield },
];

const THEME_COLOR_FIELDS: Array<{
  key: keyof SiteTheme;
  label: string;
  hint: string;
}> = [
  { key: 'bgPrimary', label: 'Ana Arka Plan', hint: 'Hakkımızda ve İletişim bölümleri' },
  { key: 'bgSecondary', label: 'İkincil Arka Plan', hint: 'Hizmetler bölümü ve form kutusu' },
  { key: 'bgDark', label: 'Koyu Bölüm / Alt Bilgi', hint: 'Özellikler, üst/alt bar ve Hero zemini' },
  { key: 'accent', label: 'Vurgu Rengi', hint: 'Başlık vurguları, çizgiler ve butonlar' },
  { key: 'accentHover', label: 'Vurgu Hover Rengi', hint: 'Üzerine gelindiğinde görünen vurgu' },
  { key: 'textPrimary', label: 'Ana Yazı Rengi', hint: 'Başlıklar ve gövde metinleri' },
  { key: 'borderColor', label: 'Çerçeve / Çizgi Rengi', hint: 'Kart ve kutu kenar çizgileri' },
  { key: 'callBg', label: 'Ara Butonu Rengi', hint: 'Sağ alttaki yüzen arama butonu' },
  { key: 'whatsappBg', label: 'WhatsApp Butonu Rengi', hint: 'Sağ alttaki yüzen WhatsApp butonu' },
];

export function AdminDashboard({ onBackHome }: AdminDashboardProps) {
  const { user, signOutAdmin } = useAuth();
  const {
    content,
    services,
    hasFirestoreSeed,
    saveSiteContent,
    saveService,
    removeService,
    seedDefaultDatabase,
    syncBlockedIpsToServer,
  } = useSiteData();

  const [section, setSection] = useState<AdminSection>('content');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Content & Contacts form state
  const [contentForm, setContentForm] = useState<Omit<SiteContent, 'updatedAt'>>({
    ...content,
    heroImageUrl: content.heroImageUrl || HERO_IMAGE,
    theme: { ...DEFAULT_THEME, ...(content.theme || {}) },
    contacts: content.contacts.map((c) => ({ ...c })),
  });
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingSvcImage, setUploadingSvcImage] = useState(false);

  useEffect(() => {
    setContentForm({
      ...content,
      heroImageUrl: content.heroImageUrl || HERO_IMAGE,
      theme: { ...DEFAULT_THEME, ...(content.theme || {}) },
      contacts: content.contacts.map((c) => ({ ...c })),
    });
  }, [content]);

  const activeTheme: SiteTheme = {
    ...DEFAULT_THEME,
    ...(contentForm.theme || {}),
  };

  function updateThemeField(key: keyof SiteTheme, value: string) {
    setContentForm((prev) => ({
      ...prev,
      theme: {
        ...DEFAULT_THEME,
        ...(prev.theme || {}),
        [key]: value,
      },
    }));
  }

  async function handleHeroPhotoUpload(file: File | undefined) {
    if (!file) return;
    setUploadingHero(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxWidth: 1280,
        maxChars: 380_000,
      });
      setContentForm((prev) => ({ ...prev, heroImageUrl: dataUrl }));
      flash('ok', 'Kapak fotoğrafı yüklendi. Yayınlamak için "Tasarımı ve Renkleri Kaydet" butonuna basın.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Fotoğraf işlenemedi.');
    } finally {
      setUploadingHero(false);
    }
  }

  async function handleServicePhotoUpload(file: File | undefined) {
    if (!file) return;
    setUploadingSvcImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxWidth: 900,
        maxChars: 300_000,
      });
      setSvcDraft((prev) => ({ ...prev, imageUrl: dataUrl }));
      flash('ok', 'Hizmet fotoğrafı galeriden eklendi. Kaydetmek için formu gönderin.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Fotoğraf işlenemedi.');
    } finally {
      setUploadingSvcImage(false);
    }
  }

  // Services form
  const [svcDraft, setSvcDraft] = useState<Omit<ServiceItem, 'updatedAt'>>({
    id: '',
    title: '',
    shortDesc: '',
    detail: '',
    scope: '',
    imageUrl: '',
    order: 1,
  });

  // Messages, Visitors, Analytics, Blocked IPs
  const [messages, setMessages] = useState<CustomerMessage[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIpItem[]>([]);
  const [visitorLogs, setVisitorLogs] = useState<VisitorLogItem[]>([]);
  const [serverAnalytics, setServerAnalytics] = useState<ServerAnalyticsSnapshot | null>(null);
  const [adminIp, setAdminIp] = useState<string>('');
  const [newBlockIp, setNewBlockIp] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');

  function flash(type: 'ok' | 'err', text: string) {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  const loadServerEnrichment = useCallback(async () => {
    try {
      const [statusRes, analyticsRes] = await Promise.all([
        adminApiFetch<{ clientIp?: string }>('/api/admin/status'),
        adminApiFetch<ServerAnalyticsSnapshot>('/api/admin/analytics'),
      ]);
      if (statusRes.clientIp) setAdminIp(statusRes.clientIp);
      setServerAnalytics(analyticsRes);
    } catch (apiError) {
      if (apiError instanceof ApiUnavailableError) {
        setServerAnalytics(null);
      } else {
        console.error('Sunucu istatistikleri alınamadı:', apiError);
      }
    }
  }, []);

  useEffect(() => {
    const unsubMessages = onSnapshot(
      query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerMessage, 'id'>) }))
        );
      },
      (err) => {
        console.error('Mesaj akışı hatası:', err);
      }
    );

    const unsubBlocked = onSnapshot(
      query(collection(db, 'blocked_ips'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const loaded = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BlockedIpItem, 'id'>),
        }));
        setBlockedIps(loaded);
        void syncBlockedIpsToServer(
          loaded.map((b) => ({ ip: b.ip, reason: b.reason, blockedBy: b.blockedBy }))
        );
      },
      (err) => {
        console.error('Engellenen IP akışı hatası:', err);
      }
    );

    const unsubVisitors = onSnapshot(
      query(collection(db, 'visitor_logs'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setVisitorLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitorLogItem, 'id'>) }))
        );
      },
      (err) => {
        console.error('Ziyaretçi akışı hatası:', err);
      }
    );

    void loadServerEnrichment();

    return () => {
      unsubMessages();
      unsubBlocked();
      unsubVisitors();
    };
  }, [loadServerEnrichment, syncBlockedIpsToServer]);

  async function handleSaveContent(e: FormEvent) {
    e.preventDefault();
    const parsed = siteContentSchema.safeParse(contentForm);
    if (!parsed.success) {
      flash('err', parsed.error.issues[0]?.message || 'İçerik alanlarını kontrol ediniz.');
      return;
    }
    setBusy(true);
    try {
      await saveSiteContent(parsed.data);
      flash('ok', 'Değişiklikler veritabanına kaydedildi.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveService(e: FormEvent) {
    e.preventDefault();
    const parsed = serviceSchema.safeParse(svcDraft);
    if (!parsed.success) {
      flash('err', parsed.error.issues[0]?.message || 'Hizmet bilgilerini kontrol ediniz.');
      return;
    }
    setBusy(true);
    try {
      await saveService({
        id: svcDraft.id || `svc_${Date.now()}`,
        ...parsed.data,
      });
      setSvcDraft({
        id: '',
        title: '',
        shortDesc: '',
        detail: '',
        scope: '',
        imageUrl: '',
        order: services.length + 1,
      });
      flash('ok', 'Hizmet veritabanına kaydedildi.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Hizmet kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMessageStatus(id: string, status: MessageStatus) {
    try {
      await updateDoc(doc(db, 'messages', id), { status });
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
      flash('ok', `Mesaj durumu "${status}" olarak güncellendi.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `messages/${id}`);
    }
  }

  async function handleDeleteMessage(id: string) {
    try {
      await deleteDoc(doc(db, 'messages', id));
      setMessages((prev) => prev.filter((m) => m.id !== id));
      flash('ok', 'Mesaj silindi.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `messages/${id}`);
    }
  }

  async function handleBlockIp(ipToBlock: string, reasonText: string) {
    const cleanIp = ipToBlock.trim();
    if (!cleanIp) return;
    if (!isValidIpRuleClient(cleanIp)) {
      flash('err', 'Geçerli bir IPv4, IPv6 veya CIDR adresi giriniz.');
      return;
    }
    setBusy(true);
    const safeId = toSafeDocId(`ip_${cleanIp}`);
    const record = {
      ip: sanitizePlainText(cleanIp, 64),
      reason: sanitizePlainText(reasonText || 'Yönetici tarafından engellendi', 240),
      blockedBy: sanitizePlainText(user?.email || 'admin', 120),
      createdAt: serverTimestamp(),
    };
    try {
      // 1. Persist in Firestore blocked_ips (works on both Express & GitHub Pages)
      await setDoc(doc(db, 'blocked_ips', safeId), record);

      // 2. Enforce immediately on Express server when backend API is available
      let serverEnforced = false;
      try {
        await adminApiFetch('/api/admin/blocked-ips', {
          method: 'POST',
          body: JSON.stringify({
            ip: cleanIp,
            reason: record.reason,
          }),
        });
        serverEnforced = true;
      } catch (apiError) {
        if (!(apiError instanceof ApiUnavailableError)) {
          await deleteDoc(doc(db, 'blocked_ips', safeId)).catch(() => undefined);
          throw apiError;
        }
      }

      setBlockedIps((prev) => {
        const next = prev.filter((b) => b.id !== safeId);
        next.unshift({ id: safeId, ...record, createdAt: new Date().toISOString() });
        return next;
      });
      setNewBlockIp('');
      setNewBlockReason('');
      flash(
        'ok',
        serverEnforced
          ? `${cleanIp} adresi veritabanına kaydedildi ve sunucuda engellendi.`
          : `${cleanIp} adresi Firestore veritabanına kaydedildi.`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'IP engellenemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUnblockIp(item: BlockedIpItem) {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'blocked_ips', item.id));
      try {
        await adminApiFetch(`/api/admin/blocked-ips?ip=${encodeURIComponent(item.ip)}`, {
          method: 'DELETE',
        });
      } catch (apiError) {
        if (!(apiError instanceof ApiUnavailableError)) {
          throw apiError;
        }
      }
      setBlockedIps((prev) => prev.filter((b) => b.id !== item.id));
      flash('ok', `${item.ip} engel listesinden kaldırıldı.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Engel kaldırılamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSeed() {
    setBusy(true);
    try {
      await seedDefaultDatabase();
      flash('ok', 'Başlangıç verileri Firestore veritabanına aktarıldı.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Veri aktarımı başarısız.');
    } finally {
      setBusy(false);
    }
  }

  // Merge analytics metrics from Firestore logs + live server snapshot
  const desktopCount = Math.max(
    serverAnalytics?.desktopVisits || 0,
    visitorLogs.filter((v) => v.deviceType === 'desktop').length
  );
  const mobileCount = Math.max(
    serverAnalytics?.mobileVisits || 0,
    visitorLogs.filter((v) => v.deviceType === 'mobile').length
  );
  const totalVisits = desktopCount + mobileCount;
  const uniqueIpSet = new Set([
    ...visitorLogs.map((v) => v.ip),
    ...(serverAnalytics?.recentLogs || []).map((l) => l.ip),
  ]);
  const dailySeries =
    serverAnalytics?.dailySeries && serverAnalytics.dailySeries.length > 0
      ? serverAnalytics.dailySeries
      : buildDailySeriesFromLogs(visitorLogs);
  const firestoreRecentLogs = visitorLogs.slice(0, 100).map((log) => ({
    ip: log.ip,
    path: log.path,
    deviceType: log.deviceType,
    referrer: log.referrer,
    browser: log.browser,
    os: log.os,
    location: log.location,
    isp: log.isp,
    screenSize: log.screenSize,
    language: log.language,
    timezone: log.timezone,
    timestamp: toIsoTimestamp(log.createdAt, log.dateKey),
  }));
  const seenLogKeys = new Set(
    firestoreRecentLogs.map((l) => `${l.ip}|${l.path}|${l.timestamp.slice(0, 16)}`)
  );
  const recentLogs = [
    ...firestoreRecentLogs,
    ...(serverAnalytics?.recentLogs || []).filter(
      (l) => !seenLogKeys.has(`${l.ip}|${l.path}|${l.timestamp.slice(0, 16)}`)
    ),
  ].slice(0, 100);
  const blockedByIpMap = new Map(blockedIps.map((b) => [b.ip.trim().toLowerCase(), b]));
  const unreadMessages = messages.filter((m) => m.status === 'Yeni').length;

  const inputClass =
    'w-full bg-[#1a2535] border border-[#314561] text-white placeholder:text-neutral-500 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#f59e0b] transition-colors';
  const labelClass = 'block text-xs font-semibold text-neutral-300 mb-1.5';

  return (
    <div className="min-h-screen bg-[#1a2535] text-white flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-[270px] shrink-0 bg-[#162030] border-b lg:border-b-0 lg:border-r border-[#243247] flex flex-col">
        <div className="p-5 border-b border-[#243247] flex items-center justify-between">
          <div>
            <p className="font-display text-2xl font-extrabold tracking-tight text-white leading-none">
              DEL <span className="text-[#f59e0b]">HAFRİYAT</span>
            </p>
            <p className="text-xs text-neutral-400 mt-1">Yönetici Paneli</p>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar lg:flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#f59e0b] text-[#1a2535] font-bold'
                    : 'text-neutral-300 hover:bg-[#1e2d42] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'messages' && unreadMessages > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 ${
                      active ? 'text-[#1a2535]' : 'text-[#f59e0b]'
                    }`}
                  >
                    {unreadMessages}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-4 border-t border-[#243247] space-y-2.5">
          <p className="text-xs text-neutral-400 truncate" title={user?.email || ''}>
            {user?.email}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 h-9 border border-[#314561] text-xs font-semibold text-neutral-200 hover:border-[#f59e0b] hover:text-[#f59e0b] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Siteye Dön
            </button>
            <button
              type="button"
              onClick={signOutAdmin}
              aria-label="Oturumu kapat"
              className="h-9 px-3 border border-[#314561] text-neutral-300 hover:bg-red-950 hover:border-red-800 hover:text-red-100 flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[64px] border-b border-[#243247] px-6 flex items-center justify-between gap-4 bg-[#162030]">
          <h1 className="font-display text-2xl font-bold tracking-tight truncate">
            {NAV_ITEMS.find((n) => n.id === section)?.label}
          </h1>

          <div className="flex items-center gap-3 shrink-0">
            {!hasFirestoreSeed && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSeed}
                className="h-9 px-3.5 bg-[#f59e0b] text-[#1a2535] text-xs font-bold flex items-center gap-1.5 hover:bg-[#d97706] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                Varsayılan Veriyi Aktar
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadServerEnrichment()}
              aria-label="Verileri yenile"
              className="h-9 px-3 border border-[#314561] text-neutral-300 hover:text-[#f59e0b] hover:border-[#f59e0b] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Yenile</span>
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="lg:hidden h-9 px-3 border border-[#314561] text-xs font-semibold text-neutral-200 cursor-pointer"
            >
              Site
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-8 max-w-6xl w-full space-y-6">
          {notice && (
            <div
              role="status"
              className={`px-4 py-3 text-sm font-medium border flex items-center gap-2 ${
                notice.type === 'ok'
                  ? 'bg-[#1e2d42] border-[#f59e0b] text-[#f59e0b]'
                  : 'bg-red-950/80 border-red-700 text-red-100'
              }`}
            >
              {notice.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
              {notice.text}
            </div>
          )}

          {/* 1. Ana Sayfa Yazıları */}
          {section === 'content' && (
            <form
              onSubmit={handleSaveContent}
              className="bg-[#1e2d42] border border-[#243247] p-6 space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Üst Etiket / Bölge Notu</label>
                  <input
                    className={inputClass}
                    value={contentForm.heroBadge}
                    maxLength={80}
                    onChange={(e) => setContentForm({ ...contentForm, heroBadge: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Ana Buton Metni</label>
                  <input
                    className={inputClass}
                    value={contentForm.heroCtaText}
                    maxLength={50}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, heroCtaText: e.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Ana Sayfa Başlığı (Hero)</label>
                <input
                  className={inputClass}
                  value={contentForm.heroTitle}
                  maxLength={120}
                  onChange={(e) => setContentForm({ ...contentForm, heroTitle: e.target.value })}
                />
              </div>

              <div>
                <label className={labelClass}>Ana Sayfa Açıklama Metni</label>
                <textarea
                  rows={3}
                  className={inputClass}
                  value={contentForm.heroSubtitle}
                  maxLength={400}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, heroSubtitle: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#243247]">
                <div>
                  <label className={labelClass}>Ekipman Sayısı Göstergesi</label>
                  <input
                    className={inputClass}
                    value={contentForm.statEquipmentCount}
                    maxLength={20}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, statEquipmentCount: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className={labelClass}>Uzman Kadro Göstergesi</label>
                  <input
                    className={inputClass}
                    value={contentForm.statStaffCount}
                    maxLength={20}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, statStaffCount: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className={labelClass}>Güvenlik Standardı Metni</label>
                  <input
                    className={inputClass}
                    value={contentForm.statSafetyLabel}
                    maxLength={60}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, statSafetyLabel: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#243247] space-y-4">
                <div>
                  <label className={labelClass}>Hakkımızda Başlığı</label>
                  <input
                    className={inputClass}
                    value={contentForm.aboutTitle}
                    maxLength={120}
                    onChange={(e) => setContentForm({ ...contentForm, aboutTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hakkımızda Metni</label>
                  <textarea
                    rows={4}
                    className={inputClass}
                    value={contentForm.aboutBody}
                    maxLength={1500}
                    onChange={(e) => setContentForm({ ...contentForm, aboutBody: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Vizyon & İlke Notu</label>
                  <textarea
                    rows={2}
                    className={inputClass}
                    value={contentForm.visionText}
                    maxLength={600}
                    onChange={(e) => setContentForm({ ...contentForm, visionText: e.target.value })}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="bg-[#f59e0b] text-[#1a2535] px-6 py-3 text-sm font-bold hover:bg-[#d97706] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Kaydediliyor...' : 'Yazıları Kaydet'}
              </button>
            </form>
          )}

          {/* 1.5 Tasarım & Renkler + Galeri Kapak Fotoğrafı */}
          {section === 'theme' && (
            <form onSubmit={handleSaveContent} className="space-y-6">
              {/* Preset themes */}
              <div className="bg-[#1e2d42] border border-[#243247] p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Hazır Tema Şablonları</h2>
                    <p className="text-xs text-neutral-400 mt-1">
                      Tek tıkla tüm site renklerini değiştirebilir veya aşağıdan her rengi ayrı ayrı ayarlayabilirsiniz.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setContentForm((prev) => ({ ...prev, theme: { ...DEFAULT_THEME } }))
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-[#314561] text-xs font-semibold text-neutral-200 hover:border-[#f59e0b] hover:text-[#f59e0b] cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Varsayılan Renklere Dön
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setContentForm((prev) => ({ ...prev, theme: { ...preset.theme } }))
                      }
                      className="text-left p-3.5 bg-[#162030] border border-[#314561] hover:border-[#f59e0b] transition-colors cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-center gap-1.5">
                        {[
                          preset.theme.bgPrimary,
                          preset.theme.bgSecondary,
                          preset.theme.accent,
                          preset.theme.textPrimary,
                          preset.theme.whatsappBg,
                        ].map((hex, i) => (
                          <span
                            key={`${preset.id}-${i}`}
                            className="w-5 h-5 border border-white/20 shrink-0"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <p className="text-xs font-semibold text-white">{preset.name}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color pickers + Live mini preview */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-[#1e2d42] border border-[#243247] p-6 space-y-4">
                  <h2 className="font-display text-2xl font-bold">Özel Renk Seçimi</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {THEME_COLOR_FIELDS.map((field) => {
                      const val = activeTheme[field.key];
                      const safePickerVal = /^#[0-9a-fA-F]{6}$/.test(val)
                        ? val
                        : DEFAULT_THEME[field.key];
                      return (
                        <div
                          key={field.key}
                          className="p-3 bg-[#162030] border border-[#243247] space-y-2"
                        >
                          <div>
                            <p className="text-xs font-semibold text-white">{field.label}</p>
                            <p className="text-[11px] text-neutral-400">{field.hint}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              aria-label={`${field.label} renk seçici`}
                              value={safePickerVal}
                              onChange={(e) => updateThemeField(field.key, e.target.value)}
                              className="w-10 h-9 p-0 border border-[#314561] bg-transparent cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              aria-label={`${field.label} hex kodu`}
                              maxLength={7}
                              placeholder="#1a2535"
                              value={val}
                              onChange={(e) => updateThemeField(field.key, e.target.value)}
                              className="flex-1 bg-[#1a2535] border border-[#314561] text-white font-mono text-xs px-2.5 h-9 focus:outline-none focus:border-[#f59e0b]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Mini Preview */}
                <div className="lg:col-span-5 bg-[#1e2d42] border border-[#243247] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold">Canlı Önizleme</h2>
                    <span className="text-[11px] text-neutral-400">Anlık taslak</span>
                  </div>
                  <div
                    className="overflow-hidden border"
                    style={{
                      backgroundColor: activeTheme.bgPrimary,
                      borderColor: activeTheme.borderColor,
                      color: activeTheme.textPrimary,
                    }}
                  >
                    <div
                      className="px-4 py-3 flex items-center justify-between border-b"
                      style={{
                        backgroundColor: activeTheme.bgDark,
                        borderColor: activeTheme.borderColor,
                      }}
                    >
                      <div className="leading-none">
                        <span className="font-serif text-base font-semibold block">Del</span>
                        <span
                          className="text-[9px] uppercase tracking-[0.28em]"
                          style={{ color: activeTheme.accent }}
                        >
                          Hafriyat
                        </span>
                      </div>
                      <span
                        className="text-[10px] uppercase tracking-[0.14em] border-b pb-0.5"
                        style={{
                          color: activeTheme.textPrimary,
                          borderColor: activeTheme.accent,
                        }}
                      >
                        Bize Ulaşın
                      </span>
                    </div>

                    <div className="relative h-40 overflow-hidden">
                      <SafeImage
                        src={contentForm.heroImageUrl || HERO_IMAGE}
                        alt="Kapak fotoğrafı önizleme"
                        className="w-full h-full object-cover opacity-60"
                      />
                      <div
                        className="absolute inset-0 flex flex-col justify-end p-4"
                        style={{
                          background: `linear-gradient(to top, ${activeTheme.bgPrimary} 5%, transparent 100%)`,
                        }}
                      >
                        <p className="font-serif text-xl leading-tight">
                          Güçlü Yapıların{' '}
                          <em className="italic" style={{ color: activeTheme.accent }}>
                            Görünmez
                          </em>{' '}
                          Gücü.
                        </p>
                      </div>
                    </div>

                    <div
                      className="p-4 space-y-3"
                      style={{ backgroundColor: activeTheme.bgSecondary }}
                    >
                      <p className="text-xs opacity-80 leading-relaxed">
                        Hizmet kartları, başlıklar ve iletişim formu bu renklerle anında
                        güncellenir.
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.1em]"
                          style={{
                            backgroundColor: activeTheme.accent,
                            color: activeTheme.bgPrimary,
                          }}
                        >
                          Teklif Al
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold"
                            style={{
                              backgroundColor: activeTheme.callBg,
                              color: activeTheme.bgPrimary,
                            }}
                          >
                            Tel
                          </span>
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                            style={{ backgroundColor: activeTheme.whatsappBg }}
                          >
                            WA
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hero photo gallery upload */}
              <div className="bg-[#1e2d42] border border-[#243247] p-6 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold">
                    Ana Sayfa Kapak (Hero) Fotoğrafı
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Telefon veya bilgisayar galerinizden doğrudan fotoğraf seçebilirsiniz. Fotoğraf
                    otomatik sıkıştırılıp ücretsiz veritabanına kaydedilir.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  <div className="md:col-span-5 aspect-video bg-[#162030] border border-[#243247] overflow-hidden">
                    <SafeImage
                      src={contentForm.heroImageUrl || HERO_IMAGE}
                      alt="Seçili kapak fotoğrafı"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="md:col-span-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#f59e0b] text-[#1a2535] text-xs font-bold hover:bg-[#fbbf24] cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {uploadingHero ? 'Hazırlanıyor...' : 'Galeriden Fotoğraf Seç'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          className="hidden"
                          disabled={uploadingHero || busy}
                          onChange={(e) => {
                            void handleHeroPhotoUpload(e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setContentForm((prev) => ({ ...prev, heroImageUrl: HERO_IMAGE }))
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#314561] text-xs font-semibold text-neutral-200 hover:border-[#f59e0b] hover:text-[#f59e0b] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Varsayılan Fotoğrafa Dön
                      </button>
                    </div>
                    <div>
                      <label className={labelClass}>Veya Fotoğraf URL Adresi</label>
                      <input
                        className={inputClass}
                        placeholder="https://... veya /src/assets/images/..."
                        value={
                          contentForm.heroImageUrl?.startsWith('data:image/')
                            ? ''
                            : contentForm.heroImageUrl || ''
                        }
                        onChange={(e) =>
                          setContentForm((prev) => ({
                            ...prev,
                            heroImageUrl: e.target.value || HERO_IMAGE,
                          }))
                        }
                      />
                      {contentForm.heroImageUrl?.startsWith('data:image/') && (
                        <p className="text-[11px] text-[#f59e0b] mt-1">
                          Galeriden yüklenen özel fotoğraf seçili.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={busy || uploadingHero}
                  className="bg-[#f59e0b] text-[#1a2535] px-7 py-3 text-sm font-bold hover:bg-[#fbbf24] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Kaydediliyor...' : 'Tasarımı ve Renkleri Kaydet'}
                </button>
                <span className="text-xs text-neutral-400">
                  Kaydedildiğinde sitedeki tüm ziyaretçilerde aynı saniye güncellenir.
                </span>
              </div>
            </form>
          )}

          {/* 2. Hizmetler */}
          {section === 'services' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveService}
                className="bg-[#1e2d42] border border-[#243247] p-6 space-y-4"
              >
                <h2 className="font-display text-2xl font-bold">
                  {svcDraft.id ? 'Hizmeti Düzenle' : 'Yeni Hizmet Ekle'}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className={labelClass}>Hizmet Adı *</label>
                    <input
                      required
                      className={inputClass}
                      value={svcDraft.title}
                      onChange={(e) => setSvcDraft({ ...svcDraft, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Sıra No</label>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      className={inputClass}
                      value={svcDraft.order}
                      onChange={(e) =>
                        setSvcDraft({ ...svcDraft, order: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Kapsam Etiketi</label>
                    <input
                      className={inputClass}
                      placeholder="Arıtma tesisleri · Drenaj · Kanalizasyon"
                      value={svcDraft.scope}
                      onChange={(e) => setSvcDraft({ ...svcDraft, scope: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className={labelClass}>Hizmet Görseli (Galeriden veya URL)</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 h-[42px] bg-[#f59e0b] text-[#1a2535] text-xs font-bold hover:bg-[#fbbf24] cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingSvcImage ? 'Hazırlanıyor...' : 'Galeriden Seç'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          className="hidden"
                          disabled={uploadingSvcImage || busy}
                          onChange={(e) => {
                            void handleServicePhotoUpload(e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      <input
                        className={`${inputClass} flex-1 min-w-[160px]`}
                        placeholder="https://... veya boş bırakın"
                        value={svcDraft.imageUrl.startsWith('data:image/') ? '' : svcDraft.imageUrl}
                        onChange={(e) => setSvcDraft({ ...svcDraft, imageUrl: e.target.value })}
                      />
                    </div>
                    {svcDraft.imageUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        <div className="w-16 h-12 bg-[#162030] border border-[#243247] overflow-hidden shrink-0">
                          <SafeImage
                            src={svcDraft.imageUrl}
                            alt="Hizmet görsel önizleme"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="text-[11px] text-neutral-300 space-y-1">
                          <p>
                            {svcDraft.imageUrl.startsWith('data:image/')
                              ? 'Galeriden fotoğraf eklendi.'
                              : 'Özel görsel bağlantısı seçili.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => setSvcDraft({ ...svcDraft, imageUrl: '' })}
                            className="text-[#f59e0b] underline cursor-pointer bg-transparent border-0 p-0"
                          >
                            Görseli Kaldır
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Kısa Açıklama *</label>
                  <input
                    required
                    className={inputClass}
                    value={svcDraft.shortDesc}
                    onChange={(e) => setSvcDraft({ ...svcDraft, shortDesc: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Detaylı Teknik Açıklama *</label>
                  <textarea
                    required
                    rows={3}
                    className={inputClass}
                    value={svcDraft.detail}
                    onChange={(e) => setSvcDraft({ ...svcDraft, detail: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="bg-[#f59e0b] text-[#1a2535] px-6 py-2.5 text-sm font-bold hover:bg-[#d97706] cursor-pointer"
                  >
                    {svcDraft.id ? 'Güncelle' : 'Hizmet Ekle'}
                  </button>
                  {svcDraft.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setSvcDraft({
                          id: '',
                          title: '',
                          shortDesc: '',
                          detail: '',
                          scope: '',
                          imageUrl: '',
                          order: services.length + 1,
                        })
                      }
                      className="px-4 py-2.5 text-sm text-neutral-300 border border-[#314561] cursor-pointer"
                    >
                      İptal
                    </button>
                  )}
                </div>
              </form>

              <div className="divide-y divide-[#243247] border border-[#243247] bg-[#1e2d42]">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-20 h-14 shrink-0 overflow-hidden bg-black border border-[#243247]">
                        <SafeImage
                          src={svc.imageUrl}
                          alt={svc.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{svc.title}</p>
                        <p className="text-xs text-neutral-400 truncate">{svc.shortDesc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSvcDraft({ ...svc })}
                        className="px-3 py-1.5 border border-[#314561] text-xs font-semibold hover:border-[#f59e0b] hover:text-[#f59e0b] cursor-pointer"
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        aria-label={`${svc.title} hizmetini sil`}
                        onClick={async () => {
                          await removeService(svc.id);
                          flash('ok', 'Hizmet silindi.');
                        }}
                        className="p-1.5 border border-[#314561] text-neutral-400 hover:border-red-700 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. İletişim Bilgileri */}
          {section === 'contacts' && (
            <form
              onSubmit={handleSaveContent}
              className="bg-[#1e2d42] border border-[#243247] p-6 space-y-5"
            >
              <div>
                <label className={labelClass}>Resmi Şirket Unvanı</label>
                <input
                  className={inputClass}
                  value={contentForm.companyFullName}
                  onChange={(e) =>
                    setContentForm({ ...contentForm, companyFullName: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Kurumsal E-posta *</label>
                  <input
                    type="email"
                    required
                    className={inputClass}
                    value={contentForm.email}
                    onChange={(e) => setContentForm({ ...contentForm, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>İkincil E-posta</label>
                  <input
                    type="email"
                    className={inputClass}
                    value={contentForm.secondaryEmail}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, secondaryEmail: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Adres / Merkez Bilgisi</label>
                  <input
                    className={inputClass}
                    value={contentForm.address}
                    onChange={(e) => setContentForm({ ...contentForm, address: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClass}>Çalışma Saatleri</label>
                  <input
                    className={inputClass}
                    value={contentForm.workingHours}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, workingHours: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#243247] space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold">Yetkili Telefon Rehberi</h2>
                  {contentForm.contacts.length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setContentForm({
                          ...contentForm,
                          contacts: [
                            ...contentForm.contacts,
                            { name: '', role: '', phone: '' },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f59e0b] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Yetkili Ekle
                    </button>
                  )}
                </div>

                {contentForm.contacts.map((person, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-3 border-b border-[#243247]/70"
                  >
                    <div className="md:col-span-4">
                      <label className={labelClass}>Ad Soyad</label>
                      <input
                        className={inputClass}
                        value={person.name}
                        onChange={(e) => {
                          const next = [...contentForm.contacts];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setContentForm({ ...contentForm, contacts: next });
                        }}
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className={labelClass}>Görev</label>
                      <input
                        className={inputClass}
                        value={person.role}
                        onChange={(e) => {
                          const next = [...contentForm.contacts];
                          next[idx] = { ...next[idx], role: e.target.value };
                          setContentForm({ ...contentForm, contacts: next });
                        }}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className={labelClass}>Telefon</label>
                      <input
                        className={inputClass}
                        value={person.phone}
                        onChange={(e) => {
                          const next = [...contentForm.contacts];
                          next[idx] = { ...next[idx], phone: e.target.value };
                          setContentForm({ ...contentForm, contacts: next });
                        }}
                      />
                    </div>
                    <div className="md:col-span-1">
                      {contentForm.contacts.length > 1 && (
                        <button
                          type="button"
                          aria-label="Yetkiliyi sil"
                          onClick={() =>
                            setContentForm({
                              ...contentForm,
                              contacts: contentForm.contacts.filter((_, i) => i !== idx),
                            })
                          }
                          className="w-full h-[42px] border border-[#314561] text-neutral-400 hover:border-red-700 hover:text-red-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="bg-[#f59e0b] text-[#1a2535] px-6 py-3 text-sm font-bold hover:bg-[#d97706] cursor-pointer"
              >
                {busy ? 'Kaydediliyor...' : 'İletişim Bilgilerini Kaydet'}
              </button>
            </form>
          )}

          {/* 6. Müşteri Mesajları */}
          {section === 'messages' && (
            <div className="space-y-4">
              {messages.length === 0 ? (
                <div className="bg-[#1e2d42] border border-[#243247] p-12 text-center text-sm text-neutral-400">
                  Henüz müşteri mesajı bulunmuyor. İletişim formundan gönderilen talepler burada
                  listelenir.
                </div>
              ) : (
                messages.map((msg) => (
                  <article
                    key={msg.id}
                    className="bg-[#1e2d42] border border-[#243247] p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">
                          {msg.senderName}
                          <span className="text-neutral-500 font-normal text-xs ml-2">
                            · {msg.serviceType}
                          </span>
                        </p>
                        <p className="text-xs font-mono text-neutral-400 tabular-nums mt-0.5">
                          {msg.phone}
                          {msg.email ? ` · ${msg.email}` : ''} · {msg.deviceType === 'mobile' ? 'Mobil' : 'Masaüstü'} · IP: {msg.ipAddress}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          msg.status === 'Yeni'
                            ? 'text-[#f59e0b]'
                            : msg.status === 'Yanıtlandı'
                            ? 'text-white'
                            : 'text-neutral-400'
                        }`}
                      >
                        {msg.status}
                      </span>
                    </div>

                    <p className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
                      {msg.message}
                    </p>

                    <div className="pt-3 border-t border-[#243247] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {(['Yeni', 'Okundu', 'Yanıtlandı'] as MessageStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleMessageStatus(msg.id, st)}
                            className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                              msg.status === st
                                ? 'bg-[#f59e0b] text-[#1a2535] border-[#f59e0b]'
                                : 'border-[#314561] text-neutral-300 hover:border-neutral-500'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSection('security');
                            setNewBlockIp(msg.ipAddress);
                            setNewBlockReason(`Spam mesaj: ${msg.senderName}`);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#314561] text-neutral-300 hover:border-[#f59e0b] hover:text-[#f59e0b] cursor-pointer"
                        >
                          IP Engelle
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMessage(msg.id)}
                          className="p-1.5 border border-[#314561] text-neutral-400 hover:border-red-700 hover:text-red-300 cursor-pointer"
                          aria-label="Mesajı sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* 7. Ziyaretçi İstatistikleri */}
          {section === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#f59e0b] text-[#1a2535] p-5">
                  <p className="text-xs font-semibold mb-1">Toplam Ziyaret</p>
                  <p className="font-display text-4xl font-extrabold tabular-nums">
                    {totalVisits}
                  </p>
                </div>
                <div className="bg-[#1e2d42] border border-[#243247] p-5">
                  <p className="text-xs text-neutral-400 mb-1">Masaüstü / Mobil</p>
                  <p className="font-display text-3xl font-extrabold tabular-nums text-white">
                    {desktopCount} / {mobileCount}
                  </p>
                </div>
                <div className="bg-[#1e2d42] border border-[#243247] p-5">
                  <p className="text-xs text-neutral-400 mb-1">Benzersiz IP</p>
                  <p className="font-display text-4xl font-extrabold tabular-nums text-white">
                    {uniqueIpSet.size}
                  </p>
                </div>
                <div className="bg-[#1e2d42] border border-[#243247] p-5">
                  <p className="text-xs text-neutral-400 mb-1">Engellenen İstek</p>
                  <p className="font-display text-4xl font-extrabold tabular-nums text-[#f59e0b]">
                    {serverAnalytics?.blockedAttempts || 0}
                  </p>
                </div>
              </div>

              <div className="bg-[#1e2d42] border border-[#243247] p-6">
                <h2 className="font-display text-2xl font-bold mb-4">
                  Son 7 Günlük Ziyaret Dağılımı
                </h2>
                <VisitorChart data={dailySeries} />
              </div>

              <div className="bg-[#1e2d42] border border-[#243247] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#243247] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">Son Ziyaret Kayıtları</h2>
                  <p className="text-xs text-neutral-400">
                    Canlı güncellenir · Her ziyaretçiyi tek tıkla engelleyebilir veya engelini kaldırabilirsiniz.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#162030] border-b border-[#243247] text-neutral-400">
                        <th className="py-3 px-4">IP Adresi</th>
                        <th className="py-3 px-4">Konum / Sağlayıcı</th>
                        <th className="py-3 px-4">Tarayıcı / Sistem / Ekran</th>
                        <th className="py-3 px-4">Sayfa / Kaynak</th>
                        <th className="py-3 px-4 text-right">Tarih</th>
                        <th className="py-3 px-4 text-right">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#243247]/80 tabular-nums">
                      {recentLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-neutral-400">
                            Henüz ziyaretçi kaydı bulunmuyor.
                          </td>
                        </tr>
                      ) : (
                        recentLogs.map((log, i) => {
                          const normalizedIp = (log.ip || '').trim().toLowerCase();
                          const blockedRule =
                            normalizedIp && normalizedIp !== 'unknown'
                              ? blockedByIpMap.get(normalizedIp)
                              : undefined;
                          const canBlock =
                            Boolean(normalizedIp) &&
                            normalizedIp !== 'unknown' &&
                            isValidIpRuleClient(log.ip);
                          const deviceLabel = log.deviceType === 'mobile' ? 'Mobil' : 'Masaüstü';
                          const techLine = [
                            log.browser || '',
                            log.os || '',
                            deviceLabel,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          const screenLangLine = [
                            log.screenSize || '',
                            log.language || '',
                            log.timezone || '',
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                            <tr key={`${log.ip}-${log.timestamp}-${i}`} className="align-top">
                              <td className="py-3 px-4 font-mono text-[#f59e0b] whitespace-nowrap">
                                {log.ip || 'unknown'}
                              </td>
                              <td className="py-3 px-4 text-neutral-200 min-w-[160px]">
                                <div>{log.location || 'Belirlenemedi'}</div>
                                {log.isp && (
                                  <div className="text-[11px] text-neutral-400 mt-0.5">
                                    {log.isp}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-neutral-200 min-w-[180px]">
                                <div>{techLine}</div>
                                {screenLangLine && (
                                  <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                                    {screenLangLine}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-neutral-200">
                                <div className="font-mono text-neutral-200">{log.path}</div>
                                <div className="text-[11px] text-neutral-400 mt-0.5">
                                  {log.referrer || 'Doğrudan'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right text-neutral-400 font-mono whitespace-nowrap">
                                {new Date(log.timestamp).toLocaleString('tr-TR')}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {!canBlock ? (
                                  <span className="text-neutral-500">—</span>
                                ) : blockedRule ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="px-2 py-1 text-[11px] font-semibold bg-red-950/70 border border-red-800/80 text-red-200">
                                      Engelli
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleUnblockIp(blockedRule)}
                                      className="px-2 py-1 border border-[#314561] text-[11px] font-semibold text-neutral-200 hover:border-[#f59e0b] hover:text-[#f59e0b] disabled:opacity-50 cursor-pointer"
                                    >
                                      Kaldır
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleBlockIp(
                                        log.ip,
                                        `Ziyaretçi istatistiklerinden engellendi (${log.path})`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#314561] text-[11px] font-semibold text-neutral-200 hover:border-red-600 hover:bg-red-950/60 hover:text-red-100 disabled:opacity-50 cursor-pointer"
                                  >
                                    <Ban className="w-3 h-3" />
                                    Engelle
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 8. IP Adresi Engelleme */}
          {section === 'security' && (
            <div className="space-y-6">
              <div className="bg-[#1e2d42] border border-[#243247] p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <h2 className="font-display text-2xl font-bold">Yeni IP Kuralı Ekle</h2>
                  {adminIp && (
                    <p className="text-xs font-mono text-neutral-400 tabular-nums">
                      Aktif yönetici IP: <span className="text-white">{adminIp}</span>
                    </p>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleBlockIp(newBlockIp, newBlockReason);
                  }}
                  className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
                >
                  <div className="md:col-span-4">
                    <label className={labelClass}>IP Adresi veya CIDR *</label>
                    <input
                      required
                      placeholder="Örn. 185.44.12.9 veya 10.0.0.0/24"
                      className={`${inputClass} font-mono`}
                      value={newBlockIp}
                      onChange={(e) => setNewBlockIp(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-6">
                    <label className={labelClass}>Engelleme Nedeni</label>
                    <input
                      placeholder="Şüpheli trafik, spam mesaj vb."
                      className={inputClass}
                      value={newBlockReason}
                      onChange={(e) => setNewBlockReason(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-[42px] bg-[#f59e0b] text-[#1a2535] text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#d97706] cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                      Engelle
                    </button>
                  </div>
                </form>
                <p className="text-xs text-neutral-400 mt-4 leading-relaxed">
                  Engellenen IP adresleri Firestore veritabanına kaydedilir ve sunucu tarafındaki
                  güvenlik katmanı tarafından HTTP 403 yanıtıyla anında reddedilir.
                </p>
              </div>

              <div className="bg-[#1e2d42] border border-[#243247] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#243247] flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold">Engellenen IP Adresleri</h2>
                  <span className="font-mono text-xs text-[#f59e0b] tabular-nums">
                    {blockedIps.length} aktif kural
                  </span>
                </div>
                {blockedIps.length === 0 ? (
                  <div className="p-10 text-center text-sm text-neutral-400">
                    Şu anda engellenmiş IP adresi bulunmuyor.
                  </div>
                ) : (
                  <div className="divide-y divide-[#243247]">
                    {blockedIps.map((item) => (
                      <div
                        key={item.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono text-sm font-bold text-[#f59e0b] tabular-nums">
                            {item.ip}
                          </p>
                          <p className="text-xs text-neutral-300 mt-0.5">{item.reason}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUnblockIp(item)}
                          className="px-4 py-2 border border-[#314561] text-xs font-semibold text-white hover:border-[#f59e0b] hover:text-[#f59e0b] cursor-pointer shrink-0"
                        >
                          Engeli Kaldır
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
