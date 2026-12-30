import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_GALLERY,
  DEFAULT_MACHINES,
  DEFAULT_SERVICES,
  DEFAULT_SITE_CONTENT,
  DEFAULT_THEME,
} from '../data/defaultContent';
import {
  adminApiFetch,
  ApiUnavailableError,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  GalleryItem,
  MachineItem,
  ServiceItem,
  SiteContent,
} from '../types/site';
import { applyThemeCssVars } from '../utils/theme';
import {
  contactFormSchema,
  getTodayDateKey,
  MAX_MEDIA_URL_LENGTH,
  sanitizePlainText,
  sanitizeReferrerClient,
  summarizeBrowserAndOs,
  toSafeDocId,
} from '../utils/validation';

interface SiteDataContextValue {
  content: SiteContent;
  services: ServiceItem[];
  machines: MachineItem[];
  gallery: GalleryItem[];
  loading: boolean;
  hasFirestoreSeed: boolean;
  refreshPublicData: () => Promise<void>;
  saveSiteContent: (next: Omit<SiteContent, 'updatedAt'>) => Promise<void>;
  saveService: (item: Omit<ServiceItem, 'updatedAt'>) => Promise<void>;
  removeService: (id: string) => Promise<void>;
  saveMachine: (item: Omit<MachineItem, 'updatedAt'>) => Promise<void>;
  removeMachine: (id: string) => Promise<void>;
  saveGalleryItem: (item: Omit<GalleryItem, 'updatedAt'>) => Promise<void>;
  removeGalleryItem: (id: string) => Promise<void>;
  seedDefaultDatabase: () => Promise<void>;
  submitCustomerMessage: (payload: {
    senderName: string;
    phone: string;
    email: string;
    serviceType: string;
    message: string;
    kvkkAccepted: boolean;
    website?: string;
    deviceType: 'desktop' | 'mobile';
  }) => Promise<void>;
  syncBlockedIpsToServer: (
    rules: Array<{ ip: string; reason: string; blockedBy: string }>
  ) => Promise<void>;
}

const SiteDataContext = createContext<SiteDataContextValue | null>(null);

