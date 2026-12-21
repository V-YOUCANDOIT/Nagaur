import React from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { canAccessTab } from '../../lib/rbac.ts';
import {
  LayoutDashboard,
  Flag,
  Users,
  ClipboardList,
  CalendarDays,
  Building2,
  MapPin,
  CircleDollarSign,
  Megaphone,
  Bot,
  FileSpreadsheet,
  ShieldAlert,
  LogOut,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Network,
  UserCheck,
  Gift,
  Radio,
  Camera,
  Layers,
  Palette,
  MessageSquareWarning
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'booths'
  | 'voters'
  | 'beneficiaries'
  | 'war-room'
  | 'field-activity'
  | 'morchas'
  | 'grievances'
  | 'poster-studio'
  | 'campaigns'
  | 'volunteers'
  | 'surveys'
  | 'events'
  | 'units'
  | 'geography'
  | 'finances'
  | 'announcements'
  | 'ai-assist'
  | 'reports'
  | 'audit-logs';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenRoleSwitcher: () => void;
}

interface NavGroup {
  heading: string;
  items: { id: NavTab; label: string; icon: React.FC<{ className?: string }>; superAdminOnly?: boolean }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Command',
    items: [
      { id: 'dashboard', label: 'Party Overview', icon: LayoutDashboard },
      { id: 'war-room', label: 'Polling-Day War Room', icon: Radio },
      { id: 'geography', label: 'Booth Heatmap', icon: MapPin },
    ],
  },
  {
    heading: 'Booth & Voters',
    items: [
      { id: 'booths', label: 'Booths & Pannas', icon: Network },
      { id: 'voters', label: 'Voter Directory', icon: UserCheck },
      { id: 'beneficiaries', label: 'Scheme Labharthi', icon: Gift },
      { id: 'grievances', label: 'Grievance Desk', icon: MessageSquareWarning },
    ],
  },
  {
    heading: 'Field & Campaign',
    items: [
      { id: 'field-activity', label: 'Pravas & Proof', icon: Camera },
      { id: 'morchas', label: 'Morchas & Wings', icon: Layers },
      { id: 'poster-studio', label: 'Poster Studio', icon: Palette },
      { id: 'campaigns', label: 'Campaigns & Tasks', icon: Flag },
      { id: 'events', label: 'Sabhas & Drives', icon: CalendarDays },
      { id: 'surveys', label: 'Public Surveys', icon: ClipboardList },
      { id: 'volunteers', label: 'Cadre Roster', icon: Users },
    ],
  },
  {
    heading: 'Records',
    items: [
      { id: 'units', label: 'Wards & Committees', icon: Building2 },
      { id: 'finances', label: 'Funds & Expenses', icon: CircleDollarSign },
      { id: 'announcements', label: 'Notices', icon: Megaphone },
      { id: 'ai-assist', label: 'Campaign Leads', icon: Bot },
      { id: 'reports', label: 'Registers & CSV', icon: FileSpreadsheet },
      { id: 'audit-logs', label: 'Security Audit', icon: ShieldAlert },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  onOpenRoleSwitcher
}) => {
  const { user, logout } = useAuth();

  return (
    <aside
      className={`bg-[#FFFEFB] dark:bg-[#191714] border-r border-[#DFD9CD] dark:border-[#2F2A24] transition-all duration-300 flex flex-col justify-between shrink-0 select-none z-30 ${
        collapsed ? 'w-[72px]' : 'w-[252px]'
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Typographic Masthead */}
        <div className="h-[68px] flex items-center justify-between px-4 border-b border-[#DFD9CD] dark:border-[#2F2A24] shrink-0">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
            >
              <span className="font-display text-2xl font-semibold text-[#1D4E3E] dark:text-[#52A888] leading-none">
                ना
              </span>
              <span className="h-6 w-px bg-[#DFD9CD] dark:bg-[#2F2A24]" />
              <div className="min-w-0">
                <span className="font-display text-[17px] font-medium tracking-tight text-[#1F1D1A] dark:text-[#F2ECE1] block leading-none truncate">
                  Nagaur PMS
                </span>
                <span className="text-[11px] text-[#625C53] dark:text-[#A9A193] block mt-1 truncate">
                  Amloda Unit · नागौर
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="font-display text-2xl font-semibold text-[#1D4E3E] dark:text-[#52A888] mx-auto leading-none cursor-pointer"
              title="Nagaur Election Party System · Amloda"
            >
              ना
            </button>
          )}

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 text-[#857D71] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors cursor-pointer shrink-0"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Active Council Desk */}
        <div className="px-4 py-3 border-b border-[#EDE8DC] dark:border-[#27231E] bg-[#F6F3EC]/60 dark:bg-[#141311]/50 shrink-0">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1] truncate leading-tight">
                  {user?.full_name}
                </p>
                <p className="text-[11px] text-[#625C53] dark:text-[#A9A193] truncate mt-0.5">
                  {user?.role}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenRoleSwitcher}
                title="Switch leadership role"
                aria-label="Switch leadership role"
                className="p-1.5 text-[#625C53] dark:text-[#A9A193] hover:text-[#1D4E3E] dark:hover:text-[#52A888] transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onOpenRoleSwitcher}
                title={`Switch role (${user?.role})`}
                aria-label="Switch leadership role"
                className="p-1.5 text-[#625C53] dark:text-[#A9A193] hover:text-[#1D4E3E] dark:hover:text-[#52A888] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="p-1 text-[#857D71] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Grouped Navigation Ledger */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => canAccessTab(user?.role, item.id)
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.heading}>
                {!collapsed && (
                  <p className="px-2.5 mb-1.5 text-[11px] font-medium text-[#857D71] dark:text-[#7E776B]">
                    {group.heading}
                  </p>
                )}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        title={collapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] transition-colors cursor-pointer relative whitespace-nowrap ${
                          isActive
                            ? 'text-[#1D4E3E] dark:text-[#52A888] font-semibold bg-[#E9F0EC] dark:bg-[#1B2B25]'
                            : 'text-[#524C44] dark:text-[#B3AA9C] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] hover:bg-[#F6F3EC] dark:hover:bg-[#221F1B] font-medium'
                        } ${collapsed ? 'justify-center px-0' : ''}`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="w-[2.5px] h-4 bg-[#1D4E3E] dark:bg-[#52A888] absolute left-0 top-1/2 -translate-y-1/2"
                          />
                        )}
                        <Icon
                          className={`w-[15px] h-[15px] shrink-0 ${
                            isActive
                              ? 'text-[#1D4E3E] dark:text-[#52A888]'
                              : 'text-[#857D71] dark:text-[#8E8679]'
                          }`}
                        />
                        {!collapsed && (
                          <span className="truncate text-left">{item.label}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Footer Sign Out */}
      <div className="px-3 py-3 border-t border-[#DFD9CD] dark:border-[#2F2A24] shrink-0">
        <button
          type="button"
          onClick={logout}
          title="Sign Out"
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] font-medium text-[#9E3B2B] dark:text-[#D97362] hover:bg-[#F8EAE7] dark:hover:bg-[#2B1C19] transition-colors cursor-pointer whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut className="w-[15px] h-[15px] shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
};
