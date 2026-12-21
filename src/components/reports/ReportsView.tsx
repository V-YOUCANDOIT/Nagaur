import React, { useState } from 'react';
import { downloadFile } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import { Download, Printer } from 'lucide-react';

export const ReportsView: React.FC = () => {
  const { showToast } = useToast();
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDownload = async (type: string, filename: string) => {
    setDownloading(type);
    try {
      await downloadFile(`/api/export/${type}`, filename);
      showToast(`Exported ${filename}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Export failed', 'error');
    } finally {
      setDownloading(null);
    }
  };

  const reports = [
    { type: 'booths', title: 'Polling Booths & Shakti Kendra Register', desc: 'All 12 booths with ward numbers, Shakti Kendra mapping, historical/target turnout, in-charges, and health status.', filename: 'amloda-booths.csv' },
    { type: 'voters', title: 'Voter & Household Electoral Directory', desc: 'Family-grouped voter ledger with EPIC IDs, social tags, status flags, sentiment tags, and voted-today markers.', filename: 'amloda-voters.csv' },
    { type: 'beneficiaries', title: 'Scheme Beneficiaries (Labharthi) List', desc: 'Household mapping for PM-Kisan, Awas, Ujjwala, Jal Jeevan, and pensions with delivery verification status.', filename: 'amloda-beneficiaries.csv' },
    { type: 'grievances', title: 'Citizen Grievance Tickets Ledger', desc: 'Two-way issue log covering category, booth, priority, assigned worker, status, and timestamps.', filename: 'amloda-grievances.csv' },
    { type: 'campaigns', title: 'Campaigns & Strategic Projects', desc: 'Active and completed initiatives, dates, locations, budgets, and status.', filename: 'amloda-campaigns.csv' },
    { type: 'volunteers', title: 'Cadre & Volunteer Roster', desc: 'Directory of council members, field workers, contact info, roles, and statuses.', filename: 'amloda-volunteers.csv' },
    { type: 'finances', title: 'Treasury & Expense Vouchers', desc: 'Approved and pending expenditure claims with categories, dates, and submitters.', filename: 'amloda-finances.csv' },
    { type: 'events', title: 'Sabhas, Drives & Attendance Register', desc: 'Meetings and outreach events with venues, expected vs actual attendance, and budgets.', filename: 'amloda-events.csv' },
  ];

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1180px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
            Local SQLite Exports · CSV & Print
          </p>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
            Registers & Data Exports
          </h2>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" /> Print Page
        </button>
      </div>

      <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24] border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17]">
        {reports.map((r) => (
          <div key={r.type} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg font-medium">{r.title}</h3>
              <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">{r.desc}</p>
            </div>
            <button
              type="button"
              disabled={downloading === r.type}
              onClick={() => handleDownload(r.type, r.filename)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[12px] font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading === r.type ? 'Exporting…' : 'Download CSV'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
