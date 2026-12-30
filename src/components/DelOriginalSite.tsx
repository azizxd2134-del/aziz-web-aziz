import { useEffect, useState, type FormEvent } from 'react';
import {
  CALL_PHONE,
  HERO_IMAGE,
  MAPS_URL,
  SMS_TARGET_PHONE,
  WHATSAPP_NUMBER,
} from '../data/defaultContent';
import { useSiteData } from '../contexts/SiteDataContext';
import { toPhoneHref } from '../utils/validation';
import { KvkkModal } from './KvkkModal';
import { SafeImage } from './SafeImage';

interface DelOriginalSiteProps {
  onNavigateAdmin: () => void;
}

const FEATURES = [
  {
    title: 'Sıfır Hata Prensibi',
    desc: 'Riskli projelerde milimetrik hassasiyetle operasyon yönetimi.',
  },
  {
    title: 'Güvenlik Önceliği',
    desc: 'Uluslararası standartlarda iş ve saha güvenliği protokolleri.',
  },
  {
    title: 'Uzman Teknik Kadro',
    desc: 'Sektörün en deneyimli ve sertifikalı operatörleri.',
  },
  {
    title: 'Güncel Ekipman Gücü',
    desc: 'Zorlu zeminlere uygun, yüksek teknolojili güncel ekipmanlar.',
  },
];

