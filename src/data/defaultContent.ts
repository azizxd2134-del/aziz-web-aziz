import type { GalleryItem, MachineItem, ServiceItem, SiteContent, SiteTheme } from '../types/site';

// Exact assets downloaded from https://delharifyat.com
export const ORIG_LOGO = '/src/assets/images/orig/logo.png';
export const HERO_IMAGE = '/src/assets/images/orig/hero_pexels.jpg';
export const INFRASTRUCTURE_IMAGE = '/src/assets/images/orig/galeri1.jpg';
export const ENERGY_IMAGE = '/src/assets/images/orig/svc2_energy.jpg';
export const FOUNDATION_IMAGE = '/src/assets/images/orig/svc3_foundation.jpg';
export const DEMOLITION_IMAGE = '/src/assets/images/orig/svc4_demo.jpg';
export const FLEET_IMAGE = '/src/assets/images/orig/galeri10.jpg';

export const WHATSAPP_NUMBER = '905300479535';
export const CALL_PHONE = '05324466921';
export const SMS_TARGET_PHONE = '05300479535';
export const MAPS_URL = 'https://maps.app.goo.gl/46n8AyoLttpR5K5Q9';

export const DEFAULT_THEME: SiteTheme = {
  bgPrimary: '#1a2535',
  bgSecondary: '#1e2d42',
  bgDark: '#162030',
  accent: '#f59e0b',
  accentHover: '#fbbf24',
  textPrimary: '#eef2f7',
  borderColor: '#243247',
  callBg: '#f59e0b',
  whatsappBg: '#25d366',
};

export const THEME_PRESETS: Array<{ id: string; name: string; theme: SiteTheme }> = [
  {
    id: 'classic-navy',
    name: 'Lacivert / Sarı (Orijinal)',
    theme: DEFAULT_THEME,
  },
  {
    id: 'black-yellow',
    name: 'Siyah / Sarı',
    theme: {
      bgPrimary: '#0d0d0d',
      bgSecondary: '#171717',
      bgDark: '#050505',
      accent: '#facc15',
      accentHover: '#fde047',
      textPrimary: '#ffffff',
      borderColor: '#2a2a2a',
      callBg: '#facc15',
      whatsappBg: '#25d366',
    },
  },
  {
    id: 'graphite-orange',
    name: 'Antrasit / Turuncu',
    theme: {
      bgPrimary: '#18181b',
      bgSecondary: '#27272a',
      bgDark: '#09090b',
      accent: '#f97316',
      accentHover: '#fb923c',
      textPrimary: '#fafafa',
      borderColor: '#3f3f46',
      callBg: '#f97316',
      whatsappBg: '#22c55e',
    },
  },
  {
    id: 'forest-gold',
    name: 'Koyu Yeşil / Altın',
    theme: {
      bgPrimary: '#10211c',
      bgSecondary: '#162e27',
      bgDark: '#0a1613',
      accent: '#eab308',
      accentHover: '#facc15',
      textPrimary: '#f1f5f3',
      borderColor: '#214037',
      callBg: '#eab308',
      whatsappBg: '#25d366',
    },
  },
];

