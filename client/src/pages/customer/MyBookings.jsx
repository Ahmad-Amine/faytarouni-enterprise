import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { bookingService } from '../../services/publicService';
import { ErrorBanner, Spinner } from '../../components/Feedback';
import PhoneInput, { emptyPhone, phoneToE164 } from '../../components/PhoneInput';
import { localizedBarberName } from '../../utils/localizeCatalog';
import { useTimeFormat } from '../../hooks/useTimeFormat';

function formatDate(value, lang) {
  return new Date(value).toLocaleDateString(lang === 'ar' ? 'ar' : 'en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

// No account: the customer finds their upcoming bookings with the phone number
// they booked with, and can cancel them.
export default function MyBookings() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'ar' : 'en';
  const formatTime = useTimeFormat();
  const [phone, setPhone] = useState(emptyPhone);
  const [searchedPhone, setSearchedPhone] = useState('');
  const [bookings, setBookings] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [notice, setNotice] = useState('');

  const lookup = useMutation({
    mutationFn: bookingService.findByPhone,
    onSuccess: (data) => setBookings(data),
  });

  const cancel = useMutation({
    mutationFn: (id) => bookingService.cancelByPhone(id, searchedPhone),
    onSuccess: (_, id) => {
      setBookings((list) => list.filter((b) => b._id !== id));
      setConfirmingId(null);
      setNotice(t('myBookings.canceled'));
    },
  });

  const submit = (e) => {
    e.preventDefault();
    const value = phoneToE164(phone);
    setSearchedPhone(value);
    setConfirmingId(null);
    setNotice('');
    cancel.reset();
    lookup.mutate(value);
  };

  return (
    <div className="container" style={{ padding: '50px 24px', maxWidth: 640 }}>
      <h1 style={{ color: 'var(--accent)', fontSize: 32 }}>{t('myBookings.title')}</h1>
      <p style={{ marginTop: 8, color: 'var(--brown-soft)' }}>{t('myBookings.intro')}</p>

      <form className="card" style={{ marginTop: 20 }} onSubmit={submit}>
        <div className="field">
          <label htmlFor="my-bookings-phone">{t('booking.phone')}</label>
          <PhoneInput id="my-bookings-phone" value={phone} onChange={setPhone} required />
        </div>
        <ErrorBanner message={lookup.error?.message} />
        <button type="submit" className="btn btn-primary btn-block" disabled={lookup.isPending}>
          {lookup.isPending ? '...' : t('myBookings.find')}
        </button>
      </form>

      {lookup.isPending && <Spinner />}
      {notice && <p className="my-bookings-notice" role="status">{notice}</p>}
      <ErrorBanner message={cancel.error?.message} />

      {bookings && !lookup.isPending && (
        <section style={{ marginTop: 24 }} aria-live="polite">
          {bookings.length === 0 ? (
            <div className="card" style={{ textAlign: 'center' }}>
              <p>{t('myBookings.none')}</p>
              <Link to="/book" className="btn btn-outline" style={{ marginTop: 14 }}>{t('nav.bookNow')}</Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {bookings.map((b) => (
                <article key={b._id} className="card my-booking">
                  <div className="my-booking-head">
                    <div>
                      <p className="my-booking-date">{formatDate(b.date, lang)}</p>
                      <p className="my-booking-time">{formatTime(b.startTime)} – {formatTime(b.endTime)}</p>
                    </div>
                    <span className={`badge badge-${b.status}`}>{t(`appointmentStatus.${b.status}`, b.status)}</span>
                  </div>
                  <p style={{ marginTop: 8 }}>
                    {b.barber && t('myBookings.with', { name: localizedBarberName(b.barber, lang) })}
                    {b.services.length > 0 && ` · ${b.services.map((s) => s.name).join(', ')}`}
                  </p>
                  {confirmingId === b._id ? (
                    <div className="my-booking-confirm">
                      <p>{t('myBookings.confirmCancel')}</p>
                      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmingId(null)} disabled={cancel.isPending}>
                          {t('myBookings.keep')}
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => cancel.mutate(b._id)} disabled={cancel.isPending}>
                          {cancel.isPending ? '...' : t('myBookings.yesCancel')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={() => { setConfirmingId(b._id); setNotice(''); }}>
                      {t('myBookings.cancel')}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
