import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { canVerifyCheckins } from '../../lib/rbac.ts';
import type { FieldCheckin, LeaderPravas, CadreScorecardItem, PollingBooth } from '../../types/index.ts';
import { Plus, X, CheckCircle2, Camera } from 'lucide-react';

const MORCHAS = ['Main Wing', 'Yuva (Youth)', 'Mahila (Women)', 'Kisan (Farmers)', 'SC', 'ST', 'OBC', 'Minority'];
const PROGRAM_TYPES = [
  'Mann Ki Baat',
  'Seva Drive',
  'Cleanliness Drive',
  'Door-to-Door Sampark',
  'Booth Meeting',
  'Health Camp',
  'Flagship Outreach',
];

export const FieldActivityView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const allowVerify = canVerifyCheckins(user?.role);
  const [tab, setTab] = useState<'checkins' | 'pravas' | 'scorecards'>('checkins');
  const [checkins, setCheckins] = useState<FieldCheckin[]>([]);
  const [pravas, setPravas] = useState<LeaderPravas[]>([]);
  const [scorecards, setScorecards] = useState<CadreScorecardItem[]>([]);
  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCheckinModal, setShowCheckinModal] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [checkinForm, setCheckinForm] = useState({
    title: '',
    program_type: 'Booth Meeting',
    booth_id: 'booth-101',
    morcha: 'Main Wing',
    headcount: 25,
    notes: '',
    checkin_date: new Date().toISOString().split('T')[0],
  });

  const [showPravasModal, setShowPravasModal] = useState(false);
  const [pravasForm, setPravasForm] = useState({
    leader_name: '',
    leader_role: 'Sarpanch',
    booth_id: 'booth-104',
    morcha: 'Main Wing',
    visit_date: new Date().toISOString().split('T')[0],
    duration_hours: 2,
    meeting_minutes: '',
    grievances_raised: '',
    attendance: 30,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [fa, ov] = await Promise.all([
        apiRequest<{ checkins: FieldCheckin[]; pravas: LeaderPravas[]; scorecards: CadreScorecardItem[] }>('/api/pms/field-activity'),
        apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview'),
      ]);
      setCheckins(fa.checkins);
      setPravas(fa.pravas);
      setScorecards(fa.scorecards);
      setBooths(ov.booths);
    } catch (e: any) {
      showToast(e.message || 'Failed to load field activity', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmitCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(checkinForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (photoFile) fd.append('photo', photoFile);

      const token = localStorage.getItem('politix_token');
      const res = await fetch('/api/pms/field-checkins', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (!res.ok) throw new Error('Check-in upload failed');
      showToast('Photo check-in logged locally', 'success');
      setShowCheckinModal(false);
      setPhotoFile(null);
      setCheckinForm({ ...checkinForm, title: '', notes: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to log check-in', 'error');
    }
  };

  const handleVerifyCheckin = async (id: string) => {
    try {
      await apiRequest(`/api/pms/field-checkins/${id}/verify`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'Verified' }),
      });
      showToast('Field check-in verified', 'success');
      loadData();
    } catch {
      showToast('Verification failed', 'error');
    }
  };

  const handleSubmitPravas = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pms/pravas', {
        method: 'POST',
        body: JSON.stringify(pravasForm),
      });
      showToast('Pravas tour record saved', 'success');
      setShowPravasModal(false);
      setPravasForm({ ...pravasForm, leader_name: '', meeting_minutes: '', grievances_raised: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to save Pravas', 'error');
    }
  };

  const handleUpdatePravasStatus = async (id: string, followup_status: string) => {
    try {
      await apiRequest(`/api/pms/pravas/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ followup_status }),
      });
      showToast(`Follow-up set to ${followup_status}`, 'info');
      loadData();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-6 max-w-[1340px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
            Verifiable Proof · Check-Ins, Pravas & Accountability
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
            Field Activity & Pravas
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCheckinModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" /> Photo Check-In
          </button>
          <button
            type="button"
            onClick={() => setShowPravasModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Log Pravas
          </button>
        </div>
      </div>

      {/* Underline Sub-Navigation */}
      <div className="flex items-center gap-6 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        {[
          { id: 'checkins', label: `Photo Check-Ins (${checkins.length})` },
          { id: 'pravas', label: `Leader Pravas (${pravas.length})` },
          { id: 'scorecards', label: `Cadre Scorecards (${scorecards.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`pb-3 text-[13px] font-medium transition-colors border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              tab === item.id
                ? 'border-[#1D4E3E] dark:border-[#52A888] text-[#1D4E3E] dark:text-[#52A888]'
                : 'border-transparent text-[#625C53] dark:text-[#A9A193] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#857D71]">
          Loading field records…
        </div>
      ) : tab === 'checkins' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {checkins.map((c) => (
            <article key={c.id} className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] flex flex-col">
              <div className="aspect-[16/10] bg-[#E5DEC9] dark:bg-[#26221D] overflow-hidden border-b border-[#EDE8DC] dark:border-[#2A251F]">
                {c.photo_url ? (
                  <img
                    src={c.photo_url}
                    alt={c.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-mono-num text-[11px] text-[#857D71]">
                    No photo uploaded
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 font-mono-num text-[10px] uppercase tracking-[0.12em]">
                    <span className="text-[#9A5A12] dark:text-[#DDA052]">{c.program_type}</span>
                    <span className={c.status === 'Verified' ? 'text-[#1D4E3E] dark:text-[#52A888]' : 'text-[#9A5A12]'}>
                      {c.status}
                    </span>
                  </div>
                  <h3 className="font-display text-[19px] font-medium mt-1 leading-snug">{c.title}</h3>
                  <p className="text-[12.5px] text-[#524C44] dark:text-[#B3AA9C] mt-1.5 leading-relaxed">{c.notes}</p>
                </div>

                <div className="pt-3 border-t border-[#EDE8DC] dark:border-[#2A251F] flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-mono-num text-[#625C53] dark:text-[#A9A193]">
                    Booth #{c.booth_number || '—'} · {c.headcount} ppl · {c.morcha}
                  </span>
                  {c.status !== 'Verified' ? (
                    allowVerify ? (
                      <button
                        type="button"
                        onClick={() => handleVerifyCheckin(c.id)}
                        className="inline-flex items-center gap-1 text-[#1D4E3E] dark:text-[#52A888] font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#857D71]">Pending review</span>
                    )
                  ) : (
                    <span className="font-mono-num text-[10.5px] text-[#857D71]">{c.checkin_date}</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : tab === 'pravas' ? (
        <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17]">
          {pravas.map((p) => (
            <div key={p.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-display text-xl font-medium">{p.leader_name}</span>
                  <span className="text-[12px] text-[#9A5A12] dark:text-[#DDA052]">{p.leader_role} · {p.morcha}</span>
                  <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                    Booth #{p.booth_number || 'All'} · {p.visit_date} · {p.duration_hours} hrs · {p.attendance} attended
                  </span>
                </div>
                <p className="text-[13px] text-[#423D36] dark:text-[#C4BCB0] leading-relaxed">
                  <strong>Minutes:</strong> {p.meeting_minutes}
                </p>
                {p.grievances_raised && (
                  <p className="text-[12.5px] text-[#9E3B2B] dark:text-[#D97362]">
                    <strong>Local Issues Raised:</strong> {p.grievances_raised}
                  </p>
                )}
              </div>

              <select
                aria-label={`Follow-up status for ${p.leader_name}`}
                value={p.followup_status}
                onChange={(e) => handleUpdatePravasStatus(p.id, e.target.value)}
                className="px-3 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] bg-transparent text-[12px] font-medium shrink-0 cursor-pointer"
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#1F1D1A] dark:border-[#F2ECE1] font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53]">
                <th className="py-3 px-4">Cadre / Worker</th>
                <th className="py-3 px-4">Morcha</th>
                <th className="py-3 px-4 text-right">Tasks Done</th>
                <th className="py-3 px-4 text-right">Verified Check-Ins</th>
                <th className="py-3 px-4 text-right">Labharthi Verified</th>
                <th className="py-3 px-4 text-right">Activity Score</th>
                <th className="py-3 px-4 text-right">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
              {scorecards.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold">{s.full_name}</p>
                    <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193]">{s.role}</p>
                  </td>
                  <td className="py-3 px-4 text-[12.5px]">{s.morcha}</td>
                  <td className="py-3 px-4 text-right font-mono-num">{s.completed_tasks}</td>
                  <td className="py-3 px-4 text-right font-mono-num">{s.verified_checkins}</td>
                  <td className="py-3 px-4 text-right font-mono-num">{s.beneficiary_followups}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold">{s.score}</td>
                  <td className="py-3 px-4 text-right font-mono-num text-[11px] uppercase">
                    <span className={s.tier === 'Active' ? 'text-[#1D4E3E] dark:text-[#52A888]' : s.tier === 'Moderate' ? 'text-[#9A5A12] dark:text-[#DDA052]' : 'text-[#9E3B2B] dark:text-[#D97362]'}>
                      {s.tier}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Photo Check-In Modal */}
      <AnimatePresence>
        {showCheckinModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCheckinModal(false)} className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4">
            <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSubmitCheckin} className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">Upload Field Program Proof</h3>
                <button type="button" onClick={() => setShowCheckinModal(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#857D71]" /></button>
              </div>
              <input required placeholder="Event title (e.g., Ward 5 Cleanliness Drive)" value={checkinForm.title} onChange={(e) => setCheckinForm({ ...checkinForm, title: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="grid grid-cols-2 gap-3">
                <select value={checkinForm.program_type} onChange={(e) => setCheckinForm({ ...checkinForm, program_type: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {PROGRAM_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
                <select value={checkinForm.booth_id} onChange={(e) => setCheckinForm({ ...checkinForm, booth_id: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {booths.map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number}</option>)}
                </select>
                <select value={checkinForm.morcha} onChange={(e) => setCheckinForm({ ...checkinForm, morcha: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {MORCHAS.map((m) => <option key={m}>{m}</option>)}
                </select>
                <input type="number" min={1} placeholder="Headcount" value={checkinForm.headcount} onChange={(e) => setCheckinForm({ ...checkinForm, headcount: Number(e.target.value) })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
              </div>
              <div>
                <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Field Photo (stored locally)</label>
                <input type="file" accept="image/*" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} className="text-[12px] w-full" />
              </div>
              <textarea rows={2} placeholder="Brief summary & attendance notes…" value={checkinForm.notes} onChange={(e) => setCheckinForm({ ...checkinForm, notes: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCheckinModal(false)} className="px-4 py-2 border border-[#C9C0B0] text-[12.5px] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">Submit Check-In</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pravas Modal */}
      <AnimatePresence>
        {showPravasModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowPravasModal(false)} className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4">
            <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={(e) => e.stopPropagation()} onSubmit={handleSubmitPravas} className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">Log Leader Pravas Visit</h3>
                <button type="button" onClick={() => setShowPravasModal(false)} className="cursor-pointer"><X className="w-5 h-5 text-[#857D71]" /></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Leader name" value={pravasForm.leader_name} onChange={(e) => setPravasForm({ ...pravasForm, leader_name: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
                <input placeholder="Role / Office" value={pravasForm.leader_role} onChange={(e) => setPravasForm({ ...pravasForm, leader_role: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
                <select value={pravasForm.booth_id} onChange={(e) => setPravasForm({ ...pravasForm, booth_id: e.target.value })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
                  {booths.map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number}</option>)}
                </select>
                <input type="number" min={1} placeholder="Attendance" value={pravasForm.attendance} onChange={(e) => setPravasForm({ ...pravasForm, attendance: Number(e.target.value) })} className="px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
              </div>
              <textarea required rows={3} placeholder="Meeting minutes & booth observations…" value={pravasForm.meeting_minutes} onChange={(e) => setPravasForm({ ...pravasForm, meeting_minutes: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <input placeholder="Local grievances raised (optional)" value={pravasForm.grievances_raised} onChange={(e) => setPravasForm({ ...pravasForm, grievances_raised: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowPravasModal(false)} className="px-4 py-2 border border-[#C9C0B0] text-[12.5px] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">Save Pravas</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
