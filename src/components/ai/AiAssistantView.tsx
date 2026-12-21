import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { canLogTurnout } from '../../lib/rbac.ts';
import type { PollingBooth } from '../../types/index.ts';
import { AlertTriangle, Gift, FileText, TrendingUp, Copy, Check, RefreshCw, Sparkles } from 'lucide-react';

type AlertTaskType =
  | 'weak_booths'
  | 'unreached_beneficiaries'
  | 'survey_summary'
  | 'overdue_tasks'
  | 'campaign_progress';

interface CampaignLead {
  id: string;
  household_id: string | null;
  booth_id: string;
  booth_number: number;
  booth_name: string;
  house_no: string | null;
  mohalla: string | null;
  lead_type: string;
  priority_score: number;
  reason_text: string;
  assigned_worker_name: string | null;
  status: 'Open' | 'Actioned' | 'Converted';
}

interface GeminiIdea {
  title: string;
  priority: 'Urgent' | 'High' | 'Medium';
  target_area: string;
  target_segment: string;
  channel: string;
  action_steps: string[];
  hindi_slogan: string;
  estimated_impact: string;
}

interface GeminiIdeasResponse {
  model: string;
  scopeLabel: string;
  summary: string;
  ideas: GeminiIdea[];
  generated_at: string;
}

const LEAD_TYPES = [
  'All',
  'High-Leverage Swing',
  'Silent Labharthi',
  'Grievance Rescue',
  'Youth First-Time Cluster',
  'Pravas Walking Route',
];

