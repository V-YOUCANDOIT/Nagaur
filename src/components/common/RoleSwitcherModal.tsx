import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { X, ArrowRight } from 'lucide-react';
import { UserRole } from '../../types/index.ts';

interface RoleSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RoleCard {
  role: UserRole;
  email: string;
  name: string;
  description: string;
  keyPermissions: string;
}

const ROLES_LIST: RoleCard[] = [
  {
    role: 'Super Administrator',
    email: 'superadmin@politix.org',
    name: 'Rameshwar Prasad Sharma · Sarpanch',
    description:
      'Gram Panchayat head with full oversight across all 12 wards, audits, budgets, and resolutions.',
    keyPermissions: 'Full access · Audit trail · Ward setup · Grant allocations',
  },
  {
    role: 'Central Administrator',
    email: 'centraladmin@politix.org',
    name: 'Sunita Devi Gurjar · Up-Sarpanch',
    description:
      'Vice president overseeing voucher approvals, ward committees, and ongoing scheme reviews.',
    keyPermissions: 'Voucher sign-off · Projects · Ward allocations',
  },
  {
    role: 'State Coordinator',
    email: 'statecoord@politix.org',
    name: 'Bal Mukund Meena · BDO Liaison',
    description:
      'Coordinates state rural grants, Jal Jeevan Mission works, and connecting road funding.',
    keyPermissions: 'Block schemes · Gram Sabha records · Grants',
  },
  {
    role: 'District Coordinator',
    email: 'districtcoord@politix.org',
    name: 'Harish Chandra Verma · Secretary',
    description:
      'Panchayat Sachiv coordinating field workers, citizen grievances, and resident registers.',
    keyPermissions: 'Field management · Gram Sevaks · Works logs',
  },
  {
    role: 'Constituency Manager',
    email: 'constituency@politix.org',
    name: 'Kailash Meena · Ward 4 Panch',
    description:
      'Leads door-to-door household water surveys, farmer consultations, and ward assemblies.',
    keyPermissions: 'Surveys · Sabhas · Grievance desk',
  },
  {
    role: 'Campaign Manager',
    email: 'campaignmgr@politix.org',
    name: 'Vikram Singh Shekhawat · Works Lead',
    description:
      'Directs the RO drinking water plant and solar street lighting task board and procurement.',
    keyPermissions: 'Kanban board · Expense claims · Milestones',
  },
  {
    role: 'Volunteer / Ground Worker',
    email: 'volunteer@politix.org',
    name: 'Pooja Choudhary · Gram Sevak',
    description:
      'Supports health camp registrations, household survey checklists, and event logistics.',
    keyPermissions: 'Ward tasks · Camp support · Survey collection',
  },
];

export const RoleSwitcherModal: React.FC<RoleSwitcherModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, quickSwitchUser } = useAuth();
  const { showToast } = useToast();

  const handleSelectRole = async (email: string, roleName: string) => {
    try {
      await quickSwitchUser(email);
      showToast(`Switched active desk to ${roleName}`, 'success');
      onClose();
    } catch (e: any) {
      showToast(e.message || 'Failed to switch profile', 'error');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141311]/70 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#DFD9CD] dark:border-[#2F2A24] flex items-start justify-between gap-4">
              <div>
                <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
                  Amloda Council Ledger
                </p>
                <h2 className="font-display text-2xl font-medium text-[#1F1D1A] dark:text-[#F2ECE1] mt-0.5">
                  Switch Leadership Desk
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-[#857D71] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors cursor-pointer"
                aria-label="Close role switcher"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Hairline-Ruled List */}
            <div className="px-6 py-2 overflow-y-auto divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
              {ROLES_LIST.map((r) => {
                const isCurrent = user?.role === r.role;
                return (
                  <button
                    key={r.email}
                    type="button"
                    onClick={() => handleSelectRole(r.email, r.role)}
                    className={`w-full text-left py-4 flex items-start justify-between gap-4 group transition-colors cursor-pointer ${
                      isCurrent ? 'bg-[#E9F0EC]/60 dark:bg-[#1B2B25]/50 -mx-6 px-6' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="font-display text-[16px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1] group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888] transition-colors">
                          {r.role}
                        </span>
                        <span className="text-[12px] text-[#625C53] dark:text-[#A9A193]">
                          {r.name}
                        </span>
                        {isCurrent && (
                          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#1D4E3E] dark:text-[#52A888]">
                            · Active
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#524C44] dark:text-[#B3AA9C] mt-1 leading-relaxed">
                        {r.description}
                      </p>
                      <p className="font-mono-num text-[10.5px] text-[#857D71] dark:text-[#8E8679] mt-1.5">
                        {r.keyPermissions}
                      </p>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 mt-1 transition-transform duration-200 group-hover:translate-x-1 ${
                        isCurrent
                          ? 'text-[#1D4E3E] dark:text-[#52A888]'
                          : 'text-[#A9A193] group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-[#DFD9CD] dark:border-[#2F2A24] bg-[#F6F3EC]/70 dark:bg-[#141311]/50 flex items-center justify-between gap-4 text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
              <span>
                Demo passphrase:{' '}
                <code className="font-mono-num text-[#1F1D1A] dark:text-[#F2ECE1]">
                  politix2026
                </code>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="text-[#1F1D1A] dark:text-[#F2ECE1] font-medium ink-underline cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
