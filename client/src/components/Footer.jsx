import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSiteSettings, useContentText } from '../hooks/useSiteSettings';
import { socialLink, openWhatsAppPopup, CONTACT_ICONS } from '../utils/whatsapp';
import { OPEN_GUIDE_EVENT } from './WelcomeGuide';

export default function Footer() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'ar' : 'en';
  const { data: settings } = useSiteSettings();
  const tagline = useContentText(settings, 'footer_tagline', t('footer.tagline'), lang);
  const contacts = settings?.contacts || [];
  const contactTypeLabels = lang === 'ar'
    ? { whatsapp: 'واتساب', instagram: 'إنستغرام', facebook: 'فيسبوك', tiktok: 'تيك توك', phone: 'هاتف', email: 'بريد إلكتروني', other: 'تواصل' }
    : { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', phone: 'Phone', email: 'Email', other: 'Contact' };
  const contactLabel = (contact) => contact.label || contactTypeLabels[contact.type] || contact.type;

  return (
    <footer className="site-footer">
      <div className="container">
        {settings?.logoUrl ? (
          <img src={settings.logoUrl} alt={settings.businessName} style={{ height: 30, margin: '0 auto' }} />
        ) : (
          <p style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--accent)' }}>
            {settings?.businessName || 'Faytarouni'}
          </p>
        )}
        <p style={{ marginTop: 6 }}>{tagline}</p>

        {contacts.length > 0 && (
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 16, flexWrap: 'wrap' }}>
            {contacts.map((c) =>
              c.type === 'whatsapp' ? (
                <button
                  key={c._id || c.value}
                  type="button"
                  onClick={() => openWhatsAppPopup(c.value)}
                  className="btn btn-outline btn-sm"
                  style={{ gap: 6 }}
                >
                  <span>{CONTACT_ICONS.whatsapp}</span>
                  {contactLabel(c)}
                </button>
              ) : (
                <a
                  key={c._id || c.value}
                  href={socialLink(c)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline btn-sm"
                  style={{ gap: 6 }}
                >
                  <span>{CONTACT_ICONS[c.type] || CONTACT_ICONS.other}</span>
                  {contactLabel(c)}
                </a>
              )
            )}
          </div>
        )}

        <p style={{ marginTop: 14, fontSize: 12 }}>
          © {new Date().getFullYear()} {settings?.businessName || 'Faytarouni Barbershop'} · <Link to="/privacy">{t('footer.privacy')}</Link> ·{' '}
          <button type="button" className="footer-link-button" onClick={() => window.dispatchEvent(new Event(OPEN_GUIDE_EVENT))}>{t('guide.footerLink')}</button>
        </p>
      </div>
    </footer>
  );
}
