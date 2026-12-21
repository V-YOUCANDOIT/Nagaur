import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { canLogTurnout } from '../../lib/rbac.ts';
import type { PollingBooth, VoterRecord } from '../../types/index.ts';
import { Check, AlertTriangle, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface WarRoomData {
  booths: (PollingBooth & { unvoted_supporters: number; latest_votes_polled: number })[];
  hourlyTrend: { slot_label: string; avg_turnout: number; total_polled: number }[];
  weakAlerts: (PollingBooth & { unvoted_supporters: number })[];
  unvotedSupportersList: VoterRecord[];
}

export const WarRoomView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { isDark } = useTheme();
  const allowTurnoutLog = canLogTurnout(user?.role);
  const [data, setData] = useState<WarRoomData | null>(null);
  const [loading, setLoading] = useState(true);
  const [boothFilter, setBoothFilter] = useState('All');
  const [turnoutForm, setTurnoutForm] = useState({
    booth_id: 'booth-101',
    slot_label: '17:00',
    votes_polled: 215,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<WarRoomData>('/api/pms/war-room');
      setData(res);
    } catch (e: any) {
      showToast(e.message || 'Failed to load war room', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleLogTurnout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ turnout_pct: number }>('/api/pms/turnout', {
        method: 'POST',
        body: JSON.stringify(turnoutForm),
      });
      showToast(`Logged ${turnoutForm.slot_label} turnout (${res.turnout_pct}%)`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to log turnout', 'error');
    }
  };

  const handleMarkVoted = async (v: VoterRecord) => {
    try {
      await apiRequest(`/api/pms/voters/${v.id}`, {
        method: 'PUT',
        body: JSON.stringify({ voted_today: 1 }),
      });
      showToast(`${v.full_name} marked Voted`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Could not update voter', 'error');
    }
  };

  const avgTurnout =
    data && data.booths.length > 0
      ? (
          data.booths.reduce((acc, b) => acc + (b.latest_turnout_pct || 0), 0) /
          data.booths.length
        ).toFixed(1)
      : '0.0';

  const unvotedFiltered = (data?.unvotedSupportersList || []).filter(
    (v) => boothFilter === 'All' || v.booth_id === boothFilter
  );

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1340px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em]">
            Election-Day War Room
          </h2>
          <p className="text-[13px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
            Live hourly turnout and unvoted supporter triage across Nagaur / Amloda booths.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Totals
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17] divide-x divide-[#EDE8DC] dark:divide-[#2A251F]">
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Avg Live Turnout</span>
          <span className="font-display text-3xl font-medium text-[#1D4E3E] dark:text-[#52A888]">{avgTurnout}%</span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Unvoted Supporters</span>
          <span className="font-display text-3xl font-medium text-[#9A5A12] dark:text-[#DDA052]">
            {data?.unvotedSupportersList.length || 0}
          </span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Weak-Booth Alerts</span>
          <span className="font-display text-3xl font-medium text-[#9E3B2B] dark:text-[#D97362]">
            {data?.weakAlerts.length || 0}
          </span>
        </div>
        <div className="px-5 py-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#625C53] block">Active Booths</span>
          <span className="font-display text-3xl font-medium">{data?.booths.length || 12}</span>
        </div>
      </div>

      {/* Hourly Trend + Log Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6">
          <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
            <h3 className="font-display text-xl font-medium">Hourly Village Turnout Curve</h3>
            <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193]">Average polling percentage across all 12 Amloda booths</p>
          </div>

          <div className="h-[240px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.hourlyTrend || []}>
                <CartesianGrid vertical={false} stroke={isDark ? '#2A251F' : '#EDE8DC'} strokeDasharray="3 3" />
                <XAxis dataKey="slot_label" stroke={isDark ? '#A9A193' : '#625C53'} fontSize={11} />
                <YAxis stroke={isDark ? '#A9A193' : '#625C53'} fontSize={11} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#1C1A17' : '#FFFEFB',
                    borderColor: isDark ? '#3E372F' : '#C9C0B0',
                    borderRadius: 0,
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avg_turnout"
                  name="Avg Turnout %"
                  stroke={isDark ? '#52A888' : '#1D4E3E'}
                  fill={isDark ? '#52A888' : '#1D4E3E'}
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <form
          onSubmit={handleLogTurnout}
          className="lg:col-span-4 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 space-y-4"
        >
          <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
            <h3 className="font-display text-xl font-medium">Log Hourly Turnout</h3>
            <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">
              {allowTurnoutLog ? 'Updates live booth polling percentage' : 'Read-only view for your role'}
            </p>
          </div>
          {!allowTurnoutLog && (
            <p className="text-[12px] text-[#9A5A12] dark:text-[#DDA052]">
              Only Booth/Campaign Managers and above may record polling-day turnout logs.
            </p>
          )}

          <div>
            <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Polling Booth</label>
            <select value={turnoutForm.booth_id} onChange={(e) => setTurnoutForm({ ...turnoutForm, booth_id: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]">
              {(data?.booths || []).map((b) => (
                <option key={b.id} value={b.id}>Booth #{b.booth_number} — {b.name} ({b.total_voters})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Time Slot</label>
              <select value={turnoutForm.slot_label} onChange={(e) => setTurnoutForm({ ...turnoutForm, slot_label: e.target.value })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num">
                <option>09:00</option><option>11:00</option><option>13:00</option><option>15:00</option><option>17:00</option><option>18:00</option>
              </select>
            </div>
            <div>
              <label className="block font-mono-num text-[10px] uppercase text-[#625C53] mb-1">Votes Polled</label>
              <input type="number" min={0} value={turnoutForm.votes_polled} onChange={(e) => setTurnoutForm({ ...turnoutForm, votes_polled: Number(e.target.value) })} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px] font-mono-num" />
            </div>
          </div>

          <button type="submit" className="w-full py-2.5 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[13px] font-medium cursor-pointer">
            Record Polling Snapshot
          </button>
        </form>
      </div>

      {/* Lower Split: Unvoted Supporter Triage & Weak-Booth Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
            <div>
              <h3 className="font-display text-2xl font-medium">Unvoted Supporter Triage (2 PM – 5 PM)</h3>
              <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">Active supporter households yet to cast ballots</p>
            </div>
            <select value={boothFilter} onChange={(e) => setBoothFilter(e.target.value)} className="px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[12px]">
              <option value="All">All Booths</option>
              {(data?.booths || []).map((b) => <option key={b.id} value={b.id}>Booth #{b.booth_number}</option>)}
            </select>
          </div>

          <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] max-h-[420px] overflow-y-auto pr-1">
            {loading ? (
              <p className="py-8 text-center text-[12.5px] text-[#857D71]">Loading triage queue…</p>
            ) : unvotedFiltered.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#1D4E3E] dark:text-[#52A888]">
                All flagged supporters in this view have voted.
              </p>
            ) : (
              unvotedFiltered.map((v) => (
                <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold truncate">{v.full_name}</p>
                    <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                      Booth #{v.booth_number} · House {v.house_no} · Panna #{v.panna_number || '—'} · {v.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMarkVoted(v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[11.5px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3 h-3" /> Mark Voted
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="pb-3 border-b border-[#9E3B2B] dark:border-[#D97362]">
            <h3 className="font-display text-2xl font-medium">Weak-Booth Alerts</h3>
            <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">Low turnout, vacant pannas, or coverage gaps</p>
          </div>

          <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24]">
            {(data?.weakAlerts || []).map((b) => (
              <div key={b.id} className="py-3.5 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#9E3B2B] dark:text-[#D97362] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-[16px] font-medium">
                      Booth #{b.booth_number} · {b.name}
                    </span>
                    <span className="font-mono-num text-[12px] font-semibold text-[#9E3B2B] dark:text-[#D97362]">
                      {b.latest_turnout_pct || 0}%
                    </span>
                  </div>
                  <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                    Hist {b.historical_turnout}% · Vacant Pannas: {b.vacant_pannas} · Unvoted Supporters: {b.unvoted_supporters}
                  </p>
                  <p className="text-[12px] text-[#524C44] dark:text-[#B3AA9C] mt-0.5">
                    In-charge: {b.incharge_name} ({b.incharge_phone})
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
