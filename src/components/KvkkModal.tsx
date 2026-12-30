import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface KvkkModalProps {
  open: boolean;
  companyName: string;
  contactEmail: string;
  address: string;
  onClose: () => void;
  onAccept?: () => void;
}

export function KvkkModal({
  open,
  companyName,
  contactEmail,
  address,
  onClose,
  onAccept,
}: KvkkModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const controllerName = companyName || 'DEL HAFRİYAT';
  const emailDisplay = contactEmail || 'info@delhafriyat.com.tr';

  return (
    <div
      className="fixed inset-0 z-[10050] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kvkk-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] bg-[var(--del-bg-secondary)] border border-[var(--del-border)] text-[var(--del-text)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 bg-[var(--del-bg-dark)] border-b border-[var(--del-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-[var(--del-accent)] text-[var(--del-bg-primary)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--del-accent)]">
                6698 Sayılı Kanun
              </p>
              <h2 id="kvkk-modal-title" className="font-serif text-xl sm:text-2xl truncate">
                KVKK Aydınlatma Metni
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Kapat"
            onClick={onClose}
            className="w-9 h-9 border border-[var(--del-border)] text-[var(--del-text)]/70 hover:text-[var(--del-accent)] hover:border-[var(--del-accent)] flex items-center justify-center cursor-pointer shrink-0 bg-transparent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-6 overflow-y-auto space-y-5 text-sm font-light leading-relaxed text-[var(--del-text)]/80">
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              1. Veri Sorumlusu
            </h3>
            <p>
              6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca kişisel verileriniz,
              veri sorumlusu sıfatıyla <strong className="font-semibold text-[var(--del-text)]">{controllerName}</strong>{' '}
              tarafından aşağıda açıklanan kapsamda işlenmektedir.
              {address ? ` Adres: ${address}.` : ''}
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              2. İşlenen Kişisel Veriler
            </h3>
            <p>
              Teklif ve iletişim formu aracılığıyla paylaştığınız <strong className="font-medium text-[var(--del-text)]">ad soyad, telefon numarası, firma adı, e-posta adresi ve mesaj içeriği</strong>;
              ayrıca site güvenliğinin sağlanması ve ziyaret istatistiklerinin oluşturulması amacıyla standart teknik veriler olan{' '}
              <strong className="font-medium text-[var(--del-text)]">IP adresi, yaklaşık şehir/ülke ve internet sağlayıcısı (ISP) bilgisi, tarayıcı, işletim sistemi, cihaz türü, ekran çözünürlüğü, dil, saat dilimi, ziyaret edilen sayfa ve yönlendiren kaynak</strong>{' '}
              işlenebilmektedir.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              3. Kişisel Verilerin İşlenme Amaçları
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>Teklif, keşif ve iletişim taleplerinizin değerlendirilmesi ve tarafınıza dönüş yapılması,</li>
              <li>İş süreçlerinin planlanması ve hizmet kalitesinin artırılması,</li>
              <li>Bilgi güvenliğinin sağlanması, yetkisiz erişim, spam ve kötüye kullanımın önlenmesi,</li>
              <li>Yasal yükümlülüklerin yerine getirilmesi ve gerektiğinde yetkili kamu kurumlarına bilgi verilmesi.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              4. Toplama Yöntemi ve Hukuki Sebep
            </h3>
            <p>
              Kişisel verileriniz, web sitemizdeki teklif formu ve standart tarayıcı/sunucu bağlantıları
              yoluyla elektronik ortamda; KVKK md. 5/2 kapsamında bir sözleşmenin kurulması veya ifasıyla
              doğrudan doğruya ilgili olması, veri sorumlusunun hukuki yükümlülüğünü yerine getirmesi,
              meşru menfaatlerinin korunması ve form onayınızla verdiğiniz açık rıza hukuki sebeplerine
              dayanılarak toplanmaktadır.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              5. Aktarım ve Saklama Süresi
            </h3>
            <p>
              Kişisel verileriniz ticari amaçla üçüncü kişilere satılmaz. Yalnızca barındırma ve
              veritabanı altyapı sağlayıcıları ile yasal zorunluluk halinde yetkili kamu kurumlarına
              aktarılabilir ve işleme amacının gerektirdiği süre ile ilgili mevzuatta öngörülen
              zamanaşımı süreleri boyunca saklanır.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--del-accent)]">
              6. KVKK Madde 11 Kapsamındaki Haklarınız
            </h3>
            <p>
              Kişisel verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, amacına uygun
              kullanılıp kullanılmadığını öğrenme, eksik veya yanlış işlenmişse düzeltilmesini isteme,
              KVKK md. 7 şartları çerçevesinde silinmesini veya yok edilmesini talep etme ve zarara
              uğramanız halinde tazminat isteme haklarına sahipsiniz. Taleplerinizi{' '}
              <a
                href={`mailto:${emailDisplay}`}
                className="text-[var(--del-accent)] underline hover:text-[var(--del-accent-hover)]"
              >
                {emailDisplay}
              </a>{' '}
              adresine iletebilirsiniz.
            </p>
          </section>
        </div>

        <div className="px-6 py-4 bg-[var(--del-bg-dark)] border-t border-[var(--del-border)] flex flex-wrap items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border border-[var(--del-border)] text-xs font-semibold uppercase tracking-[0.12em] text-[var(--del-text)]/80 hover:border-[var(--del-accent)] hover:text-[var(--del-accent)] cursor-pointer bg-transparent"
          >
            Kapat
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="px-5 py-2.5 bg-[var(--del-accent)] text-[var(--del-bg-primary)] text-xs font-bold uppercase tracking-[0.12em] hover:bg-[var(--del-accent-hover)] cursor-pointer border-0"
            >
              Okudum, Onaylıyorum
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
