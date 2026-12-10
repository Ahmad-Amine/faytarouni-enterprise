import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { catalogService } from '../../services/publicService';
import { adminAppointmentService } from '../../services/adminService';
import { ErrorBanner, SuccessBanner } from '../../components/Feedback';
import PhoneInput, { emptyPhone, phoneToE164 } from '../../components/PhoneInput';

export default function WalkIns() {
  const { data: barbers = [] } = useQuery({ queryKey: ['barbers'], queryFn: catalogService.barbers });
  const { data: services = [] } = useQuery({ queryKey: ['services'], queryFn: () => catalogService.services() });

  const [form, setForm] = useState({
    barberId: '',
    serviceIds: [],
    date: new Date().toISOString().slice(0, 10),
    startTime: new Date().toTimeString().slice(0, 5),
    customerName: '',
    customerPhone: emptyPhone(),
  });

  const mutation = useMutation({ mutationFn: adminAppointmentService.createWalkIn });

  // Only offer the services the admin ticked for the chosen barber.
  const selectedBarber = barbers.find((b) => b._id === form.barberId);
  const barberServiceIds = new Set((selectedBarber?.services || []).map((s) => s?._id || s));
  const barberServices = selectedBarber ? services.filter((s) => barberServiceIds.has(s._id)) : [];

  const selectBarber = (barberId) => {
    const barber = barbers.find((b) => b._id === barberId);
    const allowed = new Set((barber?.services || []).map((s) => s?._id || s));
    setForm((f) => ({ ...f, barberId, serviceIds: f.serviceIds.filter((id) => allowed.has(id)) }));
  };

  const toggleService = (id) =>
    setForm((f) => ({ ...f, serviceIds: f.serviceIds.includes(id) ? f.serviceIds.filter((x) => x !== id) : [...f.serviceIds, id] }));

  return (
    <div>
      <div className="page-head"><h1>Walk-in Booking</h1></div>
      <form
        className="card"
        style={{ maxWidth: 520 }}
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate({ ...form, customerPhone: phoneToE164(form.customerPhone) });
        }}
      >
        <ErrorBanner message={mutation.error?.message} />
        {mutation.isSuccess && <SuccessBanner message="Walk-in booked." />}

        <div className="field">
          <label>Barber</label>
          <select className="select" required value={form.barberId} onChange={(e) => selectBarber(e.target.value)}>
            <option value="">Select barber...</option>
            {barbers.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </select>
        </div>

        <div className="field">
          <label>Services</label>
          {!selectedBarber && <p style={{ fontSize: 12, color: 'var(--brown-soft)' }}>Select a barber to see their services.</p>}
          {selectedBarber && barberServices.length === 0 && (
            <p style={{ fontSize: 12, color: 'var(--danger)' }}>This barber has no services assigned. Tick their services under Staff first.</p>
          )}
          {barberServices.map((s) => (
            <label key={s._id} className="checkbox-row" style={{ marginBottom: 4 }}>
              <input type="checkbox" checked={form.serviceIds.includes(s._id)} onChange={() => toggleService(s._id)} />
              {s.name} — ${s.price.toFixed(2)}
            </label>
          ))}
        </div>

        <div className="grid-stack-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className="field">
            <label>Time</label>
            <input className="input" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} placeholder="14:30" />
          </div>
        </div>

        <div className="field">
          <label>Customer name</label>
          <input className="input" required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
        </div>
        <div className="field">
          <label>Customer phone</label>
          <PhoneInput value={form.customerPhone} onChange={(customerPhone) => setForm({ ...form, customerPhone })} required />
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={mutation.isPending || form.serviceIds.length === 0}>
          {mutation.isPending ? 'Booking...' : 'Book walk-in'}
        </button>
      </form>
    </div>
  );
}
