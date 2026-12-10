import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { ErrorBanner } from '../../components/Feedback';

const makeSchema = (t) => z.object({
  email: z.string().email(t('validation.emailInvalid')),
  password: z.string().min(1, t('validation.passwordRequired')),
});

// The only sign-in on the site, for the shop admin. Nothing links here.
export default function AdminLogin() {
  const { t } = useTranslation();
  const { user, login, loginPending, loginError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(makeSchema(t)) });

  if (user) return <Navigate to="/admin" replace />;

  const onSubmit = async (values) => {
    await login(values);
    const from = location.state?.from;
    navigate(from?.pathname?.startsWith('/admin') ? `${from.pathname}${from.search || ''}` : '/admin', { replace: true });
  };

  return (
    <div className="admin-login">
      <div className="container auth-shell" style={{ padding: '70px 24px', maxWidth: 420 }}>
        <h1 style={{ color: 'var(--accent)', fontSize: 30 }}>{t('auth.adminTitle')}</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="card" style={{ marginTop: 24 }}>
          <ErrorBanner message={loginError?.message} />
          <div className="field"><label>{t('auth.email')}</label><input className="input" type="email" autoComplete="username" {...register('email')} />{errors.email && <p className="field-error">{errors.email.message}</p>}</div>
          <div className="field"><label>{t('auth.password')}</label><input className="input" type="password" autoComplete="current-password" {...register('password')} />{errors.password && <p className="field-error">{errors.password.message}</p>}</div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loginPending}>{loginPending ? t('auth.signingIn') : t('auth.submitLogin')}</button>
        </form>
      </div>
    </div>
  );
}