export const AiAssistantView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canRefreshLeads = canLogTurnout(user?.role);

  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [focusBoothId, setFocusBoothId] = useState('booth-8');
  const [goal, setGoal] = useState('Plan door-to-door Panna outreach, women & youth turnout drives across Bhorda’s 14 mohallas.');
  const [language, setLanguage] = useState<'bilingual' | 'english' | 'hindi'>('bilingual');
  const [gemLoading, setGemLoading] = useState(false);
  const [gemError, setGemError] = useState<string | null>(null);
  const [gemResult, setGemResult] = useState<GeminiIdeasResponse | null>(null);
  const [gemCopied, setGemCopied] = useState(false);

  const [leads, setLeads] = useState<CampaignLead[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [leadFilter, setLeadFilter] = useState('All');
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [taskType, setTaskType] = useState<AlertTaskType>('weak_booths');
  const [result, setResult] = useState<string | null>(null);
  const [engine, setEngine] = useState<string>('Nagaur Local SQLite Engine');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadLeads = async () => {
    try {
      setLoadingLeads(true);
      const data = await apiRequest<{ leads: CampaignLead[]; counts: Record<string, number> }>('/api/ai/campaign-leads');
      setLeads(data.leads || []);
      setCounts(data.counts || {});
    } catch (e: any) {
      showToast(e.message || 'Failed to load campaign leads', 'error');
    } finally {
      setLoadingLeads(false);
    }
  };

  useEffect(() => {
    loadLeads();
    apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview')
      .then((ov) => setBooths(ov.booths || []))
      .catch(() => {});
  }, []);

  const handleGenerateGeminiIdeas = async (e: React.FormEvent) => {
    e.preventDefault();
    setGemError(null);
    setGemLoading(true);
    try {
      const data = await apiRequest<GeminiIdeasResponse>('/api/ai/gemini-campaign-ideas', {
        method: 'POST',
        body: JSON.stringify({
          focus_booth_id: focusBoothId || undefined,
          goal: goal.trim(),
          language,
        }),
      });
      setGemResult(data);
      showToast(`Generated ${data.ideas.length} campaign ideas with Gemini`, 'success');
    } catch (err: any) {
      const msg = err.message || 'Failed to generate campaign ideas with Gemini';
      setGemError(msg);
      showToast(msg, 'error');
    } finally {
      setGemLoading(false);
    }
  };

  const handleCopyGeminiPlan = () => {
    if (!gemResult) return;
    const text = [
      `Campaign Ideas (${gemResult.scopeLabel}) — Model: ${gemResult.model}`,
      gemResult.summary,
      '',
      ...gemResult.ideas.map(
        (idea, idx) =>
          `${idx + 1}. [${idea.priority}] ${idea.title}\n   Area: ${idea.target_area} | Segment: ${idea.target_segment} | Channel: ${idea.channel}\n   Slogan: "${idea.hindi_slogan}"\n   Steps:\n${idea.action_steps.map((s) => `   - ${s}`).join('\n')}\n   Impact: ${idea.estimated_impact}`
      ),
    ].join('\n');
    navigator.clipboard.writeText(text);
    setGemCopied(true);
    setTimeout(() => setGemCopied(false), 2000);
    showToast('Copied Gemini campaign plan to clipboard', 'info');
  };

  const handleRefreshLeads = async () => {
    setRefreshing(true);
    try {
      const res = await apiRequest<{ count: number }>('/api/ai/campaign-leads/refresh', { method: 'POST' });
      showToast(`Recalculated ${res.count} ranked local leads`, 'success');
      loadLeads();
    } catch (e: any) {
      showToast(e.message || 'Refresh failed', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleLeadStatus = async (leadId: string, status: CampaignLead['status']) => {
    try {
      await apiRequest(`/api/ai/campaign-leads/${leadId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
      showToast(`Lead marked ${status}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Could not update lead', 'error');
    }
  };

  const handleRunSynthesis = async (type: AlertTaskType) => {
    setTaskType(type);
    setLoading(true);
    setResult(null);
    try {
      const data = await apiRequest<{ result: string; engine?: string }>('/api/ai/local-assist', {
        method: 'POST',
        body: JSON.stringify({ task_type: type }),
      });
      setResult(data.result);
      setEngine(data.engine || 'Nagaur Local Engine');
      showToast('Local alert brief generated', 'success');
    } catch (e: any) {
      showToast(e.message || 'Analysis failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast('Copied brief to clipboard', 'info');
  };

  const visibleLeads = leadFilter === 'All' ? leads : leads.filter((l) => l.lead_type === leadFilter);

  const actions: { id: AlertTaskType; title: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'weak_booths', title: 'Weak-Booth Coverage Radar', desc: 'Low-turnout booths, vacant Pannas, unvoted supporters, and open grievances.', icon: AlertTriangle },
    { id: 'unreached_beneficiaries', title: 'Unreached Labharthi Alerts', desc: 'Pending PM-Kisan, Awas, Ujjwala, and pension households needing follow-up.', icon: Gift },
    { id: 'survey_summary', title: 'Synthesize Public Surveys', desc: 'Feedback priorities across water, sanitation, and road polls.', icon: FileText },
    { id: 'overdue_tasks', title: 'Audit Task Bottlenecks', desc: 'Overdue tasks and high-priority booth execution items.', icon: AlertTriangle },
    { id: 'campaign_progress', title: 'Campaign Velocity Digest', desc: 'Completion percentages and budget spend across active campaigns.', icon: TrendingUp },
  ];

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1220px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em]">
            Campaign Ideas & Lead Engine
          </h2>
          <p className="text-[13.5px] text-[#524C44] dark:text-[#B3AA9C] mt-1">
            Google Gemini (gemini-helium) campaign strategy grounded in live SQLite booth rolls, Bhorda’s 14 mohallas, and local lead scoring.
          </p>
        </div>
        {canRefreshLeads && (
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshLeads}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#1D4E3E] dark:border-[#52A888] text-[#1D4E3E] dark:text-[#52A888] text-[12.5px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Recalculate Local Leads
          </button>
        )}
      </div>

      {/* Google Gemini Campaign Ideas Generator */}
      <section className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#9A5A12] dark:text-[#DDA052]" />
            <h3 className="font-display text-2xl font-medium">
              Gemini Campaign Ideas Generator
            </h3>
          </div>
          <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
            Model: gemini-helium (server-side)
          </span>
        </div>

        <form onSubmit={handleGenerateGeminiIdeas} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12.5px]">
            <div className="md:col-span-2">
              <label className="block text-[11.5px] font-medium text-[#524C44] dark:text-[#B3AA9C] mb-1">
                Focus Booth / Scope
              </label>
              <select
                value={focusBoothId}
                onChange={(e) => setFocusBoothId(e.target.value)}
                className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F]"
              >
                <option value="">All Booths (Bhorda #8 + Amloda 101–112)</option>
                {booths.map((b) => (
                  <option key={b.id} value={b.id}>
                    Booth #{b.booth_number} — {b.name} ({b.total_voters} electors)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#524C44] dark:text-[#B3AA9C] mb-1">
                Output Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'bilingual' | 'english' | 'hindi')}
                className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F]"
              >
                <option value="bilingual">Bilingual (English + Hindi slogans)</option>
                <option value="english">English</option>
                <option value="hindi">Hindi (Devanagari)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-[#524C44] dark:text-[#B3AA9C] mb-1">
              Campaign Objective / Field Focus
            </label>
            <textarea
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Fill vacant Panna Pramukh seats, mobilize first-time voters, resolve water grievances before polling day…"
              className="w-full px-3 py-2 text-[13px] bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">
              Reads live booth counts, weak booths, pending Labharthi, grievances, and Bhorda’s 14 real mohallas from SQLite.
            </p>
            <button
              type="submit"
              disabled={gemLoading}
              className="inline-flex items-center gap-2 px-5 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {gemLoading ? 'Generating with Gemini…' : 'Generate Campaign Ideas'}
            </button>
          </div>
        </form>

        {gemError && (
          <div className="p-3.5 bg-[#F8EAE7] dark:bg-[#2B1C19] border border-[#C57B6E] dark:border-[#6E342A] text-[12.5px] flex items-start gap-2.5 text-[#7A271A] dark:text-[#F2B8AD]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{gemError}</span>
          </div>
        )}

        {gemResult && (
          <div className="space-y-4 pt-3 border-t border-[#EDE8DC] dark:border-[#2A251F]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-3xl">
                <p className="font-mono-num text-[11px] text-[#9A5A12] dark:text-[#DDA052]">
                  {gemResult.scopeLabel} · {gemResult.model}
                </p>
                <p className="text-[13.5px] text-[#1F1D1A] dark:text-[#F2ECE1] leading-relaxed">
                  {gemResult.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyGeminiPlan}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer"
              >
                {gemCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {gemCopied ? 'Copied Plan' : 'Copy Plan'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {gemResult.ideas.map((idea, idx) => (
                <article
                  key={`${idea.title}-${idx}`}
                  className="bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] p-4 space-y-2.5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display text-[18px] font-medium leading-snug">
                      {idx + 1}. {idea.title}
                    </h4>
                    <span
                      className={`font-mono-num text-[10.5px] font-semibold shrink-0 ${
                        idea.priority === 'Urgent'
                          ? 'text-[#9E3B2B] dark:text-[#D97362]'
                          : idea.priority === 'High'
                          ? 'text-[#9A5A12] dark:text-[#DDA052]'
                          : 'text-[#1D4E3E] dark:text-[#52A888]'
                      }`}
                    >
                      {idea.priority}
                    </span>
                  </div>

                  <p className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                    {idea.target_area} · {idea.target_segment} · {idea.channel}
                  </p>

                  {idea.hindi_slogan && (
                    <p className="text-[13px] font-medium text-[#1D4E3E] dark:text-[#52A888] border-l-2 border-[#1D4E3E] dark:border-[#52A888] pl-2.5 py-0.5">
                      “{idea.hindi_slogan}”
                    </p>
                  )}

                  <ul className="space-y-1 text-[12.5px] text-[#3B3630] dark:text-[#D6CFC2] list-disc pl-4 flex-1">
                    {idea.action_steps.map((step, sIdx) => (
                      <li key={sIdx}>{step}</li>
                    ))}
                  </ul>

                  <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193] pt-2 border-t border-[#DFD9CD] dark:border-[#2F2A24]">
                    Expected impact: {idea.estimated_impact}
                  </p>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Ranked Local Lead Queue */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h3 className="font-display text-2xl font-medium">Ranked Local Lead Queue</h3>
          <span className="text-[12px] text-[#625C53] dark:text-[#A9A193]">
            SQLite + Haversine scoring
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          {LEAD_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setLeadFilter(t)}
              className={`px-3 py-1.5 border cursor-pointer transition-colors ${
                leadFilter === t
                  ? 'bg-[#1F1D1A] border-[#1F1D1A] text-[#FFFEFB] dark:bg-[#F2ECE1] dark:border-[#F2ECE1] dark:text-[#141311] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17] border-[#C9C0B0] dark:border-[#3E372F]'
              }`}
            >
              {t} {t === 'All' ? `(${leads.length})` : `(${counts[t] || 0})`}
            </button>
          ))}
        </div>

        <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
          {loadingLeads ? (
            <p className="py-10 text-center text-[13px] text-[#625C53]">Scoring local records…</p>
          ) : visibleLeads.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#625C53]">No leads found for this category.</p>
          ) : (
            visibleLeads.map((lead) => (
              <div
                key={lead.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[12px]">
                    <span className="font-mono-num font-semibold text-[#1D4E3E] dark:text-[#52A888]">
                      Score {lead.priority_score}
                    </span>
                    <span className="font-medium text-[#9A5A12] dark:text-[#DDA052]">
                      {lead.lead_type}
                    </span>
                    <span className="font-mono-num text-[#625C53] dark:text-[#A9A193]">
                      Booth #{lead.booth_number} {lead.house_no ? `· ${lead.house_no}` : ''} · {lead.assigned_worker_name || 'Unassigned'}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-[#1F1D1A] dark:text-[#F2ECE1] mt-1 leading-relaxed">
                    {lead.reason_text}
                  </p>
                </div>

                <select
                  aria-label={`Status for ${lead.id}`}
                  value={lead.status}
                  onChange={(e) => handleLeadStatus(lead.id, e.target.value as CampaignLead['status'])}
                  className={`px-2.5 py-1.5 text-[12px] font-medium border bg-transparent shrink-0 cursor-pointer ${
                    lead.status === 'Converted'
                      ? 'border-[#1D4E3E] text-[#1D4E3E] dark:border-[#52A888] dark:text-[#52A888]'
                      : lead.status === 'Actioned'
                      ? 'border-[#9A5A12] text-[#9A5A12] dark:border-[#DDA052] dark:text-[#DDA052]'
                      : 'border-[#C9C0B0] dark:border-[#3E372F]'
                  }`}
                >
                  <option value="Open">Open</option>
                  <option value="Actioned">Actioned</option>
                  <option value="Converted">Converted</option>
                </select>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Brief Generators */}
      <section className="space-y-4 pt-4 border-t border-[#DFD9CD] dark:border-[#2F2A24]">
        <h3 className="font-display text-2xl font-medium">Summary Briefs</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {actions.map((a) => {
            const Icon = a.icon;
            const active = taskType === a.id;
            return (
              <button
                key={a.id}
                type="button"
                disabled={loading}
                onClick={() => handleRunSynthesis(a.id)}
                className={`p-4 text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E9F0EC] dark:bg-[#1B2B25] border-[#1D4E3E] dark:border-[#52A888]'
                    : 'bg-[#FFFEFB] dark:bg-[#1C1A17] border-[#DFD9CD] dark:border-[#2F2A24] hover:border-[#C9C0B0]'
                }`}
              >
                <Icon className="w-4 h-4 text-[#1D4E3E] dark:text-[#52A888] mb-2" />
                <h4 className="font-display text-[16.5px] font-medium">{a.title}</h4>
                <p className="text-[12.5px] text-[#524C44] dark:text-[#B3AA9C] mt-0.5 leading-relaxed">
                  {a.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#EDE8DC] dark:border-[#2A251F]">
            <span className="text-[12px] text-[#625C53] dark:text-[#A9A193]">
              Brief output · {engine}
            </span>
            {result && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D4E3E] dark:text-[#52A888] underline cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
          {loading ? (
            <p className="py-8 text-center text-[13px] text-[#857D71]">Scanning local SQLite tables…</p>
          ) : result ? (
            <pre className="bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] p-4 font-mono-num text-[12.5px] whitespace-pre-wrap leading-relaxed overflow-x-auto">
              {result}
            </pre>
          ) : (
            <p className="py-8 text-center text-[13px] text-[#625C53] dark:text-[#A9A193]">
              Select any brief above to generate a live SQLite report.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