export function SiteDataProvider({ children }: { children: React.ReactNode }) {
  const [content, setContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [machines, setMachines] = useState<MachineItem[]>(DEFAULT_MACHINES);
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);
  const [loading, setLoading] = useState(true);
  const [hasFirestoreSeed, setHasFirestoreSeed] = useState(false);

  const refreshPublicData = useCallback(async () => {
    setLoading(true);
    try {
      const [contentSnap, servicesSnap, machinesSnap, gallerySnap] = await Promise.all([
        getDoc(doc(db, 'site_content', 'main')).catch(() => null),
        getDocs(collection(db, 'services')).catch(() => null),
        getDocs(collection(db, 'machines')).catch(() => null),
        getDocs(collection(db, 'gallery')).catch(() => null),
      ]);

      if (contentSnap && contentSnap.exists()) {
        setContent(contentSnap.data() as SiteContent);
        setHasFirestoreSeed(true);
      }

      if (servicesSnap && !servicesSnap.empty) {
        const list = servicesSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceItem, 'id'>) }))
          .sort((a, b) => a.order - b.order);
        setServices(list);
      }

      if (machinesSnap && !machinesSnap.empty) {
        const list = machinesSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MachineItem, 'id'>) }))
          .sort((a, b) => a.order - b.order);
        setMachines(list);
      }

      if (gallerySnap && !gallerySnap.empty) {
        const list = gallerySnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }))
          .sort((a, b) => a.order - b.order);
        setGallery(list);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    const unsubContent = onSnapshot(
      doc(db, 'site_content', 'main'),
      (snap) => {
        if (snap.exists()) {
          setContent(snap.data() as SiteContent);
          setHasFirestoreSeed(true);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    const unsubServices = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceItem, 'id'>) }))
            .sort((a, b) => a.order - b.order);
          setServices(list);
        }
      },
      () => {
        // Keep default services cleanly on transient error
      }
    );

    return () => {
      unsubContent();
      unsubServices();
    };
  }, []);

  // Apply live theme color overrides whenever Firestore content changes
  useEffect(() => {
    applyThemeCssVars({ ...DEFAULT_THEME, ...(content.theme || {}) });
  }, [content.theme]);

  // Track real page visit once per session/route change with accurate public IP & legal browser metadata
  useEffect(() => {
    const sessionKey = `del_visit_${window.location.pathname}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    const deviceType: 'desktop' | 'mobile' = window.innerWidth < 768 ? 'mobile' : 'desktop';
    const rawPath = window.location.pathname || '/';
    const safePath = sanitizePlainText(rawPath.startsWith('/') ? rawPath : '/', 160);
    const safeReferrer = sanitizeReferrerClient(document.referrer || '');
    const { browser, os } = summarizeBrowserAndOs(navigator.userAgent);
    const screenSize = sanitizePlainText(`${window.screen.width}x${window.screen.height}`, 40);
    const language = sanitizePlainText(navigator.language || 'tr-TR', 32);
    const timezone = sanitizePlainText(
      (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch {
          return '';
        }
      })(),
      80
    );

    const lookupPublicIpGeo = async (): Promise<{
      ip: string;
      location: string;
      isp: string;
    }> => {
      try {
        const res = await fetch('https://ipwho.is/', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            success?: boolean;
            ip?: string;
            city?: string;
            region?: string;
            country?: string;
            connection?: { isp?: string; org?: string };
          } | null;
          if (data && data.ip) {
            const locParts = [data.city, data.country].filter(Boolean);
            return {
              ip: sanitizePlainText(String(data.ip), 64),
              location: sanitizePlainText(locParts.join(', '), 120),
              isp: sanitizePlainText(
                String(data.connection?.isp || data.connection?.org || ''),
                120
              ),
            };
          }
        }
      } catch {
        // Fallback below
      }
      try {
        const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as { ip?: string } | null;
          if (data?.ip) {
            return {
              ip: sanitizePlainText(String(data.ip), 64),
              location: '',
              isp: '',
            };
          }
        }
      } catch {
        // Fallback below
      }
      return { ip: 'unknown', location: '', isp: '' };
    };

    const writeVisitorLog = async (meta: {
      ip: string;
      path: string;
      deviceType: 'desktop' | 'mobile';
      referrer: string;
      dateKey: string;
      browser?: string;
      os?: string;
      location?: string;
      isp?: string;
      screenSize?: string;
      language?: string;
      timezone?: string;
    }) => {
      const logId = `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const docPayload: Record<string, unknown> = {
        ip: sanitizePlainText(meta.ip || 'unknown', 64),
        path: sanitizePlainText(meta.path, 160),
        deviceType: meta.deviceType,
        referrer: sanitizePlainText(meta.referrer, 240),
        dateKey: meta.dateKey,
        browser: sanitizePlainText(meta.browser || browser, 60),
        os: sanitizePlainText(meta.os || os, 60),
        location: sanitizePlainText(meta.location || '', 120),
        isp: sanitizePlainText(meta.isp || '', 120),
        screenSize: sanitizePlainText(meta.screenSize || screenSize, 40),
        language: sanitizePlainText(meta.language || language, 32),
        timezone: sanitizePlainText(meta.timezone || timezone, 80),
        createdAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'visitor_logs', logId), docPayload);
      } catch {
        // Non-blocking audit log
      }
    };

    const isLoopbackIp = (ip: string) =>
      !ip || ip === 'unknown' || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.');

    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: safePath,
        referrer: document.referrer || '',
        deviceType,
        browser,
        os,
        screenSize,
        language,
        timezone,
      }),
    })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.toLowerCase().includes('application/json')) {
          const meta = (await res.json().catch(() => null)) as {
            ok?: boolean;
            ip?: string;
            path?: string;
            deviceType?: string;
            referrer?: string;
            dateKey?: string;
            browser?: string;
            os?: string;
          } | null;
          if (meta && meta.ok) {
            const serverIp = String(meta.ip || 'unknown');
            const geo = await lookupPublicIpGeo();
            await writeVisitorLog({
              ip: !isLoopbackIp(serverIp) ? serverIp : geo.ip !== 'unknown' ? geo.ip : serverIp,
              path: String(meta.path || safePath),
              deviceType: meta.deviceType === 'mobile' ? 'mobile' : 'desktop',
              referrer: String(meta.referrer || safeReferrer),
              dateKey: String(meta.dateKey || getTodayDateKey()),
              browser: String(meta.browser || browser),
              os: String(meta.os || os),
              location: geo.location,
              isp: geo.isp,
              screenSize,
              language,
              timezone,
            });
            return;
          }
        }
        // Static host fallback (GitHub Pages): resolve real public IP & geo legally
        if (res.status === 404 || res.status === 405 || !ct.toLowerCase().includes('application/json')) {
          const geo = await lookupPublicIpGeo();
          await writeVisitorLog({
            ip: geo.ip,
            path: safePath,
            deviceType,
            referrer: safeReferrer,
            dateKey: getTodayDateKey(),
            browser,
            os,
            location: geo.location,
            isp: geo.isp,
            screenSize,
            language,
            timezone,
          });
        }
      })
      .catch(async () => {
        const geo = await lookupPublicIpGeo();
        await writeVisitorLog({
          ip: geo.ip,
          path: safePath,
          deviceType,
          referrer: safeReferrer,
          dateKey: getTodayDateKey(),
          browser,
          os,
          location: geo.location,
          isp: geo.isp,
          screenSize,
          language,
          timezone,
        });
      });
  }, []);

  async function saveSiteContent(next: Omit<SiteContent, 'updatedAt'>) {
    const target = doc(db, 'site_content', 'main');
    const resolvedTheme = { ...DEFAULT_THEME, ...(next.theme || {}) };
    const payload = {
      heroTitle: sanitizePlainText(next.heroTitle, 120),
      heroSubtitle: sanitizePlainText(next.heroSubtitle, 400),
      heroCtaText: sanitizePlainText(next.heroCtaText, 50),
      heroBadge: sanitizePlainText(next.heroBadge || '', 80),
      heroImageUrl: sanitizePlainText(next.heroImageUrl || '', MAX_MEDIA_URL_LENGTH),
      theme: {
        bgPrimary: resolvedTheme.bgPrimary.trim(),
        bgSecondary: resolvedTheme.bgSecondary.trim(),
        bgDark: resolvedTheme.bgDark.trim(),
        accent: resolvedTheme.accent.trim(),
        accentHover: resolvedTheme.accentHover.trim(),
        textPrimary: resolvedTheme.textPrimary.trim(),
        borderColor: resolvedTheme.borderColor.trim(),
        callBg: resolvedTheme.callBg.trim(),
        whatsappBg: resolvedTheme.whatsappBg.trim(),
      },
      aboutTitle: sanitizePlainText(next.aboutTitle, 120),
      aboutBody: sanitizePlainText(next.aboutBody, 1500),
      visionText: sanitizePlainText(next.visionText || '', 600),
      companyFullName: sanitizePlainText(next.companyFullName, 200),
      email: sanitizePlainText(next.email, 120),
      secondaryEmail: sanitizePlainText(next.secondaryEmail || '', 120),
      address: sanitizePlainText(next.address || '', 300),
      workingHours: sanitizePlainText(next.workingHours || '', 120),
      regionCoverage: sanitizePlainText(next.regionCoverage || '', 120),
      statEquipmentCount: sanitizePlainText(next.statEquipmentCount || '', 20),
      statStaffCount: sanitizePlainText(next.statStaffCount || '', 20),
      statSafetyLabel: sanitizePlainText(next.statSafetyLabel || '', 60),
      contacts: next.contacts.slice(0, 8).map((c) => ({
        name: sanitizePlainText(c.name, 80),
        role: sanitizePlainText(c.role, 80),
        phone: sanitizePlainText(c.phone, 30),
      })),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(target, payload);
      setContent({ ...payload, updatedAt: new Date().toISOString() });
      applyThemeCssVars(payload.theme);
      setHasFirestoreSeed(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'site_content/main');
    }
  }

  async function saveService(item: Omit<ServiceItem, 'updatedAt'>) {
    const safeId = toSafeDocId(item.id || `svc_${Date.now()}`);
    const payload = {
      title: sanitizePlainText(item.title, 100),
      shortDesc: sanitizePlainText(item.shortDesc, 240),
      detail: sanitizePlainText(item.detail, 1000),
      scope: sanitizePlainText(item.scope, 160),
      imageUrl: sanitizePlainText(item.imageUrl, MAX_MEDIA_URL_LENGTH),
      order: Number(item.order) || 0,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'services', safeId), payload);
      setServices((prev) => {
        const next = prev.filter((s) => s.id !== safeId);
        next.push({ id: safeId, ...payload, updatedAt: new Date().toISOString() });
        return next.sort((a, b) => a.order - b.order);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `services/${safeId}`);
    }
  }

  async function removeService(id: string) {
    const safeId = toSafeDocId(id);
    try {
      await deleteDoc(doc(db, 'services', safeId));
      setServices((prev) => prev.filter((s) => s.id !== safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `services/${safeId}`);
    }
  }

  async function saveMachine(item: Omit<MachineItem, 'updatedAt'>) {
    const safeId = toSafeDocId(item.id || `mch_${Date.now()}`);
    const payload = {
      name: sanitizePlainText(item.name, 100),
      category: sanitizePlainText(item.category, 60),
      count: Math.max(1, Math.min(999, Math.round(Number(item.count) || 1))),
      powerSpec: sanitizePlainText(item.powerSpec, 80),
      weightSpec: sanitizePlainText(item.weightSpec, 80),
      status: item.status,
      description: sanitizePlainText(item.description, 400),
      imageUrl: sanitizePlainText(item.imageUrl, 500),
      order: Number(item.order) || 0,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'machines', safeId), payload);
      setMachines((prev) => {
        const next = prev.filter((m) => m.id !== safeId);
        next.push({ id: safeId, ...payload, updatedAt: new Date().toISOString() });
        return next.sort((a, b) => a.order - b.order);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `machines/${safeId}`);
    }
  }

  async function removeMachine(id: string) {
    const safeId = toSafeDocId(id);
    try {
      await deleteDoc(doc(db, 'machines', safeId));
      setMachines((prev) => prev.filter((m) => m.id !== safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `machines/${safeId}`);
    }
  }

  async function saveGalleryItem(item: Omit<GalleryItem, 'updatedAt'>) {
    const safeId = toSafeDocId(item.id || `gal_${Date.now()}`);
    const payload = {
      title: sanitizePlainText(item.title, 120),
      category: sanitizePlainText(item.category, 60),
      location: sanitizePlainText(item.location, 100),
      year: sanitizePlainText(item.year, 10),
      description: sanitizePlainText(item.description, 500),
      imageUrl: sanitizePlainText(item.imageUrl, 500),
      order: Number(item.order) || 0,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'gallery', safeId), payload);
      setGallery((prev) => {
        const next = prev.filter((g) => g.id !== safeId);
        next.push({ id: safeId, ...payload, updatedAt: new Date().toISOString() });
        return next.sort((a, b) => a.order - b.order);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `gallery/${safeId}`);
    }
  }

  async function removeGalleryItem(id: string) {
    const safeId = toSafeDocId(id);
    try {
      await deleteDoc(doc(db, 'gallery', safeId));
      setGallery((prev) => prev.filter((g) => g.id !== safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `gallery/${safeId}`);
    }
  }

  async function seedDefaultDatabase() {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'site_content', 'main'), {
        ...DEFAULT_SITE_CONTENT,
        updatedAt: serverTimestamp(),
      });
      for (const s of DEFAULT_SERVICES) {
        const { id, ...rest } = s;
        batch.set(doc(db, 'services', id), { ...rest, updatedAt: serverTimestamp() });
      }
      for (const m of DEFAULT_MACHINES) {
        const { id, ...rest } = m;
        batch.set(doc(db, 'machines', id), { ...rest, updatedAt: serverTimestamp() });
      }
      for (const g of DEFAULT_GALLERY) {
        const { id, ...rest } = g;
        batch.set(doc(db, 'gallery', id), { ...rest, updatedAt: serverTimestamp() });
      }
      await batch.commit();
      setHasFirestoreSeed(true);
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
    }
  }

  async function submitCustomerMessage(payload: {
    senderName: string;
    phone: string;
    email: string;
    serviceType: string;
    message: string;
    kvkkAccepted: boolean;
    website?: string;
    deviceType: 'desktop' | 'mobile';
  }) {
    if (!payload.kvkkAccepted) {
      throw new Error(
        "Teklif gönderebilmek için KVKK Aydınlatma Metni'ni okuduğunuzu ve onayladığınızı işaretleyiniz."
      );
    }

    let ipAddress = 'unknown';
    let resolvedDeviceType: 'desktop' | 'mobile' = payload.deviceType === 'mobile' ? 'mobile' : 'desktop';
    let sanitized: {
      senderName: string;
      phone: string;
      email: string;
      serviceType: string;
      message: string;
      kvkkAccepted: boolean;
    } | null = null;

    // Step 1: Prefer Express server-side validation, IP blocking & rate limiting when available
    let usedStaticFallback = false;
    try {
      const validateRes = await fetch('/api/contact/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const contentType = validateRes.headers.get('content-type') || '';

      if (
        validateRes.status === 404 ||
        validateRes.status === 405 ||
        !contentType.toLowerCase().includes('application/json')
      ) {
        usedStaticFallback = true;
      } else {
        const validated = (await validateRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          ipAddress?: string;
          deviceType?: 'desktop' | 'mobile';
          sanitized?: {
            senderName: string;
            phone: string;
            email: string;
            serviceType: string;
            message: string;
            kvkkAccepted?: boolean;
          };
        };

        if (!validateRes.ok || !validated.ok || !validated.sanitized) {
          throw new Error(
            validated.error || 'Mesajınız doğrulanamadı. Lütfen bilgileri kontrol ediniz.'
          );
        }

        ipAddress = sanitizePlainText(validated.ipAddress || 'unknown', 64);
        resolvedDeviceType = validated.deviceType === 'mobile' ? 'mobile' : 'desktop';
        sanitized = {
          ...validated.sanitized,
          kvkkAccepted: validated.sanitized.kvkkAccepted === true,
        };
      }
    } catch (error) {
      if (error instanceof TypeError) {
        usedStaticFallback = true;
      } else {
        throw error;
      }
    }

    // Step 1b: Static host fallback (GitHub Pages) — validate locally before Firestore rules check
    if (usedStaticFallback) {
      if (payload.website && payload.website.trim().length > 0) {
        throw new Error('Mesajınız doğrulanamadı.');
      }
      const cooldownKey = 'del_last_msg_ts';
      const lastSent = Number(sessionStorage.getItem(cooldownKey) || '0');
      if (Date.now() - lastSent < 15_000) {
        throw new Error('Çok sık mesaj gönderildi. Lütfen kısa bir süre sonra tekrar deneyiniz.');
      }
      const parsed = contactFormSchema.safeParse({
        senderName: payload.senderName,
        phone: payload.phone,
        email: payload.email,
        serviceType: payload.serviceType,
        message: payload.message,
        kvkkAccepted: payload.kvkkAccepted,
        website: payload.website || '',
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || 'Lütfen form alanlarını kontrol ediniz.');
      }
      ipAddress = 'static-host';
      sanitized = {
        senderName: sanitizePlainText(parsed.data.senderName, 100),
        phone: sanitizePlainText(parsed.data.phone, 30),
        email: sanitizePlainText(parsed.data.email, 120),
        serviceType: sanitizePlainText(parsed.data.serviceType || 'Genel', 100),
        message: sanitizePlainText(parsed.data.message, 2000),
        kvkkAccepted: parsed.data.kvkkAccepted,
      };
    }

    if (!sanitized) {
      throw new Error('Mesajınız doğrulanamadı. Lütfen bilgileri kontrol ediniz.');
    }

    // Step 2: Persist directly to Firestore messages collection
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      await setDoc(doc(db, 'messages', msgId), {
        senderName: sanitized.senderName,
        phone: sanitized.phone,
        email: sanitized.email,
        serviceType: sanitized.serviceType,
        message: sanitized.message,
        status: 'Yeni',
        ipAddress,
        deviceType: resolvedDeviceType,
        kvkkAccepted: true,
        createdAt: serverTimestamp(),
      });
      if (usedStaticFallback) {
        sessionStorage.setItem('del_last_msg_ts', String(Date.now()));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
    }
  }

  async function syncBlockedIpsToServer(
    rules: Array<{ ip: string; reason: string; blockedBy: string }>
  ) {
    try {
      await adminApiFetch('/api/admin/blocked-ips/sync', {
        method: 'POST',
        body: JSON.stringify({ rules }),
      });
    } catch (error) {
      if (error instanceof ApiUnavailableError) {
        return;
      }
      throw error;
    }
  }

  // Keep unused imports clean (getDocs/orderBy/limit/updateDoc available for admin dashboard directly)
  void orderBy;
  void limit;
  void updateDoc;

  return (
    <SiteDataContext.Provider
      value={{
        content,
        services,
        machines,
        gallery,
        loading,
        hasFirestoreSeed,
        refreshPublicData,
        saveSiteContent,
        saveService,
        removeService,
        saveMachine,
        removeMachine,
        saveGalleryItem,
        removeGalleryItem,
        seedDefaultDatabase,
        submitCustomerMessage,
        syncBlockedIpsToServer,
      }}
    >
      {children}
    </SiteDataContext.Provider>
  );
}

export function useSiteData(): SiteDataContextValue {
  const ctx = useContext(SiteDataContext);
  if (!ctx) throw new Error('useSiteData must be used inside SiteDataProvider');
  return ctx;
}
