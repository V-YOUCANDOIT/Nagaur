import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { canAccessTab } from '../../lib/rbac.ts';
import {
  AMLODA_IMAGES,
  AMLODA_VILLAGE_INFO,
  AMLODA_SHOWCASE_TILES,
} from '../../assets/amlodaAssets.ts';
import { InfiniteTileShow } from '../common/InfiniteTileShow.tsx';
import {
  ArrowUpRight,
  CheckCircle,
  XCircle,
  MapPin,
  Flag,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';

interface DashboardStats {
  metrics: {
    totalMembers: number;
    activeVolunteers: number;
    totalCampaigns: number;
    activeCampaigns: number;
    completedCampaigns: number;
    upcomingEvents: number;
    totalSurveys: number;
    totalResponses: number;
    totalUnits: number;
    pendingTasks: number;
    totalApprovedExpenditure: number;
    totalAllocatedBudget: number;
    pendingApprovalsCount: number;
  };
  charts: {
    campaignBudgets: { id: string; title: string; budget_allocated: number; spent: number }[];
    taskStats: { status: string; count: number }[];
    eventStats: { month: string; count: number }[];
  };
  recentActivities: {
    id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    details: string;
    created_at: string;
    user_name: string;
  }[];
  nextEvents: {
    id: string;
    title: string;
    category: string;
    date_time: string;
    venue: string;
    expected_attendance: number;
  }[];
  pendingExpenses: {
    id: string;
    title: string;
    amount: number;
    category: string;
    transaction_date: string;
    submitter_name: string;
    campaign_title: string;
  }[];
}

const CHART_COLORS_LIGHT = ['#1D4E3E', '#B4691D', '#5F7E72', '#9E3B2B', '#8C8477'];
const CHART_COLORS_DARK = ['#52A888', '#DDA052', '#7BA596', '#D97362', '#A9A193'];

export const DashboardView: React.FC<{ onNavigate: (tab: any) => void }> = ({
  onNavigate,
}) => {
  const { user, canManageFinances } = useAuth();
  const { showToast } = useToast();
  const { isDark } = useTheme();
  const [data, setData] = useState<DashboardStats | null>(null);
  const [pmsTotals, setPmsTotals] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const [res, pms] = await Promise.all([
        apiRequest<DashboardStats>('/api/dashboard/stats'),
        apiRequest<{ totals: any }>('/api/pms/overview').catch(() => null),
      ]);
      setData(res);
      if (pms?.totals) setPmsTotals(pms.totals);
    } catch (e: any) {
      showToast(e.message || 'Failed to load dashboard metrics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleQuickApproveExpense = async (id: string, title: string) => {
    try {
      await apiRequest(`/api/expenses/${id}/review`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'Approved',
          approval_notes: 'Approved via Amloda Executive Desk',
        }),
      });
      showToast(`Expense "${title}" approved`, 'success');
      fetchStats();
    } catch (e: any) {
      showToast(e.message || 'Approval failed', 'error');
    }
  };

  const handleQuickRejectExpense = async (id: string, title: string) => {
    try {
      await apiRequest(`/api/expenses/${id}/review`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'Rejected',
          approval_notes: 'Rejected via Amloda Executive Desk',
        }),
      });
      showToast(`Expense "${title}" rejected`, 'warning');
      fetchStats();
    } catch (e: any) {
      showToast(e.message || 'Rejection failed', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 flex items-center justify-center min-h-[420px]">
        <div className="text-center">
          <div className="font-display text-2xl text-[#1D4E3E] dark:text-[#52A888] animate-slow-drift">
            अमलोदा
          </div>
          <p className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#857D71] mt-2">
            Compiling village figures…
          </p>
        </div>
      </div>
    );
  }

  const m = data?.metrics || {
    totalMembers: 0,
    activeVolunteers: 0,
    totalCampaigns: 0,
    activeCampaigns: 0,
    completedCampaigns: 0,
    upcomingEvents: 0,
    totalSurveys: 0,
    totalResponses: 0,
    totalUnits: 0,
    pendingTasks: 0,
    totalApprovedExpenditure: 0,
    totalAllocatedBudget: 0,
    pendingApprovalsCount: 0,
  };

  const palette = isDark ? CHART_COLORS_DARK : CHART_COLORS_LIGHT;

  const kpis = [
    {
      label: 'Council & Sevaks',
      value: `${m.totalMembers}`,
      detail: `${m.activeVolunteers} active on field`,
      tab: 'volunteers',
    },
    {
      label: 'Village Projects',
      value: `${m.totalCampaigns}`,
      detail: `${m.activeCampaigns} ongoing · ${m.completedCampaigns} done`,
      tab: 'campaigns',
    },
    {
      label: 'Sabha & Camps',
      value: `${m.upcomingEvents}`,
      detail: 'Upcoming gatherings',
      tab: 'events',
    },
    {
      label: 'Survey Replies',
      value: `${m.totalResponses}`,
      detail: `Across ${m.totalSurveys} surveys`,
      tab: 'surveys',
    },
    {
      label: 'Wards & Units',
      value: `${AMLODA_VILLAGE_INFO.wardsCount}`,
      detail: `${m.totalUnits} local committees`,
      tab: 'units',
    },
    {
      label: 'Disbursed Spend',
      value: `₹${(m.totalApprovedExpenditure / 1000).toFixed(1)}k`,
      detail: `of ₹${(m.totalAllocatedBudget / 1000).toFixed(1)}k grant`,
      tab: 'finances',
      accent: true,
    },
  ];

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-10 max-w-[1340px] mx-auto">
      {/* Editorial Opening Feature */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center pb-9 border-b border-[#DFD9CD] dark:border-[#2F2A24]"
      >
        <div className="lg:col-span-5">
          <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-2">
            <div className="aspect-[16/10] overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D]">
              <img
                src={AMLODA_IMAGES.hero}
                alt="Amloda Village Panorama"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center justify-between px-1.5 pt-2 pb-0.5 font-mono-num text-[10px] text-[#625C53] dark:text-[#A9A193]">
              <span>Amloda (अमलोदा) · {AMLODA_VILLAGE_INFO.wardsCount} Wards</span>
              <span>{AMLODA_VILLAGE_INFO.population.toLocaleString()} Citizens</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-display text-3xl sm:text-[38px] font-medium tracking-[-0.02em] leading-[1.1]">
              Namaste, {user?.full_name}
            </h2>
            <p className="text-[14px] leading-relaxed text-[#524C44] dark:text-[#B3AA9C] mt-3 max-w-2xl">
              {user?.role} desk for Nagaur District · Amloda Unit. Review booth coverage, ECI roll imports, offline household pins, Labharthi delivery, and ranked local leads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {canAccessTab(user?.role, 'war-room') && (
              <button
                type="button"
                onClick={() => onNavigate('war-room')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ledger-press"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Polling-Day War Room</span>
              </button>
            )}
            {canAccessTab(user?.role, 'booths') && (
              <button
                type="button"
                onClick={() => onNavigate('booths')}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#C9C0B0] dark:border-[#3E372F] hover:border-[#1D4E3E] dark:hover:border-[#52A888] bg-[#FFFEFB] dark:bg-[#1C1A17] text-[#1F1D1A] dark:text-[#F2ECE1] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ledger-press"
              >
                <MapPin className="w-3.5 h-3.5 text-[#1D4E3E] dark:text-[#52A888]" />
                <span>Booths & Pannas</span>
              </button>
            )}
            {canAccessTab(user?.role, 'geography') && (
              <button
                type="button"
                onClick={() => onNavigate('geography')}
                className="inline-flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Offline Household Map →
              </button>
            )}
            {canAccessTab(user?.role, 'voters') && (
              <button
                type="button"
                onClick={() => onNavigate('voters')}
                className="inline-flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-[#9A5A12] dark:text-[#DDA052] ink-underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Voter Directory & Parchi →
              </button>
            )}
          </div>
        </div>
      </motion.section>

      {/* Election Party Ops Strip */}
      {pmsTotals && (
        <section aria-label="Booth command summary" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border border-[#DFD9CD] dark:border-[#2F2A24] bg-[#EDE8DC]/50 dark:bg-[#191714] divide-x divide-y xl:divide-y-0 divide-[#DFD9CD] dark:divide-[#2F2A24]">
          {[
            { label: 'Shakti / Booths', val: `${pmsTotals.shaktiKendras} / ${pmsTotals.booths}`, sub: `${pmsTotals.weakBooths} weak flagged`, tab: 'booths' },
            { label: 'Panna Coverage', val: `${pmsTotals.totalPannas - pmsTotals.vacantPannas}/${pmsTotals.totalPannas}`, sub: `${pmsTotals.vacantPannas} vacant pages`, tab: 'booths' },
            { label: 'Electoral Roll', val: `${pmsTotals.totalVotersRoll}`, sub: `${pmsTotals.activeSupporters} tagged supporters`, tab: 'voters' },
            { label: 'Unvoted Supp.', val: `${pmsTotals.unvotedSupporters}`, sub: 'Ready for triage', tab: 'war-room' },
            { label: 'Labharthi Pending', val: `${pmsTotals.beneficiariesPending}`, sub: `of ${pmsTotals.beneficiariesTotal} mapped`, tab: 'beneficiaries' },
            { label: 'Open Grievances', val: `${pmsTotals.openGrievances}`, sub: `${pmsTotals.checkinsCount} verified drives`, tab: 'grievances' },
          ].map((tile) => (
            <button
              key={tile.label}
              type="button"
              onClick={() => onNavigate(tile.tab)}
              className="text-left px-4 py-4 hover:bg-[#FFFEFB] dark:hover:bg-[#23201B] transition-colors cursor-pointer"
            >
              <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#9A5A12] dark:text-[#DDA052] block">
                {tile.label}
              </span>
              <span className="font-display text-[26px] font-medium block mt-1.5 leading-none">
                {tile.val}
              </span>
              <span className="text-[11px] text-[#625C53] dark:text-[#A9A193] block mt-1.5">
                {tile.sub}
              </span>
            </button>
          ))}
        </section>
      )}

      {/* Hairline Horizontal KPI Ledger Strip */}
      <section aria-label="Village key figures">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17] divide-x divide-y xl:divide-y-0 divide-[#EDE8DC] dark:divide-[#2A251F]">
          {kpis.map((item, idx) => (
            <motion.button
              key={item.label}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => onNavigate(item.tab)}
              className="text-left px-5 py-5 hover:bg-[#F6F3EC]/80 dark:hover:bg-[#23201B] transition-colors cursor-pointer group"
            >
              <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193] block">
                {item.label}
              </span>
              <span
                className={`font-display text-[30px] font-medium leading-none block mt-2.5 tabular-nums ${
                  item.accent
                    ? 'text-[#1D4E3E] dark:text-[#52A888]'
                    : 'text-[#1F1D1A] dark:text-[#F2ECE1]'
                }`}
              >
                {item.value}
              </span>
              <span className="text-[11.5px] text-[#625C53] dark:text-[#9E9587] block mt-2 group-hover:text-[#1F1D1A] dark:group-hover:text-[#F2ECE1] transition-colors">
                {item.detail}
              </span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Infinite Tile Showcase Strip */}
      <section className="space-y-2">
        <InfiniteTileShow
          tiles={AMLODA_SHOWCASE_TILES}
          direction="left"
          durationSec={52}
          size="standard"
          showControls
          label="Amloda Living Chronicle — Hover to Pause · Click to Inspect"
          onNavigate={onNavigate}
        />
      </section>

      {/* Editorial Photo Monograph Row */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2">
        <article className="group border-b border-[#DFD9CD] dark:border-[#2F2A24] pb-6 flex flex-col sm:flex-row gap-5">
          <div className="sm:w-48 aspect-[4/3] shrink-0 overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D] border border-[#DFD9CD] dark:border-[#2F2A24]">
            <img
              src={AMLODA_IMAGES.panchayatBhavan}
              alt="Gram Panchayat Bhavan Amloda"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          </div>
          <div className="flex flex-col justify-between flex-1">
            <div>
              <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
                Ward 1 · Central Secretariat
              </p>
              <h3 className="font-display text-xl font-medium mt-1">
                Gram Panchayat Bhavan
              </h3>
              <p className="text-[13px] leading-relaxed text-[#524C44] dark:text-[#B3AA9C] mt-1.5">
                Secretariat for citizen registrations, notice board updates, resolution minutes, and public listening hours.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 mt-4 text-[12px]">
              <span className="font-mono-num text-[#625C53] dark:text-[#A9A193]">
                Next: May 10 Sabha
              </span>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="inline-flex items-center gap-1 font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline cursor-pointer whitespace-nowrap"
              >
                Assembly schedule
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>

        <article className="group border-b border-[#DFD9CD] dark:border-[#2F2A24] pb-6 flex flex-col sm:flex-row gap-5">
          <div className="sm:w-48 aspect-[4/3] shrink-0 overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D] border border-[#DFD9CD] dark:border-[#2F2A24]">
            <img
              src={AMLODA_IMAGES.waterCanal}
              alt="Amloda Irrigation Canal & Reservoir"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          </div>
          <div className="flex flex-col justify-between flex-1">
            <div>
              <p className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
                Ward 7 · Canal Road Reservoir
              </p>
              <h3 className="font-display text-xl font-medium mt-1">
                5,000L RO Drinking Water Plant
              </h3>
              <p className="text-[13px] leading-relaxed text-[#524C44] dark:text-[#B3AA9C] mt-1.5">
                Piped filtration serving 820 households across all 12 wards with lab-certified water quality checks.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 mt-4 text-[12px]">
              <span className="font-mono-num text-[#1D4E3E] dark:text-[#52A888]">
                TDS 110 ppm
              </span>
              <button
                type="button"
                onClick={() => onNavigate('campaigns')}
                className="inline-flex items-center gap-1 font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline cursor-pointer whitespace-nowrap"
              >
                Track works
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>
      </section>

      {/* Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-8 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-[#EDE8DC] dark:border-[#2A251F]">
            <div>
              <h3 className="font-display text-xl font-medium">
                Project Grant vs. Expenditure
              </h3>
              <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                Sanctioned allocations alongside actual disbursements in ₹
              </p>
            </div>
            <div className="flex items-center gap-5 font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#1D4E3E] dark:bg-[#52A888] inline-block" />
                Allocated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#B4691D] dark:bg-[#DDA052] inline-block" />
                Spent
              </span>
            </div>
          </div>

          <div className="h-[270px] w-full mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.charts.campaignBudgets.map((c) => ({
                  name: c.title.length > 20 ? c.title.substring(0, 18) + '…' : c.title,
                  Allocated: c.budget_allocated,
                  Spent: c.spent,
                }))}
                margin={{ top: 8, right: 8, left: -8, bottom: 26 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke={isDark ? '#2A251F' : '#EDE8DC'}
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="name"
                  stroke={isDark ? '#A9A193' : '#625C53'}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: isDark ? '#3E372F' : '#DFD9CD' }}
                  interval={0}
                  angle={-14}
                  textAnchor="end"
                />
                <YAxis
                  stroke={isDark ? '#A9A193' : '#625C53'}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `₹${val / 1000}k`}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(29,78,62,0.05)' }}
                  contentStyle={{
                    backgroundColor: isDark ? '#1C1A17' : '#FFFEFB',
                    borderColor: isDark ? '#3E372F' : '#C9C0B0',
                    borderRadius: '0px',
                    fontSize: '12px',
                    color: isDark ? '#F2ECE1' : '#1F1D1A',
                    boxShadow: 'none',
                  }}
                  formatter={(val: any) => [`₹${Number(val).toLocaleString('en-IN')}`, '']}
                />
                <Bar
                  dataKey="Allocated"
                  fill={isDark ? '#52A888' : '#1D4E3E'}
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="Spent"
                  fill={isDark ? '#DDA052' : '#B4691D'}
                  radius={[0, 0, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-[#EDE8DC] dark:border-[#2A251F]">
              <div>
                <h3 className="font-display text-xl font-medium">
                  Task Ledger
                </h3>
                <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                  Civil & ward work stages
                </p>
              </div>
              <span className="font-mono-num text-[11px] text-[#9A5A12] dark:text-[#DDA052]">
                {m.pendingTasks} open
              </span>
            </div>

            <div className="h-[190px] w-full mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.charts.taskStats}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={70}
                    paddingAngle={2}
                    stroke={isDark ? '#1C1A17' : '#FFFEFB'}
                    strokeWidth={2}
                  >
                    {data?.charts.taskStats.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={palette[index % palette.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1C1A17' : '#FFFEFB',
                      borderColor: isDark ? '#3E372F' : '#C9C0B0',
                      borderRadius: '0px',
                      fontSize: '12px',
                      boxShadow: 'none',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] border-t border-[#EDE8DC] dark:border-[#2A251F] mt-2">
            {data?.charts.taskStats.map((item, idx) => (
              <div
                key={item.status}
                className="flex items-center justify-between py-2 text-[12.5px]"
              >
                <span className="flex items-center gap-2 text-[#524C44] dark:text-[#B3AA9C]">
                  <span
                    className="w-2.5 h-2.5 inline-block"
                    style={{ backgroundColor: palette[idx % palette.length] }}
                  />
                  {item.status}
                </span>
                <span className="font-mono-num font-semibold text-[#1F1D1A] dark:text-[#F2ECE1]">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Lower Hairline Ledger Split: Approvals & Village Log */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-2">
        <div className="lg:col-span-7">
          <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
            <div>
              <h3 className="font-display text-2xl font-medium">
                Vouchers Awaiting Signature
              </h3>
              <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                Expense claims submitted for Sarpanch or Secretariat approval
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full treasury
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24]">
            {!data?.pendingExpenses || data.pendingExpenses.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[#625C53] dark:text-[#A9A193]">
                No vouchers awaiting review. All accounts are reconciled.
              </p>
            ) : (
              data.pendingExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[14px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1]">
                        {exp.title}
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[#9A5A12] dark:text-[#DDA052]">
                        {exp.category}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                      {exp.submitter_name} · {exp.campaign_title || 'General Fund'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <span className="font-mono-num text-[14px] font-semibold text-[#1D4E3E] dark:text-[#52A888]">
                      ₹{exp.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>

                    {canManageFinances ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickApproveExpense(exp.id, exp.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickRejectExpense(exp.id, exp.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] text-[#524C44] dark:text-[#C4BCB0] hover:border-[#9E3B2B] hover:text-[#9E3B2B] dark:hover:text-[#D97362] text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono-num text-[11px] text-[#9A5A12] dark:text-[#DDA052] whitespace-nowrap">
                        Awaiting Sarpanch
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
            <div>
              <h3 className="font-display text-2xl font-medium">
                Recent Register Log
              </h3>
              <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                Latest recorded Panchayat actions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit-logs')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full audit
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] max-h-[340px] overflow-y-auto pr-1">
            {data?.recentActivities.map((act) => (
              <div key={act.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1]">
                    {act.action.replace(/_/g, ' ')}
                  </p>
                  <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                    {act.user_name || 'Secretariat'} · {act.entity_type}
                  </p>
                </div>
                <span className="font-mono-num text-[10.5px] text-[#857D71] whitespace-nowrap shrink-0 mt-0.5">
                  {new Date(act.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
