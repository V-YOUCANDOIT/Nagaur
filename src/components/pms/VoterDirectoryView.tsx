import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { canImportEciPdf } from '../../lib/rbac.ts';
import { EciPdfImportModal } from './EciPdfImportModal.tsx';
import type { VoterRecord, PollingBooth } from '../../types/index.ts';
import { Search, Plus, Printer, Check, X, Download, FileUp } from 'lucide-react';

export const VoterDirectoryView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const allowPdfImport = canImportEciPdf(user?.role);
  const [showPdfImport, setShowPdfImport] = useState(false);
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [search, setSearch] = useState('');
  const [boothFilter, setBoothFilter] = useState('All');
  const [sentimentFilter, setSentimentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [slipFamily, setSlipFamily] = useState<VoterRecord[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    booth_id: 'booth-101',
    family_id: '',
    house_no: '',
    epic_no: '',
    full_name: '',
    guardian_name: '',
    age: 30,
    gender: 'Male',
    phone: '',
    social_tag: 'OBC',
    sentiment: 'Undecided',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (boothFilter !== 'All') params.set('booth_id', boothFilter);
      if (sentimentFilter !== 'All') params.set('sentiment', sentimentFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const [vList, ov] = await Promise.all([
        apiRequest<VoterRecord[]>(`/api/pms/voters?${params.toString()}`),
        apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview'),
      ]);
      setVoters(vList);
      setBooths(ov.booths);
    } catch (e: any) {
      showToast(e.message || 'Failed to load voter directory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [boothFilter, sentimentFilter, statusFilter]);

  const families = useMemo(() => {
    const map = new Map<string, VoterRecord[]>();
    voters.forEach((v) => {
      const list = map.get(v.family_id) || [];
      list.push(v);
      map.set(v.family_id, list);
    });
    return Array.from(map.entries());
  }, [voters]);

  const handleSentimentChange = async (voter: VoterRecord, sentiment: VoterRecord['sentiment']) => {
    try {
      await apiRequest(`/api/pms/voters/${voter.id}`, {
        method: 'PUT',
        body: JSON.stringify({ sentiment }),
      });
      setVoters((prev) => prev.map((v) => (v.id === voter.id ? { ...v, sentiment } : v)));
      showToast(`Updated ${voter.full_name} to ${sentiment}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Update failed', 'error');
    }
  };

  const handleToggleVoted = async (voter: VoterRecord) => {
    const next = voter.voted_today ? 0 : 1;
    try {
      await apiRequest(`/api/pms/voters/${voter.id}`, {
        method: 'PUT',
        body: JSON.stringify({ voted_today: next }),
      });
      setVoters((prev) => prev.map((v) => (v.id === voter.id ? { ...v, voted_today: next } : v)));
      showToast(next ? `${voter.full_name} marked Voted` : `Cleared voted flag`, 'info');
    } catch (e: any) {
      showToast(e.message || 'Update failed', 'error');
    }
  };

  const handleAddVoter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pms/voters', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast('Voter record added to local ledger', 'success');
      setShowAdd(false);
      setForm({
        booth_id: 'booth-101',
        family_id: '',
        house_no: '',
        epic_no: '',
        full_name: '',
        guardian_name: '',
        age: 30,
        gender: 'Male',
        phone: '',
        social_tag: 'OBC',
        sentiment: 'Undecided',
      });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to add voter', 'error');
    }
  };

  const handleDownloadCsv = () => {
    const token = localStorage.getItem('politix_token');
    fetch('/api/export/voters', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'amloda-voters.csv';
        a.click();
        URL.revokeObjectURL(url);
      });
  };

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-6 max-w-[1340px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em]">
            Voter & Household Directory
          </h2>
          <p className="text-[13px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
            Family-grouped electoral roll, sentiment tagging, and printable voter slips (Parchi).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {allowPdfImport && (
            <button
              type="button"
              onClick={() => setShowPdfImport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#9A5A12] dark:border-[#DDA052] text-[#9A5A12] dark:text-[#DDA052] text-[12px] font-medium cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import ECI PDF
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Voter
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-[#EDE8DC] dark:border-[#2A251F]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadData();
          }}
          className="relative flex-1 min-w-[220px]"
        >
          <Search className="w-4 h-4 text-[#857D71] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, EPIC, house no, family ID, or social tag…"
            className="w-full pl-9 pr-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]"
          />
        </form>

        <select
          value={boothFilter}
          onChange={(e) => setBoothFilter(e.target.value)}
          className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]"
        >
          <option value="All">All 12 Booths</option>
          {booths.map((b) => (
            <option key={b.id} value={b.id}>
              Booth #{b.booth_number} — {b.name}
            </option>
          ))}
        </select>

        <select
          value={sentimentFilter}
          onChange={(e) => setSentimentFilter(e.target.value)}
          className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]"
        >
          <option value="All">All Sentiments</option>
          <option value="Supporter">Supporter</option>
          <option value="Undecided">Undecided</option>
          <option value="Opponent">Opponent</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px]"
        >
          <option value="All">All Status</option>
          <option value="Active">Active</option>
          <option value="Migrated">Migrated</option>
          <option value="Deceased">Deceased</option>
        </select>
      </div>

      {/* Summary line */}
      <div className="flex flex-wrap items-center gap-6 font-mono-num text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
        <span>{families.length} Households</span>
        <span>{voters.length} Voters</span>
        <span className="text-[#1D4E3E] dark:text-[#52A888]">
          {voters.filter((v) => v.sentiment === 'Supporter').length} Supporters
        </span>
        <span className="text-[#9A5A12] dark:text-[#DDA052]">
          {voters.filter((v) => v.sentiment === 'Undecided').length} Undecided
        </span>
        <span>
          {voters.filter((v) => v.voted_today === 1).length} Voted Today
        </span>
      </div>

      {/* Family Ledger */}
      {loading ? (
        <div className="py-12 text-center font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#857D71]">
          Loading household directory…
        </div>
      ) : families.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-[#625C53] border-y border-[#DFD9CD] dark:border-[#2F2A24]">
          No voter records match your filters.
        </div>
      ) : (
        <div className="space-y-6">
          {families.map(([famId, members]) => {
            const first = members[0];
            return (
              <section
                key={famId}
                className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24]"
              >
                <div className="px-5 py-3 bg-[#EDE8DC]/55 dark:bg-[#23201B] border-b border-[#DFD9CD] dark:border-[#2F2A24] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="font-mono-num text-[11.5px] font-semibold text-[#1D4E3E] dark:text-[#52A888]">
                      {famId}
                    </span>
                    <span className="font-display text-[17px] font-medium">
                      House {first.house_no}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                      Booth #{first.booth_number} · Ward {first.ward_number} · Panna #{first.panna_number || '—'} · {first.social_tag}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSlipFamily(members)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Voter Slip (Parchi)
                  </button>
                </div>

                <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
                  {members.map((v) => (
                    <div
                      key={v.id}
                      className="px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5">
                          <span className="text-[14px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1]">
                            {v.full_name}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                            {v.epic_no} · {v.age} {v.gender[0]}
                          </span>
                          {v.voter_status !== 'Active' && (
                            <span className="font-mono-num text-[10px] uppercase text-[#9E3B2B] dark:text-[#D97362] font-semibold">
                              [{v.voter_status}]
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                          {v.guardian_name || '—'} {v.phone ? `· ${v.phone}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Sentiment for ${v.full_name}`}
                          value={v.sentiment}
                          onChange={(e) => handleSentimentChange(v, e.target.value as any)}
                          className={`px-2.5 py-1 text-[11.5px] font-medium border bg-transparent cursor-pointer ${
                            v.sentiment === 'Supporter'
                              ? 'border-[#1D4E3E] text-[#1D4E3E] dark:border-[#52A888] dark:text-[#52A888]'
                              : v.sentiment === 'Opponent'
                              ? 'border-[#9E3B2B] text-[#9E3B2B] dark:border-[#D97362] dark:text-[#D97362]'
                              : 'border-[#C9C0B0] text-[#625C53] dark:border-[#3E372F] dark:text-[#A9A193]'
                          }`}
                        >
                          <option value="Supporter">Supporter</option>
                          <option value="Undecided">Undecided</option>
                          <option value="Opponent">Opponent</option>
                        </select>

                        {v.voter_status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => handleToggleVoted(v)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              v.voted_today
                                ? 'bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916]'
                                : 'border border-[#C9C0B0] dark:border-[#3E372F] hover:border-[#1D4E3E] dark:hover:border-[#52A888]'
                            }`}
                          >
                            {v.voted_today ? (
                              <>
                                <Check className="w-3 h-3" /> Voted
                              </>
                            ) : (
                              'Mark Voted'
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Printable Digital Voter Slip (Parchi) Modal */}
      <AnimatePresence>
        {slipFamily && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSlipFamily(null)}
            className="fixed inset-0 z-50 bg-[#141311]/75 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#FFFEFB] text-[#1F1D1A] border-2 border-[#1F1D1A] p-6 sm:p-7"
            >
              <div className="flex items-start justify-between border-b-2 border-[#1F1D1A] pb-3">
                <div>
                  <p className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#9A5A12]">
                    Digital Voter Slip · मतदाता पर्ची
                  </p>
                  <h3 className="font-display text-2xl font-medium mt-0.5">
                    Gram Panchayat Amloda
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSlipFamily(null)}
                  className="text-[#625C53] hover:text-[#1F1D1A] cursor-pointer print:hidden"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 py-4 border-b border-[#DFD9CD] text-[12.5px]">
                <div>
                  <span className="font-mono-num text-[10px] uppercase text-[#625C53] block">Polling Booth</span>
                  <strong>#{slipFamily[0].booth_number} — {slipFamily[0].booth_name}</strong>
                </div>
                <div>
                  <span className="font-mono-num text-[10px] uppercase text-[#625C53] block">Building</span>
                  <strong>{slipFamily[0].booth_building || 'Panchayat School Hall'}</strong>
                </div>
                <div>
                  <span className="font-mono-num text-[10px] uppercase text-[#625C53] block">Family / House</span>
                  <strong className="font-mono-num">{slipFamily[0].family_id} · {slipFamily[0].house_no}</strong>
                </div>
                <div>
                  <span className="font-mono-num text-[10px] uppercase text-[#625C53] block">Ward / Panna</span>
                  <strong className="font-mono-num">Ward {slipFamily[0].ward_number} · Panna #{slipFamily[0].panna_number || '—'}</strong>
                </div>
              </div>

              <table className="w-full text-left text-[12.5px] mt-4 border-collapse">
                <thead>
                  <tr className="border-b border-[#1F1D1A] font-mono-num text-[10px] uppercase text-[#625C53]">
                    <th className="py-1.5">Voter Name</th>
                    <th className="py-1.5">EPIC No</th>
                    <th className="py-1.5 text-right">Age / Sex</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DC]">
                  {slipFamily.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 font-medium">{m.full_name}</td>
                      <td className="py-2 font-mono-num text-[11.5px]">{m.epic_no}</td>
                      <td className="py-2 font-mono-num text-right text-[11.5px]">
                        {m.age} / {m.gender[0]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <p className="font-mono-num text-[10px] text-[#625C53] mt-5 pt-3 border-t border-[#DFD9CD]">
                Bring valid photo ID · Polling Hours: 07:00 AM – 06:00 PM · Local Reference Slip
              </p>

              <div className="flex justify-end gap-2 mt-4 print:hidden">
                <button
                  type="button"
                  onClick={() => setSlipFamily(null)}
                  className="px-4 py-2 border border-[#C9C0B0] text-[12.5px] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] text-[#FFFEFB] text-[12.5px] font-medium cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Parchi
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Voter Modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowAdd(false)}
            className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAddVoter}
              className="w-full max-w-lg bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4"
            >
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">Add Voter Record</h3>
                <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#857D71]" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Full Name</label>
                  <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Guardian</label>
                  <input value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Booth</label>
                  <select value={form.booth_id} onChange={(e) => setForm({ ...form, booth_id: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                    {booths.map((b) => (
                      <option key={b.id} value={b.id}>Booth #{b.booth_number} — {b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">EPIC ID</label>
                  <input value={form.epic_no} onChange={(e) => setForm({ ...form, epic_no: e.target.value })} placeholder="AML-101-099" className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Family ID</label>
                  <input value={form.family_id} onChange={(e) => setForm({ ...form, family_id: e.target.value })} placeholder="FAM-101-1" className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">House No</label>
                  <input value={form.house_no} onChange={(e) => setForm({ ...form, house_no: e.target.value })} placeholder="1A-44" className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Age & Gender</label>
                  <div className="flex gap-2">
                    <input type="number" min={18} max={110} value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="w-20 px-2 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
                    <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="flex-1 px-2 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                      <option>Male</option>
                      <option>Female</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Social Tag</label>
                  <select value={form.social_tag} onChange={(e) => setForm({ ...form, social_tag: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                    <option>General</option>
                    <option>OBC</option>
                    <option>SC</option>
                    <option>ST</option>
                    <option>Minority</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">Save Voter</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      <EciPdfImportModal
        open={showPdfImport}
        onClose={() => setShowPdfImport(false)}
        booths={booths}
        onCommitted={loadData}
      />
    </div>
  );
};
