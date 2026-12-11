import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const SEEN_KEY = 'faytarouni:welcome-guide-seen';
export const OPEN_GUIDE_EVENT = 'faytarouni:open-guide';

const STEPS = [
  { key: 'book', icon: '📅' },
  { key: 'confirm', icon: '✅' },
  { key: 'myBookings', icon: '📋' },
  { key: 'whatsapp', icon: '💬' },
];

// Storage can be blocked (private mode, strict settings). Then the guide is
// treated as seen rather than shown on every page load.
function alreadySeen() {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Nothing to do: it simply won't be remembered.
  }
}

// A short "how it works" guide shown once, on a customer's first visit. The
// footer's "How to book" link opens it again.
export default function WelcomeGuide() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const onAdminPage = useLocation().pathname.startsWith('/admin');
  const [open, setOpen] = useState(() => !onAdminPage && !alreadySeen());
  const primaryButton = useRef(null);

  const close = useCallback(() => {
    markSeen();
    setOpen(false);
  }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_GUIDE_EVENT, show);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    primaryButton.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open, close]);

  if (!open || onAdminPage) return null;

  return (
    <div className="welcome-guide-backdrop" onClick={close}>
      <div
        className="welcome-guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="welcome-guide-close" aria-label={t('guide.close')} onClick={close}>×</button>
        <h2 id="welcome-guide-title">{t('guide.title')}</h2>
        <p className="welcome-guide-intro">{t('guide.intro')}</p>
        <ol className="welcome-guide-steps">
          {STEPS.map((step, index) => (
            <li key={step.key}>
              <span className="welcome-guide-icon" aria-hidden="true">{step.icon}</span>
              <span>
                <strong>{index + 1}. {t(`guide.steps.${step.key}.title`)}</strong>
                <span className="welcome-guide-text">{t(`guide.steps.${step.key}.body`)}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="welcome-guide-actions">
          <button type="button" className="btn btn-outline" onClick={close}>{t('guide.gotIt')}</button>
          <button
            ref={primaryButton}
            type="button"
            className="btn btn-primary"
            onClick={() => { close(); navigate('/book'); }}
          >
            {t('guide.bookNow')}
          </button>
        </div>
      </div>
    </div>
  );
}
