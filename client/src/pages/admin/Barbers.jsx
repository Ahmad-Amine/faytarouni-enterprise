import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { barberAdminService } from '../../services/resourceService';
import { catalogService } from '../../services/publicService';
import Modal from '../../components/Modal';
import PhoneInput, { emptyPhone, phoneFromE164, phoneToE164 } from '../../components/PhoneInput';
import { Spinner, ErrorBanner, EmptyState } from '../../components/Feedback';
import { useTimeFormat } from '../../hooks/useTimeFormat';

const emptyForm = () => ({
  name: '',
  nameAr: '',
  phone: emptyPhone(),
  photoUrl: '',
  bio: '',
  bioAr: '',
  specialties: '',
  specialtiesAr: '',
  serviceIds: [],
  isActive: true,
  order: 0,
  holidays: [],
  breaks: [],
});
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const emptyBreakDraft = { dayOfWeek: '', start: '13:00', end: '14:00' };
const splitList = (value) => value.split(/[,،]/).map((s) => s.trim()).filter(Boolean);

function formFromBarber(b) {
  return {
    name: b.name || '',
    nameAr: b.nameAr || '',
    phone: b.phone ? phoneFromE164(b.phone) : emptyPhone(),
    photoUrl: b.photoUrl || '',
    bio: b.bio || '',
    bioAr: b.bioAr || '',
    specialties: (b.specialties || []).join(', '),
    specialtiesAr: (b.specialtiesAr || []).join('، '),
    serviceIds: (b.services || []).map((sv) => sv._id || sv),
    isActive: b.isActive,
    order: b.order || 0,
    holidays: (b.holidays || []).map((d) => new Date(d).toISOString().slice(0, 10)),
    breaks: (b.breaks || []).map((br) => ({ dayOfWeek: br.dayOfWeek ?? null, start: br.start, end: br.end })),
  };
}

