import React, { useState, useEffect } from 'react';
import { User, OrganizationalUnit, UserRole } from '../../types/index.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import {
  Users,
  Plus,
  Search,
  Filter,
  Mail,
  Phone,
  Building2,
  CheckCircle,
  Clock,
  Shield,
  Edit,
  UserCheck,
  UserX,
  FileSpreadsheet
} from 'lucide-react';

export const VolunteersView: React.FC = () => {
  const { user, canManageUsers } = useAuth();
  const { showToast } = useToast();

  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [units, setUnits] = useState<OrganizationalUnit[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any | null>(null);

  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('politix2026');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('Volunteer / Ground Worker');
  const [unitId, setUnitId] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'Suspended'>('Active');
  const [submitting, setSubmitting] = useState(false);

  const fetchVolunteers = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<any[]>(
        `/api/volunteers?role=${roleFilter}&unit_id=${unitFilter}&status=${statusFilter}&search=${encodeURIComponent(search)}`
      );
      setVolunteers(data);
    } catch (e: any) {
      showToast(e.message || 'Failed to load volunteers', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchUnits = async () => {
    try {
      const data = await apiRequest<OrganizationalUnit[]>('/api/units');
      setUnits(data);
    } catch (e) {
      // ignore
    }
  };

  useEffect(() => {
    fetchVolunteers();
    fetchUnits();
  }, [roleFilter, unitFilter, statusFilter, search]);

  const handleOpenModal = (member?: any) => {
    if (member) {
      setEditingMember(member);
      setFullName(member.full_name);
      setEmail(member.email);
      setPhone(member.phone || '');
      setRole(member.role);
      setUnitId(member.unit_id || '');
      setStatus(member.status);
    } else {
      setEditingMember(null);
      setFullName('');
      setEmail('');
      setPassword('politix2026');
      setPhone('+1 (555) 019-20');
      setRole('Volunteer / Ground Worker');
      setUnitId(units[0]?.id || '');
      setStatus('Active');
    }
    setIsModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;

    setSubmitting(true);
    try {
      if (editingMember) {
        await apiRequest(`/api/volunteers/${editingMember.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            full_name: fullName,
            phone,
            role,
            unit_id: unitId || null,
            status
          })
        });
        showToast(`Member profile "${fullName}" updated`, 'success');
      } else {
        await apiRequest('/api/volunteers', {
          method: 'POST',
          body: JSON.stringify({
            full_name: fullName,
            email,
            password,
            phone,
            role,
            unit_id: unitId || null
          })
        });
        showToast(`New party member "${fullName}" added to roster!`, 'success');
      }
      setIsModalOpen(false);
      fetchVolunteers();
    } catch (e: any) {
      showToast(e.message || 'Failed to save member', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (member: any) => {
    const nextStatus = member.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiRequest(`/api/volunteers/${member.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus })
      });
      showToast(`Member status changed to ${nextStatus}`, 'info');
      fetchVolunteers();
    } catch (e: any) {
      showToast(e.message || 'Status update failed', 'error');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-[1340px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-medium text-[#1F1D1A] dark:text-white tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1D4E3E] dark:text-[#52A888]" />
            Amloda Panchayat Council & Field Volunteer Roster
          </h2>
          <p className="text-xs text-[#625C53] dark:text-[#857D71]">
            Registered village council members, ward representatives, health facilitators, and field workers.
          </p>
        </div>

        {canManageUsers && (
          <button
            onClick={() => handleOpenModal()}
            className="px-4 py-2 rounded-lg bg-[#1D4E3E] dark:bg-[#52A888] hover:bg-[#163C30] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-xs font-semibold shadow-md shadow-none transition-all flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Member / Worker</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] rounded-sm p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#857D71] absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] rounded-lg text-xs text-[#1F1D1A] dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
          />
        </div>

        <div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] rounded-lg text-xs text-[#423D36] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
          >
            <option value="all">All Roles</option>
            <option value="Volunteer / Ground Worker">Volunteers Only</option>
            <option value="Campaign Manager">Campaign Managers</option>
            <option value="Constituency Manager">Ward Panch Leaders</option>
            <option value="District Coordinator">Panchayat Secretary</option>
            <option value="State Coordinator">Block Liaison</option>
            <option value="Central Administrator">Up-Sarpanch</option>
            <option value="Super Administrator">Sarpanch (Executive)</option>
          </select>
        </div>

        <div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] rounded-lg text-xs text-[#423D36] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
          >
            <option value="all">All Organizational Units</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.type})
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active Only</option>
            <option value="Inactive">Inactive</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
      </div>

      {/* Directory Table / Cards */}
      <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] rounded-sm shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EDE8DC] dark:border-[#2F2A24] flex items-center justify-between">
          <span className="text-xs font-bold text-[#1F1D1A] dark:text-white uppercase tracking-wider">
            Amloda Cadre Roster ({volunteers.length})
          </span>
          <span className="text-[11px] text-[#625C53] dark:text-[#857D71]">
            {volunteers.filter(v => v.status === 'Active').length} Active Field Deployments
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#423D36] dark:text-[#C4BCB0]">
            <thead className="bg-[#F6F3EC] dark:bg-[#141311]/80 border-b border-[#DFD9CD] dark:border-[#2F2A24] text-[10px] text-[#625C53] dark:text-[#857D71] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Member Details</th>
                <th className="py-3 px-4">Role & Clearance</th>
                <th className="py-3 px-4">Assigned Ward</th>
                <th className="py-3 px-4">Tasks Completed</th>
                <th className="py-3 px-4">Status</th>
                {canManageUsers && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {volunteers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#857D71]">
                    No members found matching your search filters.
                  </td>
                </tr>
              ) : (
                volunteers.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F6F3EC] dark:hover:bg-[#26221D]/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#1F1D1A] dark:text-white text-xs">{v.full_name}</div>
                      <div className="text-[11px] text-[#625C53] dark:text-[#857D71] flex items-center gap-1 font-mono mt-0.5">
                        <Mail className="w-3 h-3 text-[#857D71]" />
                        <span>{v.email}</span>
                      </div>
                      {v.phone && (
                        <div className="text-[10px] text-[#857D71] flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-[#857D71]" />
                          <span>{v.phone}</span>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        v.role.includes('Admin') ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800' :
                        v.role.includes('Coordinator') ? 'bg-blue-100 dark:bg-[#1B2B25] text-blue-800 dark:text-[#6CC0A0] border-[#CBD8D1] dark:border-[#2C463B]' :
                        v.role.includes('Manager') ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800' :
                        'bg-[#EDE8DC] dark:bg-[#26221D] text-[#423D36] dark:text-[#C4BCB0] border-[#DFD9CD] dark:border-[#3E372F]'
                      }`}>
                        {v.role}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-xs text-[#1F1D1A] dark:text-white font-medium flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-[#1D4E3E] dark:text-[#52A888] shrink-0" />
                        <span>{v.unit_name || 'Amloda Gram Panchayat'}</span>
                      </div>
                      <div className="text-[10px] text-[#857D71] mt-0.5">
                        {v.district_name || 'Amloda Block, Rajasthan'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>{v.completed_tasks_count || 0}</span>
                        <span className="text-[#857D71] font-normal">/ {v.assigned_tasks_count || 0}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        v.status === 'Active' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800' :
                        v.status === 'Inactive' ? 'bg-[#EDE8DC] text-[#423D36] dark:bg-[#26221D] dark:text-[#857D71] border-[#C9C0B0] dark:border-[#3E372F]' :
                        'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-400 border-red-300 dark:border-red-800'
                      }`}>
                        {v.status}
                      </span>
                    </td>

                    {canManageUsers && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenModal(v)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                            title="Edit Member"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(v)}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              v.status === 'Active'
                                ? 'bg-slate-800 hover:bg-red-950 text-[#857D71] hover:text-red-300'
                                : 'bg-slate-800 hover:bg-emerald-950 text-[#857D71] hover:text-emerald-300'
                            }`}
                            title={v.status === 'Active' ? 'Deactivate Member' : 'Activate Member'}
                          >
                            {v.status === 'Active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Member Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-sm w-full max-w-lg p-6 shadow-lg max-h-[90vh] overflow-y-auto space-y-4">
            <h3 className="text-base font-bold text-white mb-2">
              {editingMember ? 'Edit Member Profile' : 'Enroll New Party Member'}
            </h3>

            <form onSubmit={handleSaveMember} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Legal / Roster Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Maya Patel"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    disabled={!!editingMember}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="cadre@politix.org"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 019-..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">System Role *</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                  >
                    <option value="Volunteer / Ground Worker">Volunteer / Ground Worker</option>
                    <option value="Campaign Manager">Campaign Manager</option>
                    <option value="Constituency Manager">Constituency Manager</option>
                    <option value="District Coordinator">District Coordinator</option>
                    <option value="State Coordinator">State Coordinator</option>
                    <option value="Central Administrator">Central Administrator</option>
                    <option value="Super Administrator">Super Administrator</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Organizational Unit</label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                  >
                    <option value="">Unassigned</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editingMember && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Account Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#1D4E3E] dark:focus:ring-[#52A888]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              )}

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#1D4E3E] dark:bg-[#52A888] hover:bg-[#163C30] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-xs font-semibold cursor-pointer shadow-md shadow-none disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingMember ? 'Update Profile' : 'Register Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