export const DEFAULT_SITE_CONTENT: SiteContent = {
  heroBadge: 'Kurumsal Hafriyat Çözümleri',
  heroTitle: 'Güçlü Yapıların Görünmez Gücü.',
  heroSubtitle:
    'Güçlü yapıların ardındaki görünmez güç. İnşaat, enerji ve altyapı sektöründe "sıfır hata" prensibiyle çalışıyoruz.',
  heroCtaText: 'Bize Ulaşın',
  heroImageUrl: HERO_IMAGE,
  theme: DEFAULT_THEME,
  aboutTitle: 'Sıfır Hata Prensibiyle Şekillenen Gelecek.',
  aboutBody:
    'Del Hafriyat olarak, modern makine parkurumuz ve uzman teknik kadromuzla inşaat, enerji ve altyapı sektöründe kusursuzluk vizyonuyla hareket ediyoruz.\n\nAltyapı ve çevre düzenlemesi kapsamında arıtma tesisleri, kanalizasyon, içme suyu ve drenaj hatları açımı yaparken; enerji iletim hatları ve OSB projelerinde trafo merkezi temelleri ve pilon ayakları için hassas kazı işlemlerini gerçekleştiriyoruz.\n\nKamu binaları ve karakollar gibi yapıların kontrollü yıkımı ile enkaz kaldırma süreçlerini yönetiyor ve şehir hastaneleri, toplu konutlar ve fabrikalar için büyük ölçekli temel kazısı operasyonlarını profesyonelce tamamlıyoruz.',
  visionText:
    'Zemin ne kadar zorlu olursa olsun, deneyimimiz ve gücümüzle projelerinizi güvenle inşa etmeniz için zemin hazırlıyoruz.',
  companyFullName:
    'Del Hafriyat İnşaat Tarım Nakliye Turizm Gıda İthalat İhracat Sanayi ve Ticaret Ltd. Şti.',
  email: 'azizxd2134@gmail.com',
  secondaryEmail: 'info@delhafriyat.com.tr',
  address: 'İşletme Konumu İçin Dokun',
  workingHours: 'Tüm Türkiye genelinde aktif operasyon kapasitesi.',
  regionCoverage: 'Tüm Türkiye',
  statEquipmentCount: '30+',
  statStaffCount: '45+',
  statSafetyLabel: '20+ Yıl · 100+ Proje',
  contacts: [
    { name: 'Hatip DEL', role: 'Proje Yönetimi', phone: '0532 446 69 21' },
    { name: 'Cihan DEL', role: 'Operasyon Yönetimi', phone: '0506 144 75 17' },
    { name: 'KASIM DEL', role: 'DANIŞMAN', phone: '0507 053 50 47' },
    { name: 'SALİH DEL', role: 'MÜDÜR', phone: '0531 351 42 51' },
  ],
};

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'svc_infrastructure',
    title: 'Altyapı ve Çevre Düzenlemesi',
    shortDesc: 'Arıtma tesisleri, kanalizasyon, içme suyu ve drenaj hatları açımı.',
    detail: 'Arıtma tesisleri, kanalizasyon, içme suyu ve drenaj hatları açımı.',
    scope: 'Altyapı · Kanalizasyon · İçme Suyu',
    imageUrl: INFRASTRUCTURE_IMAGE,
    order: 1,
  },
  {
    id: 'svc_energy',
    title: 'Enerji İletim Hatları & OSB',
    shortDesc: 'Trafo merkezi temelleri ve pilon ayakları için hassas kazı işlemleri.',
    detail: 'Trafo merkezi temelleri ve pilon ayakları için hassas kazı işlemleri.',
    scope: 'Enerji · OSB · Trafo Merkezi',
    imageUrl: ENERGY_IMAGE,
    order: 2,
  },
  {
    id: 'svc_foundation',
    title: 'Büyük Ölçekli Temel Kazısı',
    shortDesc: 'Şehir hastaneleri, toplu konutlar ve fabrikalar için büyük kazı operasyonları.',
    detail: 'Şehir hastaneleri, toplu konutlar ve fabrikalar için büyük kazı operasyonları.',
    scope: 'Hastane · Toplu Konut · Fabrika',
    imageUrl: FOUNDATION_IMAGE,
    order: 3,
  },
  {
    id: 'svc_demolition',
    title: 'Kontrollü Yıkım Yönetimi',
    shortDesc: 'Kamu binaları ve karakolların kontrollü yıkımı ve enkaz kaldırma süreçleri.',
    detail: 'Kamu binaları ve karakolların kontrollü yıkımı ve enkaz kaldırma süreçleri.',
    scope: 'Kontrollü Yıkım · Enkaz Kaldırma',
    imageUrl: DEMOLITION_IMAGE,
    order: 4,
  },
];

export const DEFAULT_MACHINES: MachineItem[] = [];

export const DEFAULT_GALLERY: GalleryItem[] = [];