export function DelOriginalSite({ onNavigateAdmin }: DelOriginalSiteProps) {
  const { content, services, submitCustomerMessage } = useSiteData();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [heroOffset, setHeroOffset] = useState(0);

  // Contact form matching original delharifyat.com + real Firestore persistence
  const [adSoyad, setAdSoyad] = useState('');
  const [telefon, setTelefon] = useState('');
  const [firmaAdi, setFirmaAdi] = useState('');
  const [mesaj, setMesaj] = useState('');
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [kvkkModalOpen, setKvkkModalOpen] = useState(false);
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastSmsUrl, setLastSmsUrl] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 50);
      if (y < window.innerHeight) {
        setHeroOffset(y * 0.25);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Original IntersectionObserver reveal behavior
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.del-reveal'));
    if (els.length === 0) return;

    const showVisible = () => {
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 40) {
          el.classList.add('visible');
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1 }
    );

    for (const el of els) observer.observe(el);
    showVisible();
    window.addEventListener('load', showVisible);

    return () => {
      observer.disconnect();
      window.removeEventListener('load', showVisible);
    };
  }, [services.length]);

  const aboutParagraphs = content.aboutBody
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!kvkkAccepted) {
      setFormError(
        "Teklif gönderebilmek için KVKK Aydınlatma Metni'ni okuduğunuzu ve onayladığınızı işaretleyiniz."
      );
      return;
    }

    setSubmitting(true);

    const smsText =
      `Del Hafriyat Web Formu\n` +
      `Ad Soyad: ${adSoyad.trim()}\n` +
      `Müşteri Tel: ${telefon.trim()}\n` +
      `Firma: ${firmaAdi.trim() || '-'}\n` +
      `Mesaj: ${mesaj.trim()}`;
    const smsHref = `sms:${SMS_TARGET_PHONE}?body=${encodeURIComponent(smsText)}`;

    try {
      await submitCustomerMessage({
        senderName: adSoyad.trim(),
        phone: telefon.trim(),
        email: '',
        serviceType: firmaAdi.trim() || 'Genel İletişim',
        message: mesaj.trim(),
        kvkkAccepted: true,
        website,
        deviceType: window.innerWidth < 768 ? 'mobile' : 'desktop',
      });
      setLastSmsUrl(smsHref);
      setSubmitted(true);
      setAdSoyad('');
      setTelefon('');
      setFirmaAdi('');
      setMesaj('');
      setKvkkAccepted(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Mesajınız gönderilemedi. Lütfen bilgileri kontrol ediniz.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--del-bg-primary)] text-[var(--del-text)] font-sans overflow-x-hidden">
      {/* ===== FLOATING CALL & WHATSAPP BUTTONS (EXACT ORIGINAL) ===== */}
      <a
        href={`tel:${CALL_PHONE}`}
        aria-label="Hemen ara"
        className="fixed bottom-[105px] right-5 md:right-7 z-[9999] w-[60px] h-[60px] rounded-full bg-[var(--del-call-bg)] flex items-center justify-center del-call-pulse transition-transform hover:scale-110"
      >
        <svg viewBox="0 0 24 24" className="w-7 h-7 fill-[var(--del-bg-primary)]">
          <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 0 0-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
        </svg>
      </a>

      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp ile iletişime geç"
        className="fixed bottom-7 right-5 md:right-7 z-[9999] w-[60px] h-[60px] rounded-full bg-[var(--del-wa-bg)] flex items-center justify-center del-wa-pulse transition-transform hover:scale-110"
      >
        <svg viewBox="0 0 32 32" className="w-8 h-8 fill-white">
          <path d="M16.003 2.667C8.636 2.667 2.667 8.636 2.667 16c0 2.366.636 4.583 1.745 6.497L2.667 29.333l6.99-1.722A13.277 13.277 0 0016.003 29.333C23.37 29.333 29.333 23.364 29.333 16S23.37 2.667 16.003 2.667zm0 24.267a11.02 11.02 0 01-5.637-1.549l-.404-.24-4.148 1.02 1.05-3.986-.263-.41A10.986 10.986 0 015.001 16C5.001 9.925 9.929 5 16.003 5S27 9.925 27 16 22.075 26.934 16.003 26.934zm6.02-8.23c-.328-.165-1.944-.959-2.246-1.068-.302-.11-.521-.165-.74.165-.22.328-.85 1.068-1.042 1.288-.192.22-.384.247-.712.082-.328-.165-1.386-.511-2.64-1.63-.976-.87-1.635-1.944-1.826-2.272-.192-.328-.02-.505.144-.668.148-.147.328-.384.493-.576.165-.192.22-.328.33-.548.11-.22.055-.41-.027-.576-.083-.165-.74-1.784-1.014-2.443-.267-.64-.539-.553-.74-.564-.192-.01-.41-.012-.63-.012s-.575.082-.877.41c-.302.328-1.15 1.123-1.15 2.74s1.178 3.178 1.342 3.397c.165.22 2.318 3.539 5.616 4.962.785.339 1.397.541 1.875.693.788.25 1.505.215 2.072.13.632-.094 1.944-.795 2.218-1.563.274-.767.274-1.425.192-1.563-.082-.137-.302-.22-.63-.384z" />
        </svg>
      </a>

      {/* ===== NAVBAR ===== */}
      <nav
        className={`fixed top-0 left-0 right-0 z-[1000] transition-all duration-500 border-b ${
          scrolled || menuOpen
            ? 'bg-[color-mix(in_srgb,var(--del-bg-primary)_97%,transparent)] backdrop-blur-md border-[var(--del-text)]/10 py-4'
            : 'bg-transparent border-transparent py-6'
        }`}
      >
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12 flex items-center justify-between">
          <a href="#hero" className="flex flex-col leading-none">
            <span className="font-serif text-[1.5rem] font-semibold tracking-[0.05em] text-[var(--del-text)]">
              Del
            </span>
            <span className="font-sans text-[0.6rem] uppercase tracking-[0.35em] text-[var(--del-accent)] mt-0.5">
              Hafriyat
            </span>
          </a>

          <ul className="hidden min-[901px]:flex items-center gap-10 list-none">
            {[
              { href: '#hakkimizda', label: 'Hakkımızda' },
              { href: '#hizmetler', label: 'Hizmetler' },
              { href: '#ozellikler', label: 'Özellikler' },
              { href: '#iletisim', label: 'İletişim' },
            ].map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="text-[0.875rem] font-medium tracking-[0.04em] text-[var(--del-text)]/60 hover:text-[var(--del-accent)] transition-colors"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>

          <a
            href="#iletisim"
            className="hidden min-[901px]:inline-flex items-center gap-2 text-[0.8rem] font-semibold uppercase tracking-[0.12em] text-[var(--del-text)] border-b border-[var(--del-text)] pb-0.5 hover:text-[var(--del-accent)] hover:border-[var(--del-accent)] transition-colors"
          >
            {content.heroCtaText || 'Bize Ulaşın'}
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </a>

          <button
            type="button"
            aria-label="Menüyü aç/kapat"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex min-[901px]:hidden flex-col gap-[5px] cursor-pointer p-1"
          >
            <span
              className={`block w-6 h-[2px] bg-[var(--del-text)] rounded transition-transform ${
                menuOpen ? 'translate-y-[7px] rotate-45' : ''
              }`}
            />
            <span
              className={`block w-6 h-[2px] bg-[var(--del-text)] rounded transition-opacity ${
                menuOpen ? 'opacity-0' : ''
              }`}
            />
            <span
              className={`block w-6 h-[2px] bg-[var(--del-text)] rounded transition-transform ${
                menuOpen ? '-translate-y-[7px] -rotate-45' : ''
              }`}
            />
          </button>
        </div>

        {/* Mobile menu drawer */}
        {menuOpen && (
          <div className="min-[901px]:hidden bg-[var(--del-bg-dark)] border-t border-[var(--del-text)]/10 mt-4 px-6 py-5 flex flex-col gap-4">
            {[
              { href: '#hakkimizda', label: 'Hakkımızda' },
              { href: '#hizmetler', label: 'Hizmetler' },
              { href: '#ozellikler', label: 'Özellikler' },
              { href: '#iletisim', label: 'İletişim' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="text-base font-medium text-[var(--del-text)]/80 hover:text-[var(--del-accent)] transition-colors py-1"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </nav>

      {/* ===== HERO ===== */}
      <section id="hero" className="relative h-[100dvh] min-h-[600px] overflow-hidden bg-[var(--del-bg-dark)]">
        <div
          className="absolute inset-0 bg-cover opacity-55 will-change-transform"
          style={{
            backgroundImage: `url('${content.heroImageUrl || HERO_IMAGE}')`,
            backgroundPosition: 'center 40%',
            transform: `translateY(${heroOffset}px)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, color-mix(in srgb, var(--del-bg-primary) 95%, transparent) 0%, color-mix(in srgb, var(--del-bg-primary) 30%, transparent) 60%, color-mix(in srgb, var(--del-bg-primary) 40%, transparent) 100%)',
          }}
        />
        <div className="relative z-10 h-full w-full max-w-[1280px] mx-auto px-6 md:px-12 flex flex-col justify-end pb-32">
          <div>
            <div className="del-reveal visible flex items-center gap-4 mb-6">
              <div className="w-12 h-px bg-[var(--del-accent)]" />
              <span className="text-[0.75rem] uppercase tracking-[0.22em] text-[var(--del-text)] font-medium">
                {content.heroBadge || 'Kurumsal Hafriyat Çözümleri'}
              </span>
            </div>

            <h1 className="del-reveal visible del-reveal-d1 font-serif font-normal text-[clamp(3rem,8vw,6rem)] leading-[1.05] text-[var(--del-text)] mb-8 max-w-[900px]">
              Güçlü Yapıların <br />
              <em className="italic text-[var(--del-accent)]">Görünmez</em> Gücü.
            </h1>

            <div className="del-reveal visible del-reveal-d2 flex items-center gap-10 flex-wrap">
              <a
                href="#hakkimizda"
                aria-label="Aşağı kaydır"
                className="w-14 h-14 rounded-full border border-[var(--del-text)]/30 flex items-center justify-center text-[var(--del-text)] shrink-0 transition-colors duration-300 hover:bg-[var(--del-text)] hover:text-[var(--del-bg-primary)]"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none stroke-current" strokeWidth="2">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ===== ABOUT ===== */}
      <section id="hakkimizda" className="py-32 pb-40 bg-[var(--del-bg-primary)]">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 min-[901px]:grid-cols-12 gap-16">
            <div className="min-[901px]:col-span-5">
              <div className="del-reveal flex items-center gap-4 mb-8">
                <em className="font-serif italic text-[var(--del-accent)] text-[1.1rem]">01.</em>
                <span className="text-[0.75rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 font-medium">
                  Hakkımızda
                </span>
              </div>
              <h2 className="del-reveal del-reveal-d1 font-serif font-normal text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.1] text-[var(--del-text)]">
                Sıfır Hata
                <br />
                Prensibiyle
                <br />
                Şekillenen
                <br />
                <em className="italic text-[var(--del-accent)]">Gelecek.</em>
              </h2>
            </div>

            <div className="min-[901px]:col-span-7">
              {aboutParagraphs.map((para, i) => (
                <p
                  key={i}
                  className={`del-reveal ${
                    i === 1 ? 'del-reveal-d1' : i >= 2 ? 'del-reveal-d2' : ''
                  } mb-5 leading-[1.8] ${
                    i === 0
                      ? 'text-[1.25rem] text-[var(--del-text)] font-normal'
                      : 'text-[1rem] text-[var(--del-text)]/60 font-light'
                  }`}
                >
                  {para}
                </p>
              ))}

              <div className="grid grid-cols-2 min-[901px]:grid-cols-4 gap-8 mt-12 pt-12 border-t border-[var(--del-text)]/10">
                <div className="del-reveal">
                  <div className="font-serif text-[2.5rem] text-[var(--del-text)] mb-1.5 tabular-nums">
                    20+
                  </div>
                  <div className="text-[0.7rem] uppercase tracking-[0.15em] text-[var(--del-text)]/40">
                    Yıllık Tecrübe
                  </div>
                </div>
                <div className="del-reveal del-reveal-d1">
                  <div className="font-serif text-[2.5rem] text-[var(--del-text)] mb-1.5 tabular-nums">
                    100+
                  </div>
                  <div className="text-[0.7rem] uppercase tracking-[0.15em] text-[var(--del-text)]/40">
                    Tamamlanan Proje
                  </div>
                </div>
                <div className="del-reveal del-reveal-d2">
                  <div className="font-serif text-[2.5rem] text-[var(--del-text)] mb-1.5 tabular-nums">
                    {content.statStaffCount || '45+'}
                  </div>
                  <div className="text-[0.7rem] uppercase tracking-[0.15em] text-[var(--del-text)]/40">
                    Uzman Kadro
                  </div>
                </div>
                <div className="del-reveal del-reveal-d3">
                  <div className="font-serif text-[2.5rem] text-[var(--del-text)] mb-1.5 tabular-nums">
                    {content.statEquipmentCount || '30+'}
                  </div>
                  <div className="text-[0.7rem] uppercase tracking-[0.15em] text-[var(--del-text)]/40">
                    Modern Ekipman
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== SERVICES ===== */}
      <section id="hizmetler" className="py-32 bg-[var(--del-bg-secondary)]">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12">
          <div className="del-reveal mb-20">
            <div className="flex items-center gap-4 mb-8">
              <em className="font-serif italic text-[var(--del-accent)] text-[1.1rem]">02.</em>
              <span className="text-[0.75rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 font-medium">
                Uzmanlık Alanlarımız
              </span>
            </div>
            <h2 className="font-serif font-normal text-[clamp(2rem,4vw,3rem)] text-[var(--del-text)] max-w-[600px] leading-[1.15]">
              Her projede <em className="italic text-[var(--del-accent)]">hassasiyet</em>, her zeminde
              ustalık.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-12 md:gap-y-16">
            {services.map((svc, idx) => (
              <div
                key={svc.id}
                className={`del-reveal group flex flex-col ${
                  idx % 2 === 1 ? 'md:mt-24' : ''
                } ${idx === 1 ? 'del-reveal-d2' : idx === 2 ? 'del-reveal-d1' : idx === 3 ? 'del-reveal-d3' : ''}`}
              >
                <div className="relative aspect-[4/5] overflow-hidden mb-8 bg-[var(--del-bg-dark)]">
                  <SafeImage
                    src={svc.imageUrl}
                    alt={svc.title}
                    className={`w-full h-full object-cover transition-transform duration-[1000ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 ${
                      idx === 0 || idx === 2 ? 'object-top' : 'object-center'
                    }`}
                  />
                </div>
                <div className="flex gap-6">
                  <span className="font-serif italic text-[var(--del-accent)]/70 text-[1.4rem] pt-1 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <div>
                    <h3 className="font-serif font-normal text-[1.4rem] text-[var(--del-text)] mb-3 leading-[1.2] transition-colors group-hover:text-[var(--del-accent)]">
                      {svc.title}
                    </h3>
                    <p className="text-[0.95rem] font-light leading-[1.7] text-[var(--del-text)]/60">
                      {svc.shortDesc}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== FEATURES ===== */}
      <section id="ozellikler" className="py-32 bg-[var(--del-bg-dark)]">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 min-[901px]:grid-cols-2 gap-16 items-center">
            <div className="del-reveal">
              <h2 className="font-serif font-normal text-[clamp(2.2rem,4vw,3.5rem)] leading-[1.1] text-[var(--del-text)] mb-6">
                Kusursuzluk <br />
                bir <em className="italic text-[var(--del-accent)]">standarttır.</em>
              </h2>
              <p className="text-[1.05rem] font-light leading-[1.8] text-[var(--del-text)]/60 max-w-[380px]">
                {content.visionText ||
                  'Zemin ne kadar zorlu olursa olsun, deneyimimiz ve gücümüzle projelerinizi güvenle inşa etmeniz için zemin hazırlıyoruz.'}
              </p>
            </div>

            <div className="grid grid-cols-1 min-[901px]:grid-cols-2 gap-x-10 gap-y-8">
              {FEATURES.map((feat, i) => (
                <div
                  key={feat.title}
                  className={`del-reveal del-reveal-d${i + 1} border-l-2 border-[var(--del-accent)]/30 pl-6`}
                >
                  <h4 className="font-serif font-normal text-[1.05rem] text-[var(--del-text)] mb-2">
                    {feat.title}
                  </h4>
                  <p className="text-[0.825rem] font-light leading-[1.6] text-[var(--del-text)]/60">
                    {feat.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== CONTACT ===== */}
      <section id="iletisim" className="py-32 bg-[var(--del-bg-primary)]">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12">
          <div className="del-reveal text-center mb-20">
            <div className="flex items-center justify-center gap-4 mb-8">
              <em className="font-serif italic text-[var(--del-accent)] text-[1.1rem]">03.</em>
              <span className="text-[0.75rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 font-medium">
                İletişim
              </span>
            </div>
            <h2 className="font-serif font-normal text-[clamp(2rem,4vw,3.5rem)] text-[var(--del-text)] leading-[1.1]">
              Projeniz için <em className="italic text-[var(--del-accent)]">değerlendirme</em> yapalım.
            </h2>
          </div>

          <div className="grid grid-cols-1 min-[901px]:grid-cols-12 gap-16 max-w-[1000px] mx-auto">
            <div className="min-[901px]:col-span-5">
              {content.contacts.map((person, idx) => (
                <div
                  key={`${person.name}-${idx}`}
                  className={`del-reveal ${idx > 0 ? 'del-reveal-d1' : ''} mb-12`}
                >
                  <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[var(--del-text)]/40 mb-3">
                    {person.role}
                  </p>
                  <p className="font-serif text-[1.4rem] text-[var(--del-text)] mb-1">{person.name}</p>
                  <a
                    href={toPhoneHref(person.phone)}
                    className="text-[1rem] font-light text-[var(--del-text)]/60 hover:text-[var(--del-accent)] transition-colors"
                  >
                    {person.phone}
                  </a>
                </div>
              ))}

              <div className="del-reveal del-reveal-d2 mb-12">
                <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[var(--del-text)]/40 mb-3">
                  Kurumsal İletişim
                </p>
                <a
                  href={`mailto:${content.email}`}
                  className="text-[1rem] font-light text-[var(--del-text)]/60 hover:text-[var(--del-accent)] transition-colors"
                >
                  {content.email}
                </a>
              </div>

              <div className="del-reveal del-reveal-d2">
                <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[var(--del-text)]/40 mb-3">
                  İŞLETME KONUMU
                </p>
                <a
                  href={MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[1rem] font-light text-[var(--del-text)]/60 hover:text-[var(--del-accent)] transition-colors"
                >
                  İşletme Konumu İçin Dokun
                </a>
              </div>
            </div>

            <div className="min-[901px]:col-span-7">
              <div className="del-reveal del-reveal-d1 bg-[var(--del-bg-secondary)] border border-[var(--del-border)]/60 p-8 md:p-12">
                {submitted ? (
                  <div className="space-y-5">
                    <h3 className="font-serif text-2xl text-[var(--del-text)]">
                      Mesajınız kaydedildi.
                    </h3>
                    <p className="text-sm font-light leading-relaxed text-[var(--del-text)]/70">
                      Talebiniz yönetim paneline iletildi. Dilerseniz aynı mesajı tek dokunuşla
                      SMS olarak da gönderebilirsiniz.
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      {lastSmsUrl && (
                        <a
                          href={lastSmsUrl}
                          className="inline-flex items-center px-5 py-3 bg-[var(--del-accent)] text-[var(--del-bg-primary)] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[var(--del-accent-hover)] transition-colors"
                        >
                          SMS ile de Gönder
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--del-text)] border-b border-[var(--del-text)]/40 pb-1 hover:text-[var(--del-accent)] hover:border-[var(--del-accent)] cursor-pointer"
                      >
                        Yeni Mesaj
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit}>
                    {/* Hidden honeypot */}
                    <div className="hidden" aria-hidden="true">
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 min-[901px]:grid-cols-2 gap-0 min-[901px]:gap-8 mb-0 min-[901px]:mb-8">
                      <div className="mb-8 min-[901px]:mb-0">
                        <label
                          htmlFor="adSoyad"
                          className="block text-[0.65rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 mb-3"
                        >
                          Ad Soyad
                        </label>
                        <input
                          id="adSoyad"
                          type="text"
                          required
                          maxLength={100}
                          value={adSoyad}
                          onChange={(e) => setAdSoyad(e.target.value)}
                          className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/20 py-3 text-[var(--del-text)] font-sans text-[0.95rem] font-light outline-none rounded-none focus:border-[var(--del-accent)] transition-colors"
                        />
                      </div>

                      <div className="mb-8 min-[901px]:mb-0">
                        <label
                          htmlFor="telefon"
                          className="block text-[0.65rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 mb-3"
                        >
                          Telefon
                        </label>
                        <input
                          id="telefon"
                          type="tel"
                          required
                          maxLength={30}
                          value={telefon}
                          onChange={(e) => setTelefon(e.target.value)}
                          className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/20 py-3 text-[var(--del-text)] font-sans text-[0.95rem] font-light outline-none rounded-none focus:border-[var(--del-accent)] transition-colors"
                        />
                      </div>
                    </div>

                    <div className="mb-8">
                      <label
                        htmlFor="firmaAdi"
                        className="block text-[0.65rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 mb-3"
                      >
                        Firma Adı
                      </label>
                      <input
                        id="firmaAdi"
                        type="text"
                        maxLength={100}
                        value={firmaAdi}
                        onChange={(e) => setFirmaAdi(e.target.value)}
                        className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/20 py-3 text-[var(--del-text)] font-sans text-[0.95rem] font-light outline-none rounded-none focus:border-[var(--del-accent)] transition-colors"
                      />
                    </div>

                    <div className="mb-8">
                      <label
                        htmlFor="mesaj"
                        className="block text-[0.65rem] uppercase tracking-[0.22em] text-[var(--del-text)]/40 mb-3"
                      >
                        Mesajınız
                      </label>
                      <textarea
                        id="mesaj"
                        rows={4}
                        required
                        maxLength={2000}
                        value={mesaj}
                        onChange={(e) => setMesaj(e.target.value)}
                        className="w-full bg-transparent border-0 border-b border-[var(--del-text)]/20 py-3 text-[var(--del-text)] font-sans text-[0.95rem] font-light outline-none rounded-none resize-none min-h-[100px] focus:border-[var(--del-accent)] transition-colors"
                      />
                    </div>

                    <div className="mb-6">
                      <label
                        htmlFor="kvkkOnay"
                        className="flex items-start gap-3 cursor-pointer select-none group"
                      >
                        <input
                          id="kvkkOnay"
                          type="checkbox"
                          required
                          checked={kvkkAccepted}
                          onChange={(e) => {
                            setKvkkAccepted(e.target.checked);
                            if (e.target.checked && formError) setFormError(null);
                          }}
                          className="mt-1 w-4 h-4 shrink-0 accent-[var(--del-accent)] cursor-pointer"
                        />
                        <span className="text-xs font-light leading-relaxed text-[var(--del-text)]/75">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setKvkkModalOpen(true);
                            }}
                            className="text-[var(--del-accent)] font-medium underline underline-offset-2 hover:text-[var(--del-accent-hover)] cursor-pointer bg-transparent border-0 p-0"
                          >
                            KVKK Aydınlatma Metni
                          </button>
                          &apos;ni okudum, anladım. Kişisel verilerimin teklif ve iletişim
                          taleplerimin değerlendirilmesi amacıyla işlenmesini onaylıyorum.
                          <span className="text-[var(--del-accent)] ml-1">*</span>
                        </span>
                      </label>
                      {!kvkkAccepted && (
                        <p className="text-[11px] text-[var(--del-text)]/45 mt-2 pl-7">
                          Teklif gönderebilmek için KVKK onay kutusunu işaretlemeniz zorunludur.
                        </p>
                      )}
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="mb-6 px-4 py-3 text-sm bg-red-950/70 border border-red-700/60 text-red-100"
                      >
                        {formError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !kvkkAccepted}
                      className="group flex items-center gap-4 bg-transparent border-0 p-0 mt-4 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <span className="text-[0.8rem] font-semibold uppercase tracking-[0.12em] text-[var(--del-text)] transition-colors group-hover:text-[var(--del-accent)] group-disabled:text-[var(--del-text)]/60">
                        {submitting ? 'Gönderiliyor...' : 'Gönder'}
                      </span>
                      <span className="block w-12 h-px bg-[var(--del-text)] transition-all duration-300 group-hover:w-16 group-hover:bg-[var(--del-accent)] group-disabled:w-12 group-disabled:bg-[var(--del-text)]/40" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="bg-[var(--del-bg-dark)] border-t border-[var(--del-text)]/10 pt-16 pb-12">
        <div className="w-full max-w-[1280px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 min-[701px]:grid-cols-2 gap-12 items-end mb-12">
            <div>
              <div className="mb-6">
                <span className="font-serif text-[2rem] font-semibold text-[var(--del-text)] block leading-none">
                  Del
                </span>
                <span className="text-[0.65rem] uppercase tracking-[0.4em] text-[var(--del-accent)] block mt-1">
                  Hafriyat
                </span>
              </div>
              <p className="text-[0.875rem] font-light leading-[1.7] text-[var(--del-text)]/60 max-w-[340px]">
                {content.heroSubtitle ||
                  'Güçlü yapıların ardındaki görünmez güç. İnşaat, enerji ve altyapı sektöründe "sıfır hata" prensibiyle çalışıyoruz.'}
              </p>
            </div>

            <div className="flex flex-col min-[701px]:items-end gap-3">
              {[
                { href: '#hakkimizda', label: 'Hakkımızda' },
                { href: '#hizmetler', label: 'Hizmetler' },
                { href: '#ozellikler', label: 'Özellikler' },
                { href: '#iletisim', label: 'İletişim' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-[0.875rem] font-light text-[var(--del-text)]/60 hover:text-[var(--del-accent)] transition-colors"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => setKvkkModalOpen(true)}
                className="text-[0.8rem] font-light text-[var(--del-text)]/55 hover:text-[var(--del-accent)] transition-colors cursor-pointer mt-1 bg-transparent border-0 p-0"
              >
                KVKK Aydınlatma Metni
              </button>
              <button
                type="button"
                onClick={onNavigateAdmin}
                className="text-[0.8rem] font-light text-[var(--del-text)]/40 hover:text-[var(--del-accent)] transition-colors cursor-pointer mt-1"
              >
                Yönetici Paneli
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--del-text)]/10 pt-8 flex flex-wrap justify-between items-center gap-4">
            <p className="text-[0.75rem] tracking-[0.08em] uppercase text-[var(--del-text)]/40">
              © 2026 Del Hafriyat. Tüm hakları saklıdır.
            </p>
            <a
              href={`mailto:${content.secondaryEmail || 'info@delhafriyat.com.tr'}`}
              className="text-[0.875rem] font-light text-[var(--del-text)]/40 hover:text-[var(--del-accent)] transition-colors"
            >
              {content.secondaryEmail || 'info@delhafriyat.com.tr'}
            </a>
          </div>
        </div>
      </footer>

      <KvkkModal
        open={kvkkModalOpen}
        companyName={content.companyFullName}
        contactEmail={content.secondaryEmail || content.email}
        address={content.address}
        onClose={() => setKvkkModalOpen(false)}
        onAccept={() => {
          setKvkkAccepted(true);
          if (formError) setFormError(null);
        }}
      />
    </div>
  );
}