// Barbers don't sign in: the admin keeps their public profile and their
// WhatsApp number (used for staff broadcasts) here.
export default function Barbers() {
  const queryClient = useQueryClient();
  const formatTime = useTimeFormat();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'barbers'], queryFn: () => barberAdminService.list({ limit: 100, sort: 'order' }) });
  const { data: services = [] } = useQuery({ queryKey: ['services'], queryFn: () => catalogService.services() });
  const barbers = data?.data || [];

  const [editing, setEditing] = useState(null); // null, 'new' or a barber
  const [form, setForm] = useState(emptyForm);
  const [newHoliday, setNewHoliday] = useState('');
  const [breakDraft, setBreakDraft] = useState(emptyBreakDraft);
  const [error, setError] = useState('');

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'barbers'] });
    queryClient.invalidateQueries({ queryKey: ['barbers'] });
  };

  const open = (barber) => {
    setEditing(barber || 'new');
    setForm(barber ? formFromBarber(barber) : emptyForm());
    setBreakDraft(emptyBreakDraft);
    setNewHoliday('');
    setError('');
  };

  const toggleService = (id) =>
    setForm((f) => ({ ...f, serviceIds: f.serviceIds.includes(id) ? f.serviceIds.filter((x) => x !== id) : [...f.serviceIds, id] }));

  const addHoliday = () => {
    if (!newHoliday || form.holidays.includes(newHoliday)) return;
    setForm((f) => ({ ...f, holidays: [...f.holidays, newHoliday].sort() }));
    setNewHoliday('');
  };
  const removeHoliday = (d) => setForm((f) => ({ ...f, holidays: f.holidays.filter((h) => h !== d) }));

  const addBreak = () => {
    if (!breakDraft.start || !breakDraft.end) return;
    if (breakDraft.start >= breakDraft.end) {
      setError('Break end time must be after its start time.');
      return;
    }
    const entry = { dayOfWeek: breakDraft.dayOfWeek === '' ? null : Number(breakDraft.dayOfWeek), start: breakDraft.start, end: breakDraft.end };
    setError('');
    setForm((f) => ({
      ...f,
      breaks: [...f.breaks, entry].sort((a, b) => (a.dayOfWeek ?? -1) - (b.dayOfWeek ?? -1) || a.start.localeCompare(b.start)),
    }));
  };
  const removeBreak = (index) => setForm((f) => ({ ...f, breaks: f.breaks.filter((_, i) => i !== index) }));

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        nameAr: form.nameAr,
        phone: phoneToE164(form.phone),
        photoUrl: form.photoUrl,
        bio: form.bio,
        bioAr: form.bioAr,
        specialties: splitList(form.specialties),
        specialtiesAr: splitList(form.specialtiesAr),
        services: form.serviceIds,
        isActive: form.isActive,
        order: Number(form.order) || 0,
        holidays: form.holidays,
        breaks: form.breaks,
      };
      return editing === 'new' ? barberAdminService.create(payload) : barberAdminService.update(editing._id, payload);
    },
    onSuccess: () => {
      refresh();
      setEditing(null);
    },
    onError: (e) => setError(e.message),
  });

  const removeMutation = useMutation({
    mutationFn: (id) => barberAdminService.remove(id),
    onSuccess: () => {
      refresh();
      setEditing(null);
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div>
      <div className="page-head">
        <h1>Barbers</h1>
        <button type="button" className="btn btn-primary" onClick={() => open(null)}>+ Add barber</button>
      </div>
      <p style={{ fontSize: 13, color: 'var(--brown-soft)', marginBottom: 16 }}>
        Barbers don't have accounts. Their profile shows on the website, and their WhatsApp number is used for staff broadcasts.
      </p>
      {isLoading && <Spinner />}
      {!isLoading && barbers.length === 0 && <EmptyState>No barbers yet.</EmptyState>}
      {!isLoading && barbers.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Name</th><th>WhatsApp</th><th>Services</th><th>Status</th><th /></tr></thead>
            <tbody>
              {barbers.map((b) => (
                <tr key={b._id}>
                  <td style={{ fontWeight: 600 }}>{b.name}</td>
                  <td dir="ltr">{b.phone || <span style={{ color: 'var(--brown-soft)' }}>—</span>}</td>
                  <td>{(b.services || []).length}</td>
                  <td><span className={`badge ${b.isActive ? 'badge-confirmed' : 'badge-canceled'}`}>{b.isActive ? 'Active' : 'Hidden'}</span></td>
                  <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => open(b)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add barber' : editing ? `Edit ${editing.name}` : ''} width={560}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(); }}>
            <ErrorBanner message={error} />
            <div className="field"><label>Name (English)</label><input className="input" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="field"><label>الاسم (Arabic name)</label><input className="input" dir="rtl" lang="ar" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} /></div>
            <div className="field">
              <label>WhatsApp number</label>
              <PhoneInput value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
              <p style={{ fontSize: 12, color: 'var(--brown-soft)', marginTop: 4 }}>Private. Used for staff broadcasts, never shown on the website.</p>
            </div>
            <div className="field"><label>Photo URL</label><input className="input" value={form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })} /></div>
            <div className="field"><label>Bio (English)</label><textarea className="textarea" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
            <div className="field"><label>نبذة (Arabic bio)</label><textarea className="textarea" rows={3} dir="rtl" lang="ar" value={form.bioAr} onChange={(e) => setForm({ ...form, bioAr: e.target.value })} /></div>
            <div className="field"><label>Specialties (English, comma separated)</label><input className="input" value={form.specialties} onChange={(e) => setForm({ ...form, specialties: e.target.value })} /></div>
            <div className="field"><label>التخصصات (Arabic specialties, comma separated)</label><input className="input" dir="rtl" lang="ar" value={form.specialtiesAr} onChange={(e) => setForm({ ...form, specialtiesAr: e.target.value })} /></div>
            <div className="field">
              <label>Services performed</label>
              {services.map((s) => (
                <label key={s._id} className="checkbox-row" style={{ marginBottom: 4 }}>
                  <input type="checkbox" checked={form.serviceIds.includes(s._id)} onChange={() => toggleService(s._id)} />
                  {s.name}
                </label>
              ))}
            </div>
            <div className="field">
              <label>Holiday / leave dates</label>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <input className="input" type="date" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm" onClick={addHoliday}>Add</button>
              </div>
              {form.holidays.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {form.holidays.map((d) => (
                    <span key={d} className="badge badge-pending" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {d}
                      <button type="button" aria-label="Remove date" onClick={() => removeHoliday(d)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'var(--danger)' }}>×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="field">
              <label>Personal breaks</label>
              <p style={{ fontSize: 12, color: 'var(--brown-soft)', marginBottom: 8 }}>
                Customers can't book this barber during these times. These are separate from the shop-wide breaks on the Schedule page.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                <select className="select" style={{ width: 140 }} value={breakDraft.dayOfWeek} onChange={(e) => setBreakDraft({ ...breakDraft, dayOfWeek: e.target.value })}>
                  <option value="">Every day</option>
                  {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
                <input className="input" type="time" style={{ width: 120 }} value={breakDraft.start} onChange={(e) => setBreakDraft({ ...breakDraft, start: e.target.value })} />
                <span>to</span>
                <input className="input" type="time" style={{ width: 120 }} value={breakDraft.end} onChange={(e) => setBreakDraft({ ...breakDraft, end: e.target.value })} />
                <button type="button" className="btn btn-outline btn-sm" onClick={addBreak}>Add break</button>
              </div>
              {form.breaks.length === 0 ? (
                <p style={{ fontSize: 12, color: 'var(--brown-soft)', fontStyle: 'italic' }}>No personal breaks.</p>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {form.breaks.map((br, idx) => (
                    <span key={`${br.dayOfWeek}-${br.start}-${br.end}-${idx}`} className="badge badge-confirmed" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {br.dayOfWeek === null ? 'Every day' : DAY_NAMES[br.dayOfWeek]} · {formatTime(br.start)}–{formatTime(br.end)}
                      <button type="button" aria-label="Remove break" onClick={() => removeBreak(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'var(--danger)' }}>×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="field"><label>Order on the website</label><input className="input" type="number" style={{ width: 120 }} value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} /></div>
            <label className="checkbox-row" style={{ marginBottom: 16 }}>
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active (shown on the website and bookable)
            </label>

            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              {editing !== 'new' && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={removeMutation.isPending}
                  onClick={() => window.confirm(`Delete ${editing.name}? This can't be undone.`) && removeMutation.mutate(editing._id)}
                >
                  Delete
                </button>
              )}
              <button type="button" className="btn btn-outline btn-block" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-block" disabled={saveMutation.isPending}>Save</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
