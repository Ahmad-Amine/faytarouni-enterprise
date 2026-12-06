import { useTranslation } from 'react-i18next';
import { useSiteSettings } from '../../hooks/useSiteSettings';
import { socialLink } from '../../utils/whatsapp';

const SECTIONS = ['collect', 'use', 'whatsapp', 'share', 'keep', 'rights'];
const CONTACT_TYPES = ['email', 'phone', 'whatsapp'];

export default function Privacy() {
  const { t } = useTranslation();
  const { data: settings } = useSiteSettings();
  const businessName = settings?.businessName || 'Faytarouni Barbershop';
  const contacts = (settings?.contacts || []).filter((c) => CONTACT_TYPES.includes(c.type));

  return (
    <div className="container" style={{ padding: '50px 24px', maxWidth: 820 }}>
      <h1 style={{ color: 'var(--accent)', fontSize: 32 }}>{t('privacy.title')}</h1>
      <p style={{ fontSize: 13, marginTop: 6 }}>{t('privacy.updated')}</p>
      <p style={{ marginTop: 16 }}>{t('privacy.intro', { businessName })}</p>

      {SECTIONS.map((key) => (
        <section key={key} style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 20 }}>{t(`privacy.${key}.title`)}</h2>
          <p style={{ marginTop: 6 }}>{t(`privacy.${key}.body`)}</p>
        </section>
      ))}

      <section id="data-deletion" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 20 }}>{t('privacy.deletion.title')}</h2>
        <p style={{ marginTop: 6 }}>{t('privacy.deletion.body')}</p>
      </section>

      <section style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 20 }}>{t('privacy.contact.title')}</h2>
        <p style={{ marginTop: 6 }}>{t('privacy.contact.body', { businessName })}</p>
        {contacts.length > 0 && (
          <ul style={{ marginTop: 8, paddingInlineStart: 20 }}>
            {contacts.map((c) => (
              <li key={c._id || c.value}>
                <a href={socialLink(c)} target="_blank" rel="noreferrer">{c.label || c.value}</a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
