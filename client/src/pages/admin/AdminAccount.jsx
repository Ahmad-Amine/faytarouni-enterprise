import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { authService } from '../../services/authService';
import { setUser, clearUser } from '../../store/slices/authSlice';
import { pushToast } from '../../store/slices/uiSlice';
import { ErrorBanner } from '../../components/Feedback';

// The admin's own name and password. There is no email reset any more, so the
// password can only be changed here while signed in.
export default function AdminAccount() {
  const { user } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user?.name || '');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });

  const profileMutation = useMutation({
    mutationFn: () => authService.updateProfile({ name: name.trim() }),
    onSuccess: (data) => {
      dispatch(setUser(data.user));
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      dispatch(pushToast('Name saved.'));
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => authService.updatePassword(passwords),
    onSuccess: () => {
      dispatch(clearUser());
      queryClient.clear();
      dispatch(pushToast('Password changed. Please sign in again.'));
      navigate('/admin/login', { replace: true });
    },
  });

  return (
    <div style={{ maxWidth: 520 }}>
      <div className="page-head"><h1>My Account</h1></div>

      <form className="card" onSubmit={(e) => { e.preventDefault(); profileMutation.mutate(); }}>
        <h3 style={{ marginBottom: 12 }}>Your details</h3>
        <ErrorBanner message={profileMutation.error?.message} />
        <div className="field"><label>Email (used to sign in)</label><input className="input" value={user?.email || ''} readOnly /></div>
        <div className="field"><label>Name</label><input className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button type="submit" className="btn btn-primary" disabled={profileMutation.isPending}>Save</button>
      </form>

      <form className="card" style={{ marginTop: 20 }} onSubmit={(e) => { e.preventDefault(); passwordMutation.mutate(); }}>
        <h3 style={{ marginBottom: 4 }}>Change password</h3>
        <p style={{ fontSize: 12, color: 'var(--brown-soft)', marginBottom: 12 }}>There is no "forgot password" email, so keep it somewhere safe.</p>
        <ErrorBanner message={passwordMutation.error?.message} />
        <div className="field"><label>Current password</label><input className="input" type="password" required autoComplete="current-password" value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })} /></div>
        <div className="field"><label>New password</label><input className="input" type="password" required minLength={8} autoComplete="new-password" value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} /></div>
        <button type="submit" className="btn btn-secondary" disabled={passwordMutation.isPending}>Change password</button>
      </form>
    </div>
  );
}
