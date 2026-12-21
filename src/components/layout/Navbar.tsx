import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { NotificationItem } from '../../types/index.ts';
import { Bell, Users, Sun, Moon } from 'lucide-react';
import { NavTab } from './Sidebar.tsx';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenRoleSwitcher: () => void;
}

const TAB_TITLES: Record<NavTab, { title: string; section: string }> = {
  dashboard: { title: 'Party Overview', section: 'Command' },
  'war-room': { title: 'Polling-Day War Room', section: 'Command' },
  geography: { title: 'Village & Household Map', section: 'Command' },
  booths: { title: 'Booths & Panna Pramukhs', section: 'Booth & Voters' },
  voters: { title: 'Voter & Household Directory', section: 'Booth & Voters' },
  beneficiaries: { title: 'Scheme Beneficiaries (Labharthi)', section: 'Booth & Voters' },
  grievances: { title: 'Citizen Grievance Desk', section: 'Booth & Voters' },
  'field-activity': { title: 'Pravas & Field Proof', section: 'Field & Campaign' },
  morchas: { title: 'Morchas & Wings', section: 'Field & Campaign' },
  'poster-studio': { title: 'Worker Poster Studio', section: 'Field & Campaign' },
  campaigns: { title: 'Campaigns & Tasks', section: 'Field & Campaign' },
  events: { title: 'Sabhas & Drives', section: 'Field & Campaign' },
  surveys: { title: 'Public Surveys', section: 'Field & Campaign' },
  volunteers: { title: 'Cadre Roster', section: 'Field & Campaign' },
  units: { title: 'Wards & Committees', section: 'Records' },
  finances: { title: 'Funds & Expenses', section: 'Records' },
  announcements: { title: 'Party Notices', section: 'Records' },
  'ai-assist': { title: 'Campaign Lead Engine', section: 'Records' },
  reports: { title: 'Registers & CSV Exports', section: 'Records' },
  'audit-logs': { title: 'Security Audit Log', section: 'Records' }
};

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onOpenRoleSwitcher
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { isDark, toggleTheme } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    try {
      const data = await apiRequest<NotificationItem[]>('/api/notifications');
      setNotifications(data);
      setUnreadCount(data.filter((n) => !n.is_read).length);
    } catch {
      // silent offline retry
    }
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
    };
    if (showNotifMenu) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showNotifMenu]);

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
      showToast('All notices marked as read', 'info');
    } catch {
      showToast('Failed to update notices', 'error');
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PUT' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  };

  const tabInfo = TAB_TITLES[currentTab] || {
    title: 'Amloda Village Ledger',
    section: 'Overview',
  };

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <header className="h-[68px] bg-[#F6F3EC]/92 dark:bg-[#141311]/92 backdrop-blur-sm border-b border-[#DFD9CD] dark:border-[#2F2A24] px-5 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 transition-colors">
      {/* Left Breadcrumb & Editorial Heading */}
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[11.5px] text-[#7A7267] dark:text-[#9C9488] whitespace-nowrap">
          <span>Nagaur · अमलोदा</span>
          <span>/</span>
          <span>{tabInfo.section}</span>
          <span className="hidden md:inline">/</span>
          <span className="hidden md:inline">{todayLabel}</span>
        </div>
        <h1 className="font-display text-lg sm:text-[21px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1] tracking-tight leading-tight truncate mt-0.5">
          {tabInfo.title}
        </h1>
      </div>

      {/* Right Single-Line Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenRoleSwitcher}
          className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#C9C0B0] dark:border-[#3E372F] hover:border-[#1D4E3E] dark:hover:border-[#52A888] bg-[#FFFEFB] dark:bg-[#1C1A17] text-[#1F1D1A] dark:text-[#F2ECE1] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 text-[#1D4E3E] dark:text-[#52A888] shrink-0" />
          <span className="hidden sm:inline max-w-[140px] truncate">{user?.role}</span>
          <span className="sm:hidden">Role</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 border border-[#DFD9CD] dark:border-[#2F2A24] hover:border-[#1F1D1A] dark:hover:border-[#A9A193] bg-[#FFFEFB] dark:bg-[#1C1A17] text-[#524C44] dark:text-[#C4BCB0] transition-colors cursor-pointer shrink-0"
          title={isDark ? 'Switch to light paper theme' : 'Switch to evening ink theme'}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {isDark ? <Sun className="w-4 h-4 text-[#DDA052]" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowNotifMenu((prev) => !prev)}
            className="p-2 border border-[#DFD9CD] dark:border-[#2F2A24] hover:border-[#1F1D1A] dark:hover:border-[#A9A193] bg-[#FFFEFB] dark:bg-[#1C1A17] text-[#524C44] dark:text-[#C4BCB0] transition-colors relative cursor-pointer shrink-0"
            title="Village Notices"
            aria-label="Open village notices"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 bg-[#9E3B2B] text-[#FFFEFB] font-mono-num text-[10px] font-semibold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 mt-2 w-80 sm:w-[360px] bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-4 z-50">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                <span className="font-display text-[15px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1]">
                  Panchayat Notices{unreadCount > 0 ? ` (${unreadCount})` : ''}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-medium text-[#1D4E3E] dark:text-[#52A888] ink-underline cursor-pointer whitespace-nowrap"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#EDE8DC] dark:divide-[#2A251F] mt-1">
                {notifications.length === 0 ? (
                  <p className="py-8 text-center text-[12px] text-[#857D71]">
                    No new notices on the desk.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => handleMarkOneRead(n.id)}
                      className={`w-full text-left py-2.5 px-1 transition-colors cursor-pointer ${
                        n.is_read ? 'opacity-65 hover:opacity-100' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p
                          className={`text-[12.5px] leading-snug ${
                            n.is_read
                              ? 'text-[#524C44] dark:text-[#B3AA9C] font-medium'
                              : 'text-[#1F1D1A] dark:text-[#F2ECE1] font-semibold'
                          }`}
                        >
                          {n.title}
                        </p>
                        <span className="font-mono-num text-[10px] text-[#857D71] shrink-0 mt-0.5">
                          {new Date(n.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5 line-clamp-2">
                        {n.message}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
