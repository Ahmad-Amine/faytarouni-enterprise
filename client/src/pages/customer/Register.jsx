import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { ErrorBanner } from '../../components/Feedback';
import { COUNTRY_CODES, DEFAULT_COUNTRY_DIAL } from '../../data/countryCodes';
import { countryName } from '../../utils/localizeCatalog';

const makeSchema = (t) => z.object({
  firstName: z.string().trim().min(1, t('validation.firstNameRequired')),
  lastName: z.string().trim().min(1, t('validation.lastNameRequired')),
  email: z.string().email(t('validation.emailInvalid')),
  countryDial: z.string().min(1, t('validation.countryCodeRequired')),
  phone: z.string().min(1, t('validation.phoneRequired')).regex(/^\d+$/, t('validation.phoneDigits')),
  password: z.string().min(8, t('validation.passwordMin')),
  birthday: z.string().optional(),
  whatsappOptIn: z.boolean().optional(),
});

export default function Register() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'ar' : 'en';
  const { register: signup, registerPending, registerError } = useAuth();
  const navigate = useNavigate();
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(makeSchema(t)), defaultValues: { countryDial: DEFAULT_COUNTRY_DIAL } });
  const onSubmit = async (values) => { const { countryDial, phone, firstName, lastName, ...rest } = values; await signup({ ...rest, name: `${firstName.trim()} ${lastName.trim()}`, phone: `${countryDial}${phone}` }); navigate('/'); };

  return (
    <div className="container auth-shell" style={{ padding: '70px 24px', maxWidth: 440 }}>
      <h1 style={{ color: 'var(--accent)', fontSize: 30 }}>{t('auth.registerTitle')}</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="card" style={{ marginTop: 24 }}>
        <ErrorBanner message={registerError?.message} />
        <div className="field"><label>{t('auth.firstName')}</label><input className="input" autoComplete="given-name" {...register('firstName')} />{errors.firstName && <p className="field-error">{errors.firstName.message}</p>}</div>
        <div className="field"><label>{t('auth.lastName')}</label><input className="input" autoComplete="family-name" {...register('lastName')} />{errors.lastName && <p className="field-error">{errors.lastName.message}</p>}</div>
        <div className="field"><label>{t('auth.email')}</label><input className="input" type="email" {...register('email')} />{errors.email && <p className="field-error">{errors.email.message}</p>}</div>
        <div className="field"><label>{t('auth.phone')}</label><div className="phone-field-row"><select className="select phone-code" {...register('countryDial')}>{COUNTRY_CODES.map((c) => <option key={c.code} value={c.dial}>{countryName(c.code, c.name, lang)} ({c.dial})</option>)}</select><input className="input" type="tel" inputMode="numeric" placeholder={t('auth.phonePlaceholder')} {...register('phone')} /></div>{(errors.countryDial || errors.phone) && <p className="field-error">{errors.countryDial?.message || errors.phone?.message}</p>}</div>
        <div className="field"><label>{t('auth.birthday')}</label><input className="input" type="date" {...register('birthday')} /></div>
        <div className="field"><label>{t('auth.password')}</label><input className="input" type="password" {...register('password')} />{errors.password && <p className="field-error">{errors.password.message}</p>}</div>
        <label className="wa-checkbox" style={{ marginBottom: 16 }}><input type="checkbox" {...register('whatsappOptIn')} /><span>{t('auth.whatsappOptIn')}</span></label>
        <button type="submit" className="btn btn-primary btn-block" disabled={registerPending}>{registerPending ? t('auth.creating') : t('auth.submitRegister')}</button>
      </form>
      <p style={{ marginTop: 20, textAlign: 'center', fontSize: 14 }}>{t('auth.haveAccount')} <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600 }}>{t('auth.submitLogin')}</Link></p>
    </div>
  );
}
