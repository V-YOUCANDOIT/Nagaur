import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { canAccessTab } from './lib/rbac.ts';
import { LoginView } from './components/auth/LoginView.tsx';
import { Sidebar, NavTab } from './components/layout/Sidebar.tsx';
import { Navbar } from './components/layout/Navbar.tsx';
import { RoleSwitcherModal } from './components/common/RoleSwitcherModal.tsx';

// Modules
import { DashboardView } from './components/dashboard/DashboardView.tsx';
import { CampaignsView } from './components/campaigns/CampaignsView.tsx';
import { VolunteersView } from './components/volunteers/VolunteersView.tsx';
import { SurveysView } from './components/surveys/SurveysView.tsx';
import { EventsView } from './components/events/EventsView.tsx';
import { UnitsView } from './components/units/UnitsView.tsx';
import { GeographyView } from './components/geography/GeographyView.tsx';
import { FinancesView } from './components/finances/FinancesView.tsx';
import { AnnouncementsView } from './components/announcements/AnnouncementsView.tsx';
import { AiAssistantView } from './components/ai/AiAssistantView.tsx';
import { ReportsView } from './components/reports/ReportsView.tsx';
import { AuditLogsView } from './components/audit/AuditLogsView.tsx';
import { BoothPannaView } from './components/pms/BoothPannaView.tsx';
import { VoterDirectoryView } from './components/pms/VoterDirectoryView.tsx';
import { BeneficiariesView } from './components/pms/BeneficiariesView.tsx';
import { WarRoomView } from './components/pms/WarRoomView.tsx';
import { FieldActivityView } from './components/pms/FieldActivityView.tsx';
import { MorchasView } from './components/pms/MorchasView.tsx';
import { PosterStudioView } from './components/pms/PosterStudioView.tsx';
import { GrievancesView } from './components/pms/GrievancesView.tsx';

import { ThemeProvider } from './context/ThemeContext.tsx';

const MainApp: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [isRoleSwitcherOpen, setIsRoleSwitcherOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Enforce RBAC route guard whenever user or active role changes
  useEffect(() => {
    if (user && !canAccessTab(user.role, currentTab)) {
      setCurrentTab('dashboard');
    }
  }, [user?.role, currentTab]);

  // Listen for Google Maps Platform quota/auth events
  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen paper-grain bg-[#F6F3EC] dark:bg-[#141311] flex items-center justify-center px-6">
        <div className="text-center">
          <div className="font-display text-4xl text-[#1D4E3E] dark:text-[#52A888] animate-slow-drift mb-3">
            नागौर · अमलोदा
          </div>
          <div className="gazette-double-rule w-32 mx-auto mb-3" />
          <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193]">
            Opening local election ledger…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <div className="min-h-screen paper-grain bg-[#F6F3EC] dark:bg-[#141311] text-[#1F1D1A] dark:text-[#F2ECE1] flex flex-col font-body antialiased transition-colors duration-200">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="flex-1 flex overflow-hidden">
        {/* Archival Ledger Sidebar */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed(!collapsed)}
          onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
        />

        {/* Main Content Sheet */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <Navbar
            currentTab={currentTab}
            onSelectTab={setCurrentTab}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
          />

          <main className="flex-1 pb-20">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {currentTab === 'dashboard' && <DashboardView onNavigate={setCurrentTab} />}
                {currentTab === 'booths' && <BoothPannaView />}
                {currentTab === 'voters' && <VoterDirectoryView />}
                {currentTab === 'beneficiaries' && <BeneficiariesView />}
                {currentTab === 'war-room' && <WarRoomView />}
                {currentTab === 'field-activity' && <FieldActivityView />}
                {currentTab === 'morchas' && <MorchasView />}
                {currentTab === 'poster-studio' && <PosterStudioView />}
                {currentTab === 'grievances' && <GrievancesView />}
                {currentTab === 'campaigns' && <CampaignsView />}
                {currentTab === 'volunteers' && <VolunteersView />}
                {currentTab === 'surveys' && <SurveysView />}
                {currentTab === 'events' && <EventsView />}
                {currentTab === 'units' && <UnitsView />}
                {currentTab === 'geography' && <GeographyView />}
                {currentTab === 'finances' && <FinancesView />}
                {currentTab === 'announcements' && <AnnouncementsView />}
                {currentTab === 'ai-assist' && <AiAssistantView />}
                {currentTab === 'reports' && <ReportsView />}
                {currentTab === 'audit-logs' && <AuditLogsView />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      <RoleSwitcherModal
        isOpen={isRoleSwitcherOpen}
        onClose={() => setIsRoleSwitcherOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MainApp />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
