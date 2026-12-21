import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import type { GrievanceTicket, PollingBooth } from '../../types/index.ts';
import { Plus, Download, X } from 'lucide-react';

const CATEGORIES = ['Water', 'Streetlight', 'Road', 'Drainage', 'Electricity', 'Pension & Docs', 'Sanitation', 'Other'];

export const GrievancesView: React.FC = () => {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState<GrievanceTicket[]>([]);
  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState<GrievanceTicket | null>(null);
  const [noteText, setNoteText] = useState('');
  const [nextStatus, setNextStatus] = useState('In Progress');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Water',
    booth_id: 'booth-101',
    ward_number: 1,
    citizen_name: '',
    citizen_phone: '',
    description: '',
    priority: 'Medium',
  });

  const loadData = async () => {
    try {
      const params = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [list, ov] = await Promise.all([
        apiRequest<GrievanceTicket[]>(`/api/pms/grievances${params}`),
        apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview'),
      ]);
      setTickets(list);
      setBooths(ov.booths);
      if (selected) {
        const refreshed = list.find((t) => t.id === selected.id) || list[0] || null;
        setSelected(refreshed);
      } else if (list.length > 0) {
        setSelected(list[0]);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to load grievances', 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ ticket_no: string }>('/api/pms/grievances', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast(`Ticket ${res.ticket_no} created`, 'success');
      setShowAdd(false);
      setForm({ ...form, title: '', citizen_name: '', citizen_phone: '', description: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to create ticket', 'error');
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest(`/api/pms/grievances/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus, note: noteText }),
      });
      showToast(`Updated ${selected.ticket_no} to ${nextStatus}`, 'success');
      setNoteText('');
      loadData();
    } catch {
      showToast('Failed to update ticket', 'error');
    }
  };

  const handleExport = () => {
    const token = localStorage.getItem('politix_token');
    fetch('/api/export/grievances', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'amloda-grievances.csv';
        a.click();
        URL.revokeObjectURL(url);
      });
  };

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-6 max-w-[1340px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
            Two-Way Citizen Desk · Issue-to-Closure Log
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
            Grievance Redressal Tickets
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer whitespace-nowrap">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" /> Log Grievance
          </button>
        </div>
      </div>

      {/* Status Underline Filter */}
      <div className="flex flex-wrap items-center gap-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        {['All', 'Open', 'Assigned', 'In Progress', 'Resolved', 'Closed'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`pb-2.5 text-[12.5px] font-medium border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              statusFilter === s
                ? 'border-[#1D4E3E] dark:border-[#52A888] text-[#1D4E3E] dark:text-[#52A888]'
                : 'border-transparent text-[#625C53] dark:text-[#A9A193]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] border-y border-[#DFD9CD] dark:border-[#2F2A24]">
          {tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelected(t);
                setNextStatus(t.status);
              }}
              className={`w-full text-left py-4 px-3 transition-colors cursor-pointer ${
                selected?.id === t.id
                  ? 'bg-[#E9F0EC] dark:bg-[#1B2B25] border-l-2 border-[#1D4E3E] dark:border-[#52A888]'
                  : 'hover:bg-[#EDE8DC]/60 dark:hover:bg-[#1E1B17]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono-num text-[10.5px]">
                <span className="text-[#9A5A12] dark:text-[#DDA052] font-semibold">{t.ticket_no} · {t.category}</span>
                <span className={t.status === 'Resolved' || t.status === 'Closed' ? 'text-[#1D4E3E] dark:text-[#52A888]' : 'text-[#9E3B2B] dark:text-[#D97362]'}>
                  {t.status}
                </span>
              </div>
              <p className="font-display text-[17px] font-medium mt-1">{t.title}</p>
              <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                {t.citizen_name} · Booth #{t.booth_number || '—'} · {t.priority}
              </p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 space-y-5">
              <div className="pb-4 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
                <p className="font-mono-num text-[10.5px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
                  {selected.ticket_no} · {selected.category} · {selected.priority} Priority
                </p>
                <h3 className="font-display text-2xl font-medium mt-1">{selected.title}</h3>
                <p className="text-[13px] text-[#524C44] dark:text-[#B3AA9C] mt-2 leading-relaxed">{selected.description}</p>
                <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193] mt-2">
                  Citizen: {selected.citizen_name} ({selected.citizen_phone || '—'}) · Booth #{selected.booth_number || '—'} · Worker: {selected.assigned_to_name || 'Unassigned'}
                </p>
              </div>

              <div>
                <h4 className="font-mono-num text-[10.5px] uppercase tracking-[0.14em] text-[#625C53] mb-2">
                  Resolution Timeline
                </h4>
                <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] border-t border-[#EDE8DC] dark:border-[#2A251F]">
                  {(selected.updates || []).map((u) => (
                    <div key={u.id} className="py-2.5 text-[12.5px]">
                      <div className="flex justify-between gap-2 font-mono-num text-[10.5px] text-[#625C53]">
                        <span>{u.author_name} {u.status_change ? `→ ${u.status_change}` : ''}</span>
                        <span>{new Date(u.created_at).toLocaleDateString('en-IN')}</span>
                      </div>
                      <p className="mt-0.5 text-[#1F1D1A] dark:text-[#F2ECE1]">{u.note}</p>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handlePostUpdate} className="pt-4 border-t border-[#DFD9CD] dark:border-[#2F2A24] space-y-3">
                <div className="flex gap-3">
                  <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]">
                    <option value="Open">Open</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                  <input required placeholder="Add action note or closure confirmation…" value={noteText} onChange={(e) => setNoteText(e.target.value)} className="flex-1 px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
                </div>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">
                  Post Update
                </button>
              </form>
            </div>
          ) : (
            <div className="py-16 text-center text-[13px] text-[#625C53] border-y border-[#DFD9CD] dark:border-[#2F2A24]">
              Select a grievance ticket to view updates.
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAdd(false)} className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4">
            <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate} className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">Log Citizen Grievance</h3>
                <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#857D71]" /></button>
              </div>
              <input required placeholder="Short issue title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  <option>Low</option><option>Medium</option><option>High</option><option>Urgent</option>
                </select>
                <select value={form.booth_id} onChange={(e) => {
                  const b = booths.find((x) => x.id === e.target.value);
                  setForm({ ...form, booth_id: e.target.value, ward_number: b?.ward_number || 1 });
                }} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {booths.map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number}</option>)}
                </select>
                <input required placeholder="Citizen name" value={form.citizen_name} onChange={(e) => setForm({ ...form, citizen_name: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              </div>
              <input placeholder="Phone number" value={form.citizen_phone} onChange={(e) => setForm({ ...form, citizen_phone: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
              <textarea required rows={3} placeholder="Describe the issue and exact location…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 border border-[#C9C0B0] text-[12.5px] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">Create Ticket</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
