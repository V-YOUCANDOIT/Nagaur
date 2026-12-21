import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { canEditBooths } from '../../lib/rbac.ts';
import type { ShaktiKendra, PollingBooth, PannaItem } from '../../types/index.ts';
import { X, Edit3, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface PmsOverviewResponse {
  shaktiKendras: ShaktiKendra[];
  booths: PollingBooth[];
  totals: {
    shaktiKendras: number;
    booths: number;
    weakBooths: number;
    totalPannas: number;
    vacantPannas: number;
    totalVotersRoll: number;
  };
}

export const BoothPannaView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const allowEdit = canEditBooths(user?.role);
  const [data, setData] = useState<PmsOverviewResponse | null>(null);
  const [selectedSk, setSelectedSk] = useState<string>('All');
  const [selectedBooth, setSelectedBooth] = useState<PollingBooth | null>(null);
  const [pannas, setPannas] = useState<PannaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingPanna, setEditingPanna] = useState<PannaItem | null>(null);
  const [pannaForm, setPannaForm] = useState({
    pramukh_name: '',
    pramukh_phone: '',
    samiti_members: 3,
    status: 'Assigned' as PannaItem['status'],
  });
  const [editingBooth, setEditingBooth] = useState<PollingBooth | null>(null);
  const [boothForm, setBoothForm] = useState({
    incharge_name: '',
    incharge_phone: '',
    target_turnout: 78,
    status: 'Active' as PollingBooth['status'],
  });

  const loadOverview = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<PmsOverviewResponse>('/api/pms/overview');
      setData(res);
      const nextBooth = selectedBooth
        ? res.booths.find((b) => b.id === selectedBooth.id) || res.booths[0]
        : res.booths[0];
      if (nextBooth) {
        setSelectedBooth(nextBooth);
        const pList = await apiRequest<PannaItem[]>(`/api/pms/booths/${nextBooth.id}/pannas`);
        setPannas(pList);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to load booth hierarchy', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleSelectBooth = async (booth: PollingBooth) => {
    setSelectedBooth(booth);
    try {
      const pList = await apiRequest<PannaItem[]>(`/api/pms/booths/${booth.id}/pannas`);
      setPannas(pList);
    } catch {
      showToast('Could not load pannas', 'error');
    }
  };

  const openEditPanna = (p: PannaItem) => {
    setEditingPanna(p);
    setPannaForm({
      pramukh_name: p.pramukh_name || '',
      pramukh_phone: p.pramukh_phone || '',
      samiti_members: p.samiti_members || 3,
      status: p.pramukh_name ? p.status : 'Assigned',
    });
  };

  const handleSavePanna = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPanna || !selectedBooth) return;
    try {
      await apiRequest(`/api/pms/pannas/${editingPanna.id}`, {
        method: 'PUT',
        body: JSON.stringify(pannaForm),
      });
      showToast(`Panna #${editingPanna.panna_number} updated`, 'success');
      setEditingPanna(null);
      await loadOverview();
    } catch (err: any) {
      showToast(err.message || 'Failed to update panna', 'error');
    }
  };

  const openEditBooth = (b: PollingBooth) => {
    setEditingBooth(b);
    setBoothForm({
      incharge_name: b.incharge_name || '',
      incharge_phone: b.incharge_phone || '',
      target_turnout: b.target_turnout || 78,
      status: b.status,
    });
  };

  const handleSaveBooth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooth) return;
    try {
      await apiRequest(`/api/pms/booths/${editingBooth.id}`, {
        method: 'PUT',
        body: JSON.stringify(boothForm),
      });
      showToast(`Booth #${editingBooth.booth_number} updated`, 'success');
      setEditingBooth(null);
      await loadOverview();
    } catch (err: any) {
      showToast(err.message || 'Failed to update booth', 'error');
    }
  };

  const visibleBooths = (data?.booths || []).filter(
    (b) => selectedSk === 'All' || b.shakti_kendra_id === selectedSk
  );

  if (loading && !data) {
    return (
      <div className="p-10 text-center font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#857D71]">
        Loading Shakti Kendra & Booth Ledger…
      </div>
    );
  }

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1340px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
            Organization Hierarchy · Ward → Shakti Kendra → Booth → Panna
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
            Booth & Panna Pramukh Directory
          </h2>
        </div>

        <div className="flex items-center gap-5 font-mono-num text-[12px] text-[#625C53] dark:text-[#A9A193] shrink-0">
          <span>
            <strong className="text-[#1F1D1A] dark:text-[#F2ECE1]">{data?.totals.booths || 0}</strong> Booths
          </span>
          <span>
            <strong className="text-[#1D4E3E] dark:text-[#52A888]">{(data?.totals.totalPannas || 0) - (data?.totals.vacantPannas || 0)}</strong>/{data?.totals.totalPannas || 0} Pannas Filled
          </span>
          <span className="text-[#9E3B2B] dark:text-[#D97362]">
            <strong>{data?.totals.weakBooths || 0}</strong> Weak Booths
          </span>
        </div>
      </div>

      {/* Shakti Kendra Filter Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17] divide-y md:divide-y-0 md:divide-x divide-[#EDE8DC] dark:divide-[#2A251F]">
        <button
          type="button"
          onClick={() => setSelectedSk('All')}
          className={`p-4 text-left transition-colors cursor-pointer ${
            selectedSk === 'All'
              ? 'bg-[#E9F0EC] dark:bg-[#1B2B25]'
              : 'hover:bg-[#F6F3EC] dark:hover:bg-[#23201B]'
          }`}
        >
          <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193]">
            All Sectors
          </span>
          <p className="font-display text-lg font-medium mt-1">All 3 Shakti Kendras</p>
          <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#9E9587] mt-0.5">
            {data?.totals.totalVotersRoll.toLocaleString('en-IN')} total electors
          </p>
        </button>

        {data?.shaktiKendras.map((sk) => (
          <button
            key={sk.id}
            type="button"
            onClick={() => setSelectedSk(sk.id)}
            className={`p-4 text-left transition-colors cursor-pointer ${
              selectedSk === sk.id
                ? 'bg-[#E9F0EC] dark:bg-[#1B2B25]'
                : 'hover:bg-[#F6F3EC] dark:hover:bg-[#23201B]'
            }`}
          >
            <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
              {sk.code} · {sk.sector} Sector
            </span>
            <p className="font-display text-[17px] font-medium mt-1 truncate">{sk.name}</p>
            <p className="text-[11.5px] text-[#625C53] dark:text-[#9E9587] mt-0.5 truncate">
              {sk.incharge_name} · {sk.booth_count} booths · {sk.total_voters} electors
            </p>
          </button>
        ))}
      </div>

      {/* Main Split: Booth List + Selected Booth Panna Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <div className="pb-2.5 border-b border-[#1F1D1A] dark:border-[#F2ECE1] flex items-center justify-between">
            <h3 className="font-display text-xl font-medium">Polling Booths</h3>
            <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
              {visibleBooths.length} shown
            </span>
          </div>

          <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] max-h-[620px] overflow-y-auto pr-1">
            {visibleBooths.map((b) => {
              const isSelected = selectedBooth?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectBooth(b)}
                  className={`w-full text-left py-3.5 px-3 -mx-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E9F0EC] dark:bg-[#1B2B25] border-l-2 border-[#1D4E3E] dark:border-[#52A888]'
                      : 'hover:bg-[#EDE8DC]/60 dark:hover:bg-[#1E1B17]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono-num text-[12px] font-semibold text-[#1D4E3E] dark:text-[#52A888]">
                          #{b.booth_number}
                        </span>
                        <span className="font-display text-[16px] font-medium truncate">
                          {b.name}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5 truncate">
                        Ward {b.ward_number} · {b.incharge_name}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num text-[10px] uppercase tracking-[0.1em] shrink-0 mt-1 ${
                        b.status === 'Weak'
                          ? 'text-[#9E3B2B] dark:text-[#D97362] font-semibold'
                          : b.status === 'Watchlist'
                          ? 'text-[#9A5A12] dark:text-[#DDA052]'
                          : 'text-[#1D4E3E] dark:text-[#52A888]'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 mt-2 font-mono-num text-[10.5px] text-[#625C53] dark:text-[#9E9587]">
                    <span>{b.assigned_pannas}/{b.panna_count} pannas</span>
                    <span>Hist {b.historical_turnout}%</span>
                    <span>Target {b.target_turnout}%</span>
                    {(b.open_grievances || 0) > 0 && (
                      <span className="text-[#9E3B2B] dark:text-[#D97362]">
                        {b.open_grievances} issue
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Booth Details + Panna Samiti Table */}
        <div className="lg:col-span-7">
          {selectedBooth ? (
            <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
                <div>
                  <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
                    Booth #{selectedBooth.booth_number} · Ward {selectedBooth.ward_number} · {selectedBooth.shakti_kendra_name}
                  </p>
                  <h3 className="font-display text-2xl font-medium mt-1">
                    {selectedBooth.name}
                  </h3>
                  <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                    {selectedBooth.building}
                  </p>
                </div>

                {allowEdit && (
                  <button
                    type="button"
                    onClick={() => openEditBooth(selectedBooth)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] hover:border-[#1D4E3E] dark:hover:border-[#52A888] text-[12px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Booth
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#EDE8DC] dark:divide-[#2A251F] border-y border-[#EDE8DC] dark:border-[#2A251F] py-3">
                <div className="px-3 first:pl-0">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Electors
                  </span>
                  <span className="font-display text-2xl font-medium">{selectedBooth.total_voters}</span>
                </div>
                <div className="px-3">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Prev Turnout
                  </span>
                  <span className="font-display text-2xl font-medium">{selectedBooth.historical_turnout}%</span>
                </div>
                <div className="px-3">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Target
                  </span>
                  <span className="font-display text-2xl font-medium text-[#1D4E3E] dark:text-[#52A888]">
                    {selectedBooth.target_turnout}%
                  </span>
                </div>
                <div className="px-3">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    In-Charge
                  </span>
                  <span className="text-[13px] font-semibold block truncate mt-1">
                    {selectedBooth.incharge_name}
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[#857D71]">
                    {selectedBooth.incharge_phone}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193]">
                    Electoral Roll Pages (Panna Samiti Assignment)
                  </h4>
                  <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                    {pannas.length} pages
                  </span>
                </div>

                <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] border-t border-[#EDE8DC] dark:border-[#2A251F]">
                  {pannas.map((p) => {
                    const isVacant = p.status === 'Vacant';
                    return (
                      <div
                        key={p.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5">
                            {isVacant ? (
                              <AlertTriangle className="w-4 h-4 text-[#9E3B2B] dark:text-[#D97362] shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-[#1D4E3E] dark:text-[#52A888] shrink-0" />
                            )}
                            <span className="font-display text-[16.5px] font-medium">
                              Panna #{p.panna_number}
                            </span>
                            <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                              Sl. {p.serial_from}–{p.serial_to} · {p.voter_count} voters · {p.family_count} families
                            </span>
                          </div>

                          <div className="mt-1 pl-6 text-[12.5px] text-[#524C44] dark:text-[#B3AA9C]">
                            {isVacant ? (
                              <span className="text-[#9E3B2B] dark:text-[#D97362] font-medium">
                                Vacant — assign a Panna Pramukh immediately
                              </span>
                            ) : (
                              <span className="inline-flex flex-wrap items-center gap-x-2">
                                <strong className="text-[#1F1D1A] dark:text-[#F2ECE1]">{p.pramukh_name}</strong>
                                <span className="font-mono-num text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
                                  {p.pramukh_phone}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11.5px] text-[#1D4E3E] dark:text-[#52A888]">
                                  <Users className="w-3 h-3" /> {p.samiti_members} samiti
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        {allowEdit && (
                          <button
                            type="button"
                            onClick={() => openEditPanna(p)}
                            className={`px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              isVacant
                                ? 'bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916]'
                                : 'border border-[#C9C0B0] dark:border-[#3E372F] hover:border-[#1D4E3E] dark:hover:border-[#52A888]'
                            }`}
                          >
                            {isVacant ? 'Assign Pramukh' : 'Update'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Edit Panna Modal */}
      <AnimatePresence>
        {editingPanna && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditingPanna(null)}
            className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSavePanna}
              className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4"
            >
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <div>
                  <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
                    Booth #{selectedBooth?.booth_number}
                  </p>
                  <h3 className="font-display text-xl font-medium">
                    Assign Panna #{editingPanna.panna_number}
                  </h3>
                </div>
                <button type="button" onClick={() => setEditingPanna(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#857D71]" />
                </button>
              </div>

              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                  Panna Pramukh Name
                </label>
                <input
                  type="text"
                  value={pannaForm.pramukh_name}
                  onChange={(e) => setPannaForm({ ...pannaForm, pramukh_name: e.target.value })}
                  placeholder="Enter full name"
                  className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="text"
                    value={pannaForm.pramukh_phone}
                    onChange={(e) => setPannaForm({ ...pannaForm, pramukh_phone: e.target.value })}
                    placeholder="98290-xxxxx"
                    className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                    Samiti Size
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={pannaForm.samiti_members}
                    onChange={(e) => setPannaForm({ ...pannaForm, samiti_members: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                  Page Status
                </label>
                <select
                  value={pannaForm.status}
                  onChange={(e) => setPannaForm({ ...pannaForm, status: e.target.value as any })}
                  className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]"
                >
                  <option value="Active">Active</option>
                  <option value="Assigned">Assigned</option>
                  <option value="Vacant">Vacant</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPanna(null)}
                  className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer"
                >
                  Save Assignment
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Booth Modal */}
      <AnimatePresence>
        {editingBooth && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditingBooth(null)}
            className="fixed inset-0 z-50 bg-[#141311]/70 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveBooth}
              className="w-full max-w-md bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-4"
            >
              <div className="flex items-start justify-between pb-3 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <h3 className="font-display text-xl font-medium">
                  Booth #{editingBooth.booth_number} Settings
                </h3>
                <button type="button" onClick={() => setEditingBooth(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#857D71]" />
                </button>
              </div>

              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                  Booth In-Charge
                </label>
                <input
                  type="text"
                  value={boothForm.incharge_name}
                  onChange={(e) => setBoothForm({ ...boothForm, incharge_name: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={boothForm.incharge_phone}
                    onChange={(e) => setBoothForm({ ...boothForm, incharge_phone: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                    Target Turnout %
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={100}
                    value={boothForm.target_turnout}
                    onChange={(e) => setBoothForm({ ...boothForm, target_turnout: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                  Booth Health Status
                </label>
                <select
                  value={boothForm.status}
                  onChange={(e) => setBoothForm({ ...boothForm, status: e.target.value as any })}
                  className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]"
                >
                  <option value="Active">Active</option>
                  <option value="Watchlist">Watchlist</option>
                  <option value="Weak">Weak</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingBooth(null)} className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium cursor-pointer">
                  Save Booth
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
