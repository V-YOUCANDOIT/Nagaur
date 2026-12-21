import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import type { SchemeBeneficiary, PollingBooth } from '../../types/index.ts';
import { Plus, Download, X } from 'lucide-react';

const SCHEMES = [
  'PM-Kisan Samman Nidhi',
  'Jal Jeevan Tap Connection',
  'PM Awas Yojana (Gramin)',
  'Ujjwala Gas Subsidy',
  'Old Age / Widow Pension',
  'Panchayat Solar Home Light',
];

export const BeneficiariesView: React.FC = () => {
  const { showToast } = useToast();
  const [rows, setRows] = useState<SchemeBeneficiary[]>([]);
  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [schemeFilter, setSchemeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [boothFilter, setBoothFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    household_head: '',
    booth_id: 'booth-101',
    house_no: '',
    phone: '',
    scheme_name: SCHEMES[0],
    scheme_tier: 'Central',
    benefit_amount: '₹6,000 / yr',
    delivery_status: 'Pending',
    notes: '',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (schemeFilter !== 'All') params.set('scheme_name', schemeFilter);
      if (statusFilter !== 'All') params.set('delivery_status', statusFilter);
      if (boothFilter !== 'All') params.set('booth_id', boothFilter);
      const [list, ov] = await Promise.all([
        apiRequest<SchemeBeneficiary[]>(`/api/pms/beneficiaries?${params.toString()}`),
        apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview'),
      ]);
      setRows(list);
      setBooths(ov.booths);
    } catch (e: any) {
      showToast(e.message || 'Failed to load beneficiaries', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [schemeFilter, statusFilter, boothFilter]);

  const handleStatusChange = async (row: SchemeBeneficiary, delivery_status: SchemeBeneficiary['delivery_status']) => {
    try {
      await apiRequest(`/api/pms/beneficiaries/${row.id}`, {
        method: 'PUT',
        body: JSON.stringify({ delivery_status }),
      });
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, delivery_status } : r)));
      showToast(`Marked ${row.household_head} as ${delivery_status}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Update failed', 'error');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pms/beneficiaries', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast('Beneficiary household added', 'success');
      setShowAdd(false);
      setForm({ ...form, household_head: '', house_no: '', phone: '', notes: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to save', 'error');
    }
  };

  const handleExport = () => {
    const token = localStorage.getItem('politix_token');
    fetch('/api/export/beneficiaries', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'amloda-beneficiaries.csv';
        a.click();
        URL.revokeObjectURL(url);
      });
  };

  const receivedCount = rows.filter((r) => r.delivery_status === 'Received').length;
  const pendingCount = rows.filter((r) => r.delivery_status === 'Pending' || r.delivery_status === 'In Verification').length;
  const issueCount = rows.filter((r) => r.delivery_status === 'Issue Reported').length;

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-6 max-w-[1340px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
            Labharthi Mapping · Welfare-to-Household Verification
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
            Scheme Beneficiaries Ledger
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer whitespace-nowrap">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" /> Add Household
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17] divide-x divide-[#EDE8DC] dark:divide-[#2A251F]">
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Total Mapped</span>
          <span className="font-display text-3xl font-medium">{rows.length}</span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Received</span>
          <span className="font-display text-3xl font-medium text-[#1D4E3E] dark:text-[#52A888]">{receivedCount}</span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Pending Follow-Up</span>
          <span className="font-display text-3xl font-medium text-[#9A5A12] dark:text-[#DDA052]">{pendingCount}</span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Issues Reported</span>
          <span className="font-display text-3xl font-medium text-[#9E3B2B] dark:text-[#D97362]">{issueCount}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select value={schemeFilter} onChange={(e) => setSchemeFilter(e.target.value)} className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]">
          <option value="All">All Schemes</option>
          {SCHEMES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={boothFilter} onChange={(e) => setBoothFilter(e.target.value)} className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]">
          <option value="All">All 12 Booths</option>
          {booths.map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number} — {b.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]">
          <option value="All">All Statuses</option>
          <option value="Received">Received</option>
          <option value="Pending">Pending</option>
          <option value="In Verification">In Verification</option>
          <option value="Issue Reported">Issue Reported</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#1F1D1A] dark:border-[#F2ECE1] font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] dark:text-[#A9A193]">
              <th className="py-3 px-4">Household</th>
              <th className="py-3 px-4">Booth / House</th>
              <th className="py-3 px-4">Scheme</th>
              <th className="py-3 px-4">Benefit</th>
              <th className="py-3 px-4">Assigned Worker</th>
              <th className="py-3 px-4 text-right">Delivery Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
            {loading ? (
              <tr><td colSpan={6} className="py-10 text-center text-[#857D71]">Loading…</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id} className="hover:bg-[#F6F3EC]/60 dark:hover:bg-[#23201B]">
                <td className="py-3 px-4">
                  <p className="font-semibold text-[#1F1D1A] dark:text-[#F2ECE1]">{r.household_head}</p>
                  <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">{r.phone}</p>
                </td>
                <td className="py-3 px-4 font-mono-num text-[12px]">
                  Booth #{r.booth_number} · {r.house_no}
                </td>
                <td className="py-3 px-4">
                  <p className="font-medium">{r.scheme_name}</p>
                  <p className="font-mono-num text-[10.5px] text-[#9A5A12] dark:text-[#DDA052]">{r.scheme_tier}</p>
                </td>
                <td className="py-3 px-4 font-mono-num text-[12px]">{r.benefit_amount}</td>
                <td className="py-3 px-4 text-[12.5px] text-[#524C44] dark:text-[#B3AA9C]">
                  {r.assigned_worker_name || 'Unassigned'}
                </td>
                <td className="py-3 px-4 text-right">
                  <select
                    aria-label={`Delivery status for ${r.household_head}`}
                    value={r.delivery_status}
                    onChange={(e) => handleStatusChange(r, e.target.value as any)}
                    className={`px-2.5 py-1 text-[11.5px] font-medium border bg-transparent cursor-pointer ${
                      r.delivery_status === 'Received'
                        ? 'border-[#1D4E3E] text-[#1D4E3E] dark:border-[#52A888] dark:text-[#52A888]'
                        : r.delivery_status === 'Issue Reported'
                        ? 'border-[#9E3B2B] text-[#9E3B2B] dark:border-[#D97362] dark:text-[#D97362]'
                        : 'border-[#9A5A12] text-[#9A5A12] dark:border-[#DDA052] dark:text-[#DDA052]'
                    }`}
                  >
                    <option value="Received">Received</option>
                    <option value="Pending">Pending</option>
                    <option value="In Verification">In Verification</option>
                    <option value="Issue Reported">Issue Reported</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAdd(false)} className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4">
            <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={(e) => e.stopPropagation()} onSubmit={handleAdd} className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">Add Beneficiary Household</h3>
                <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#857D71]" /></button>
              </div>
              <input required placeholder="Household head name" value={form.household_head} onChange={(e) => setForm({ ...form, household_head: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.booth_id} onChange={(e) => setForm({ ...form, booth_id: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {booths.map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number}</option>)}
                </select>
                <input placeholder="House No" value={form.house_no} onChange={(e) => setForm({ ...form, house_no: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
              </div>
              <select value={form.scheme_name} onChange={(e) => setForm({ ...form, scheme_name: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                {SCHEMES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.scheme_tier} onChange={(e) => setForm({ ...form, scheme_tier: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  <option>Central</option><option>State</option><option>Panchayat</option>
                </select>
                <input placeholder="Benefit amount" value={form.benefit_amount} onChange={(e) => setForm({ ...form, benefit_amount: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">Save</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
