import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { adminCustomerService } from '../../services/adminService';
import { Spinner, EmptyState } from '../../components/Feedback';
import WhatsAppButton from '../../components/WhatsAppButton';

function formatUTCDate(value) {
  return new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

// Customers have no accounts, so this list is built from bookings: one row per
// phone number, with the latest name it was booked under.
export default function Customers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const [searchInput, setSearchInput] = useState(search);
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'customers', search, page],
    queryFn: () => adminCustomerService.list({ page, limit: 25, ...(search ? { search } : {}) }),
  });
  const customers = data?.data || [];
  const meta = data?.meta;

  const submit = (e) => {
    e.preventDefault();
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set('search', searchInput.trim());
    else next.delete('search');
    setSearchParams(next);
  };

  return (
    <div>
      <div className="page-head">
        <h1>Customers</h1>
      </div>
      <p style={{ fontSize: 13, color: 'var(--brown-soft)', marginBottom: 14 }}>
        Everyone who has booked, grouped by phone number. Customers don't have accounts.
      </p>

      <form onSubmit={submit} style={{ display: 'flex', gap: 8, marginBottom: 16, maxWidth: 460 }}>
        <input className="input" placeholder="Search by name or phone" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <button type="submit" className="btn btn-primary">Search</button>
      </form>

      {isLoading && <Spinner />}
      {!isLoading && customers.length === 0 && <EmptyState>{search ? 'No customer matches this search.' : 'No bookings yet.'}</EmptyState>}
      {!isLoading && customers.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Name</th><th>Phone</th><th>Bookings</th><th>Completed</th><th>Canceled / no-show</th><th>Spent</th><th>Last booking</th><th /></tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.phone}>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td dir="ltr">{c.phone}</td>
                  <td>{c.bookings}</td>
                  <td>{c.completed}</td>
                  <td>{c.canceled}</td>
                  <td>${Number(c.totalSpent || 0).toFixed(2)}</td>
                  <td>{c.lastBooking ? formatUTCDate(c.lastBooking) : '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Link className="btn btn-ghost btn-sm" to={`/admin/appointments?search=${encodeURIComponent(c.phone)}`}>Bookings</Link>
                      <WhatsAppButton phone={c.phone} vars={{ name: c.name }} fallbackMessage={`Hi ${c.name}, this is Faytarouni.`} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16 }}>
          <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span style={{ fontSize: 13 }}>Page {meta.page} of {meta.totalPages}</span>
          <button type="button" className="btn btn-outline btn-sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
