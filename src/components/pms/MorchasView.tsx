import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';

interface MorchaSummary {
  morcha: string;
  members: number;
  checkins: number;
  pravas: number;
  events: number;
}

interface RosterUser {
  id: string;
  full_name: string;
  role: string;
  phone?: string;
  morcha?: string;
  status: string;
}

const WINGS = ['Main Wing', 'Yuva (Youth)', 'Mahila (Women)', 'Kisan (Farmers)', 'SC', 'ST', 'OBC', 'Minority'];

export const MorchasView: React.FC = () => {
  const { showToast } = useToast();
  const [summary, setSummary] = useState<MorchaSummary[]>([]);
  const [users, setUsers] = useState<RosterUser[]>([]);
  const [activeWing, setActiveWing] = useState('All');

  const loadData = async () => {
    try {
      const [m, u] = await Promise.all([
        apiRequest<MorchaSummary[]>('/api/pms/morchas'),
        apiRequest<RosterUser[]>('/api/volunteers'),
      ]);
      setSummary(m);
      setUsers(u);
    } catch (e: any) {
      showToast(e.message || 'Failed to load Morcha data', 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAssignMorcha = async (userId: string, morcha: string) => {
    try {
      await apiRequest(`/api/pms/users/${userId}/morcha`, {
        method: 'PUT',
        body: JSON.stringify({ morcha }),
      });
      showToast(`Assigned wing: ${morcha}`, 'success');
      loadData();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  const filteredUsers = users.filter(
    (u) => activeWing === 'All' || (u.morcha || 'Main Wing') === activeWing
  );

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1340px] mx-auto">
      <div className="pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
          Specialized Wings & Cells · Targeted Outreach
        </p>
        <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
          Morchas & Front Directory
        </h2>
      </div>

      {/* 8-Wing Hairline Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 border border-[#DFD9CD] dark:border-[#2F2A24] bg-[#FFFEFB] dark:bg-[#1C1A17] divide-x divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
        {summary.map((item) => {
          const isActive = activeWing === item.morcha;
          return (
            <button
              key={item.morcha}
              type="button"
              onClick={() => setActiveWing(isActive ? 'All' : item.morcha)}
              className={`p-5 text-left transition-colors cursor-pointer ${
                isActive ? 'bg-[#E9F0EC] dark:bg-[#1B2B25]' : 'hover:bg-[#F6F3EC] dark:hover:bg-[#23201B]'
              }`}
            >
              <span className="font-display text-lg font-medium block">{item.morcha}</span>
              <div className="flex items-baseline gap-4 mt-3 font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                <span><strong className="text-[20px] font-display text-[#1F1D1A] dark:text-[#F2ECE1] mr-1">{item.members}</strong>members</span>
                <span>{item.checkins} drives</span>
                <span>{item.pravas} pravas</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Cadre Wing Assignment Table */}
      <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24]">
        <div className="px-5 py-3.5 border-b border-[#1F1D1A] dark:border-[#F2ECE1] flex items-center justify-between gap-4">
          <h3 className="font-display text-xl font-medium">
            {activeWing === 'All' ? 'All Cadres & Wing Assignments' : `${activeWing} Members`}
          </h3>
          {activeWing !== 'All' && (
            <button type="button" onClick={() => setActiveWing('All')} className="text-[12px] text-[#1D4E3E] dark:text-[#52A888] ink-underline cursor-pointer">
              Show all wings
            </button>
          )}
        </div>
        <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
          {filteredUsers.map((u) => (
            <div key={u.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold">{u.full_name}</p>
                <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">{u.role} {u.phone ? `· ${u.phone}` : ''}</p>
              </div>
              <select
                aria-label={`Morcha wing for ${u.full_name}`}
                value={u.morcha || 'Main Wing'}
                onChange={(e) => handleAssignMorcha(u.id, e.target.value)}
                className="px-3 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] bg-[#F6F3EC] dark:bg-[#141311] text-[12.5px] cursor-pointer"
              >
                {WINGS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
