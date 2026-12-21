import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { ArrowRight, Sun, Moon, Lock, Mail } from 'lucide-react';
import { UserRole } from '../../types/index.ts';
import {
  AMLODA_IMAGES,
  AMLODA_VILLAGE_INFO,
  AMLODA_SHOWCASE_TILES,
  AMLODA_SHOWCASE_ROW_B,
} from '../../assets/amlodaAssets.ts';
import { InfiniteTileShow } from '../common/InfiniteTileShow.tsx';
import { ROLE_SUMMARY } from '../../lib/rbac.ts';

interface DemoAccount {
  email: string;
  name: string;
  villageRole: string;
  role: UserRole;
  desc: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'superadmin@politix.org',
    name: 'Rameshwar Prasad Sharma',
    villageRole: 'Sarpanch · सरपंच',
    role: 'Super Administrator',
    desc: 'Executive head of Amloda Gram Panchayat, council approvals & funds',
  },
  {
    email: 'centraladmin@politix.org',
    name: 'Sunita Devi Gurjar',
    villageRole: 'Up-Sarpanch · उप-सरपंच',
    role: 'Central Administrator',
    desc: 'Secretariat coordination, inter-ward allocations & scheme reviews',
  },
  {
    email: 'statecoord@politix.org',
    name: 'Rajesh Meena',
    villageRole: 'Block Dev. Officer',
    role: 'State Coordinator',
    desc: 'District liaison connecting rural welfare grants to Amloda village',
  },
  {
    email: 'districtcoord@politix.org',
    name: 'Dr. Mahendra Choudhary',
    villageRole: 'Health & Sanitation',
    role: 'District Coordinator',
    desc: 'Sub-Center medical staff, sanitation drives & checkup camps',
  },
  {
    email: 'constituency@politix.org',
    name: 'Rekha Bai',
    villageRole: 'Ward 3 Panch',
    role: 'Constituency Manager',
    desc: 'Mahila Mandal lead & door-to-door household water feedback',
  },
  {
    email: 'campaignmgr@politix.org',
    name: 'Vikram Singh Shekhawat',
    villageRole: 'Water & Solar Lead',
    role: 'Campaign Manager',
    desc: '5,000L RO clean water plant & 120 solar street light installation',
  },
  {
    email: 'volunteer@politix.org',
    name: 'Pooja Saini',
    villageRole: 'Gram Vikas Sevak',
    role: 'Volunteer / Ground Worker',
    desc: 'Survey collection, water token registry & Gram Sabha staging',
  },
];

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState('superadmin@politix.org');
  const [password, setPassword] = useState('politix2026');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      showToast('Signed in to Amloda Village Ledger.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Login failed', 'error', 'Authentication Error');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (demoEmail: string, roleName: string) => {
    setEmail(demoEmail);
    setPassword('politix2026');
    setLoading(true);
    try {
      await login(demoEmail, 'politix2026');
      showToast(`Signed in as ${roleName}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Quick login failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen paper-grain bg-[#F6F3EC] dark:bg-[#141311] text-[#1F1D1A] dark:text-[#F2ECE1] transition-colors">
      {/* Editorial Gazette Masthead */}
      <header className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-4">
        <div className="flex items-center justify-between gap-4 pb-3">
          <div className="flex items-center gap-3 text-[12px] text-[#625C53] dark:text-[#A9A193]">
            <span>नागौर जिला · अमलोदा</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">Rajasthan</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#524C44] dark:text-[#C4BCB0] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={isDark ? 'Switch to light paper theme' : 'Switch to evening ink theme'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#DDA052]" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light Paper' : 'Evening Ink'}</span>
          </button>
        </div>

        <div className="gazette-double-rule" />

        <div className="py-5 sm:py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-[-0.025em] leading-[1.04]">
              Nagaur Election Party System
            </h1>
            <p className="text-[13.5px] text-[#524C44] dark:text-[#B3AA9C] mt-1.5">
              Amloda Unit (नागौर जिला चुनाव प्रबंधन प्रणाली) — booth rolls, offline household mapping, Labharthi tracking & local leads.
            </p>
          </div>
          <div className="flex items-center gap-6 font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193] shrink-0">
            <div>
              <span className="block text-[18px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1] leading-none">
                {AMLODA_VILLAGE_INFO.wardsCount}
              </span>
              <span className="uppercase tracking-[0.12em] text-[10px]">Wards</span>
            </div>
            <span className="h-7 w-px bg-[#DFD9CD] dark:bg-[#2F2A24]" />
            <div>
              <span className="block text-[18px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1] leading-none">
                {AMLODA_VILLAGE_INFO.households}
              </span>
              <span className="uppercase tracking-[0.12em] text-[10px]">Homes</span>
            </div>
            <span className="h-7 w-px bg-[#DFD9CD] dark:bg-[#2F2A24]" />
            <div>
              <span className="block text-[18px] font-semibold text-[#1F1D1A] dark:text-[#F2ECE1] leading-none">
                {AMLODA_VILLAGE_INFO.population.toLocaleString()}
              </span>
              <span className="uppercase tracking-[0.12em] text-[10px]">Residents</span>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Editorial Split */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-2.5">
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D]">
                <img
                  src={AMLODA_IMAGES.hero}
                  alt="Morning panorama over Amloda Village"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between px-1.5 pt-2.5 pb-0.5 font-mono-num text-[10.5px] text-[#625C53] dark:text-[#A9A193]">
                <span>Plate 01 — Amloda Village Panorama</span>
                <span>North Rural District</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-[32px] font-medium leading-[1.16] tracking-[-0.015em]">
              One calm local ledger for every Nagaur booth, Panna, and household.
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#524C44] dark:text-[#B3AA9C] mt-4">
              {AMLODA_VILLAGE_INFO.description} Import ECI / CEO Rajasthan PDF rolls locally, pin households on an offline GeoJSON village map, verify Labharthi delivery, and run polling-day turnout logs with zero cloud sync.
            </p>
            <div className="mt-6 pt-4 border-t border-[#DFD9CD] dark:border-[#2F2A24] flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-[#625C53] dark:text-[#A9A193]">
              <span>
                Sarpanch: <strong className="text-[#1F1D1A] dark:text-[#F2ECE1] font-semibold">{AMLODA_VILLAGE_INFO.sarpanch}</strong>
              </span>
              <span>
                Up-Sarpanch: <strong className="text-[#1F1D1A] dark:text-[#F2ECE1] font-semibold">{AMLODA_VILLAGE_INFO.upSarpanch}</strong>
              </span>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Dual-Row Infinite Tile Showcase */}
      <section className="py-8 border-y border-[#DFD9CD] dark:border-[#2F2A24] bg-[#EDE8DC]/45 dark:bg-[#191714]/60 overflow-hidden">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 mb-4 flex items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#625C53] dark:text-[#A9A193]">
              Living Village Archive
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-medium mt-0.5">
              Scenes & Milestones Across Amloda
            </h3>
          </div>
          <span className="hidden sm:inline text-[12px] text-[#625C53] dark:text-[#A9A193]">
            Hover to pause · click any tile to inspect
          </span>
        </div>

        <div className="space-y-4">
          <InfiniteTileShow
            tiles={AMLODA_SHOWCASE_TILES}
            direction="left"
            durationSec={48}
            size="compact"
          />
          <InfiniteTileShow
            tiles={AMLODA_SHOWCASE_ROW_B}
            direction="right"
            durationSec={56}
            size="compact"
          />
        </div>
      </section>

      {/* Sign In & Leadership Directory */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Flat Paper Sign-In Form */}
          <div className="lg:col-span-5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 sm:p-8">
            <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#1D4E3E] dark:text-[#52A888]">
              Portal Sign In
            </p>
            <h2 className="font-display text-2xl font-medium mt-1">
              Open Panchayat Desk
            </h2>
            <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-1 mb-6">
              Enter your village roster credentials or choose a demonstration desk on the right.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] dark:text-[#A9A193] mb-1.5">
                  Official Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#857D71] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="superadmin@politix.org"
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13.5px] text-[#1F1D1A] dark:text-[#F2ECE1] placeholder-[#857D71] focus:outline-none focus:border-[#1D4E3E] dark:focus:border-[#52A888] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] dark:text-[#A9A193] mb-1.5">
                  Passphrase
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#857D71] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13.5px] text-[#1F1D1A] dark:text-[#F2ECE1] placeholder-[#857D71] focus:outline-none focus:border-[#1D4E3E] dark:focus:border-[#52A888] transition-colors"
                  />
                </div>
                <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193] mt-1.5">
                  Default passphrase:{' '}
                  <code className="font-mono-num text-[#1D4E3E] dark:text-[#52A888]">
                    politix2026
                  </code>
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] font-medium text-[13.5px] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ledger-press"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Enter Amloda Ledger</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 pt-4 border-t border-[#EDE8DC] dark:border-[#2A251F] font-mono-num text-[10.5px] text-[#857D71] dark:text-[#8E8679]">
              Stored locally on-premises · bcrypt hashed · zero cloud sync
            </p>
          </div>

          {/* Right: Hairline-Ruled Village Council Directory */}
          <div className="lg:col-span-7">
            <div className="pb-3 border-b border-[#1F1D1A] dark:border-[#F2ECE1] flex items-baseline justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-medium">
                  Council & Role Desks
                </h3>
                <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-0.5">
                  Select any leadership entry below to sign in directly and explore its permissions.
                </p>
              </div>
              <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193] whitespace-nowrap shrink-0">
                7 Roles
              </span>
            </div>

            <div className="divide-y divide-[#DFD9CD] dark:divide-[#2F2A24]">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleQuickDemo(acc.email, acc.name)}
                  disabled={loading}
                  className="w-full text-left py-3.5 px-2 -mx-2 hover:bg-[#EDE8DC]/60 dark:hover:bg-[#1E1B17] transition-colors flex items-center justify-between gap-4 group cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-display text-[16px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1] group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888] transition-colors">
                        {acc.name}
                      </span>
                      <span className="text-[12px] text-[#9A5A12] dark:text-[#DDA052]">
                        {acc.villageRole}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#524C44] dark:text-[#B3AA9C] mt-0.5 truncate">
                      {ROLE_SUMMARY[acc.role]}
                    </p>
                    <p className="font-mono-num text-[10.5px] text-[#857D71] dark:text-[#8E8679] mt-0.5">
                      {acc.role} · {acc.email}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#A9A193] group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888] transition-all duration-200 group-hover:translate-x-1 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#DFD9CD] dark:border-[#2F2A24] py-6 px-5 sm:px-8 text-center text-[12px] text-[#857D71] dark:text-[#8E8679]">
        Nagaur Election Party System · Amloda Unit (नागौर · अमलोदा) · Local SQLite Registry
      </footer>
    </div>
  );
};
