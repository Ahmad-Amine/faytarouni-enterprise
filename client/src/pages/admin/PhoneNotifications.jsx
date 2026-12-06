import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { adminPushService } from '../../services/adminService';
import { Spinner, ErrorBanner } from '../../components/Feedback';
import { pushToast } from '../../store/slices/uiSlice';

const PREFS = ['newBooking', 'bookingChanged', 'onlyMine'];

const isSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function keyToBytes(base64) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

// A subscription made with an older server key can't receive anything, so it
// is replaced instead of reused.
async function subscribe(registration, publicKey) {
  const options = { userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) };
  try {
    return await registration.pushManager.subscribe(options);
  } catch (err) {
    const existing = await registration.pushManager.getSubscription();
    if (!existing) throw err;
    await existing.unsubscribe();
    return registration.pushManager.subscribe(options);
  }
}

export default function PhoneNotifications() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [subscription, setSubscription] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: config, isLoading } = useQuery({
    queryKey: ['admin', 'push', 'config'],
    queryFn: adminPushService.config,
    retry: false,
  });

  useEffect(() => {
    if (!isSupported()) return setChecking(false);
    let active = true;
    (async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        // The server only knows this device if this staff member turned it on.
        const saved = existing ? await adminPushService.current(existing.endpoint) : null;
        if (active && saved) {
          setSubscription(existing);
          setPrefs(saved.prefs);
        }
      } catch {
        // Treated as off; turning it on again repairs it.
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message || t('push.failed'));
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () => run(async () => {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error(t('push.denied'));
    const registration = await navigator.serviceWorker.ready;
    const created = await subscribe(registration, config.publicKey);
    const saved = await adminPushService.save(created.toJSON());
    setSubscription(created);
    setPrefs(saved.prefs);
    dispatch(pushToast(t('push.turnedOn')));
  });

  const turnOff = () => run(async () => {
    await adminPushService.remove(subscription.endpoint);
    await subscription.unsubscribe().catch(() => {});
    setSubscription(null);
    setPrefs(null);
    dispatch(pushToast(t('push.turnedOff')));
  });

  const togglePref = (key) => run(async () => {
    const saved = await adminPushService.save(subscription.toJSON(), { [key]: !prefs[key] });
    setPrefs(saved.prefs);
  });

  const sendTest = () => run(async () => {
    const result = await adminPushService.test();
    dispatch(pushToast(t('push.testSent', { count: result.delivered })));
  });

  let body;
  if (isLoading || checking) {
    body = <Spinner />;
  } else if (!config?.enabled) {
    body = <p>{t('push.notConfigured')}</p>;
  } else if (isIos() && !isInstalled()) {
    body = <p>{t('push.iosInstall')}</p>;
  } else if (!isSupported()) {
    body = <p>{t('push.unsupported')}</p>;
  } else if (!subscription) {
    body = (
      <>
        <p>{t('push.offIntro')}</p>
        {Notification.permission === 'denied' && <p className="wa-hint" style={{ marginTop: 8 }}>{t('push.blocked')}</p>}
        <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} disabled={busy} onClick={turnOn}>
          {t('push.turnOn')}
        </button>
      </>
    );
  } else {
    body = (
      <>
        <p>{t('push.onIntro')}</p>
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          {PREFS.map((key) => (
            <label key={key} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={Boolean(prefs?.[key])} disabled={busy} onChange={() => togglePref(key)} />
              <span>
                {t(`push.prefs.${key}`)}
                <span className="wa-hint" style={{ display: 'block' }}>{t(`push.prefs.${key}Hint`)}</span>
              </span>
            </label>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={sendTest}>{t('push.test')}</button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={turnOff}>{t('push.turnOff')}</button>
        </div>
      </>
    );
  }

  return (
    <div>
      <h1 style={{ fontSize: 26, marginBottom: 16 }}>{t('push.title')}</h1>
      {error && <ErrorBanner message={error} />}
      <div className="card" style={{ maxWidth: 640 }}>{body}</div>
      <div className="card" style={{ maxWidth: 640, marginTop: 16 }}>
        <h3 style={{ marginBottom: 6 }}>{t('push.installTitle')}</h3>
        <p className="wa-hint">{t('push.installAndroid')}</p>
        <p className="wa-hint" style={{ marginTop: 6 }}>{t('push.installIphone')}</p>
      </div>
    </div>
  );
}
