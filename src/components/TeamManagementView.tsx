import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FolderKanban,
  Link2,
  Lock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
  EvidenceItem,
  IssueActionItem,
  ProjectItem,
  RiskItem,
  TeamMemberItem,
  TeamMemberRole,
  TeamMemberStatus,
} from '../types/grc';
import { formatShortDate } from '../utils/risk';
import {
  APPROVED_TEAM_ROLES,
  TEAM_DEPARTMENTS,
  computeMemberAssignmentBreakdown,
  getMemberInitials,
  isValidEmail,
} from '../utils/team';
import type { MemberAssignmentBreakdown } from '../utils/team';
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';
import {
  ConfirmDialog,
  EmptyState,
  FormField,
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

interface TeamManagementViewProps {
  teamMembers: TeamMemberItem[];
  projects: ProjectItem[];
  risks: RiskItem[];
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  evidence: EvidenceItem[];
  issues: IssueActionItem[];
  canManageAdmin: boolean;
  isInviteModalOpen: boolean;
  onOpenInviteModal: () => void;
  onCloseInviteModal: () => void;
  onInviteMember: (member: TeamMemberItem) => void;
  onUpdateMember: (member: TeamMemberItem) => void;
  onResendInvite: (memberId: string) => void;
  onRevokeInvite: (memberId: string) => void;
  onToggleMemberStatus: (memberId: string) => void;
  nextSequenceNumber: number;
  onNotify: (msg: string) => void;
}

type SortOption = 'name-asc' | 'name-desc' | 'assigned-desc' | 'role' | 'status';

const ROLE_TONE: Record<TeamMemberRole, BadgeTone> = {
  Admin: 'success',
  'Project Manager': 'indigo',
  Auditor: 'info',
  Viewer: 'neutral',
  'Business User': 'warning',
};

const STATUS_TONE: Record<TeamMemberStatus, BadgeTone> = {
  Active: 'success',
  'Pending Invitation': 'warning',
  Deactivated: 'neutral',
};

const STATUS_SORT_WEIGHT: Record<TeamMemberStatus, number> = {
  Active: 3,
  'Pending Invitation': 2,
  Deactivated: 1,
};

interface InviteMemberModalProps {
  isOpen: boolean;
  projects: ProjectItem[];
  existingEmails: Set<string>;
  nextSequenceNumber: number;
  onClose: () => void;
  onSubmit: (member: TeamMemberItem) => void;
}

function InviteMemberModal({
  isOpen,
  projects,
  existingEmails,
  nextSequenceNumber,
  onClose,
  onSubmit,
}: InviteMemberModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamMemberRole>('Viewer');
  const [department, setDepartment] = useState<string>(TEAM_DEPARTMENTS[0]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
  }>({});
  const [generatedInvite, setGeneratedInvite] = useState<{
    memberName: string;
    email: string;
    role: TeamMemberRole;
    path: string;
    fullUrl: string;
  } | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');

  const resetFormFields = () => {
    setName('');
    setEmail('');
    setRole('Viewer');
    setDepartment(TEAM_DEPARTMENTS[0]);
    setSelectedProjectIds([]);
    setNotes('');
    setErrors({});
    setGeneratedInvite(null);
    setCopyStatus('idle');
  };

  useEffect(() => {
    if (!isOpen) return;
    resetFormFields();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleProject = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId],
    );
  };

  const handleCopyInviteLink = async () => {
    if (!generatedInvite) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedInvite.fullUrl);
        setCopyStatus('copied');
        window.setTimeout(() => setCopyStatus('idle'), 2200);
        return;
      }
      setCopyStatus('manual');
    } catch {
      setCopyStatus('manual');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const nextErrors: { name?: string; email?: string } = {};

    if (!trimmedName) {
      nextErrors.name = 'Enter a full name for the team member.';
    }
    if (!trimmedEmail) {
      nextErrors.email = 'Enter a work email address.';
    } else if (!isValidEmail(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address (for example, name@company.com).';
    } else if (existingEmails.has(trimmedEmail)) {
      nextErrors.email = 'A member or pending invitation with this email already exists.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const newMember: TeamMemberItem = {
      id: `TM-${String(nextSequenceNumber).padStart(2, '0')}`,
      name: trimmedName,
      initials: getMemberInitials(trimmedName),
      email: trimmedEmail,
      role,
      department,
      assignedItems: 0,
      assignedProjectIds: selectedProjectIds,
      status: 'Pending Invitation',
      invitedDate: '2026-12-29',
      notes: notes.trim() || undefined,
    };

    const demoToken = `demo-${newMember.id.toLowerCase()}-${Math.random().toString(36).slice(2, 10)}`;
    const path = `/invite/accept/${demoToken}/`;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://opengrc-ui-prototype.vercel.app';

    onSubmit(newMember);
    setGeneratedInvite({
      memberName: newMember.name,
      email: newMember.email,
      role: newMember.role,
      path,
      fullUrl: `${origin}${path}`,
    });
    setCopyStatus('idle');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-member-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close invite member dialog"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#0C6842]">
              <UserPlus className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2
                id="invite-member-title"
                className="text-[17px] font-semibold tracking-[-0.01em] text-[#141F1A]"
              >
                {generatedInvite ? 'Simulated Invitation Link Ready' : 'Invite Team Member'}
              </h2>
              <p className="text-[12.5px] text-[#65756E]">
                {generatedInvite
                  ? 'Demo preview only — no email sent or real token issued.'
                  : 'Simulated invitation — no external email is sent in this prototype.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E6E66] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {generatedInvite ? (
          <div className="animate-tab-enter space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#BCE5CC] bg-[#ECF7F1] p-3.5 text-[12.5px] leading-relaxed text-[#141F1A]">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Demo invitation added to directory</p>
                <p className="mt-0.5 text-[#2A3831]">
                  Simulated pending invite created for{' '}
                  <span className="font-semibold">{generatedInvite.memberName}</span> (
                  <span className="font-mono text-[12px]">{generatedInvite.email}</span>) as{' '}
                  <span className="font-medium">{generatedInvite.role}</span>. No email was sent.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="simulated-invite-url"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2A3831]"
                >
                  <Link2 className="h-3.5 w-3.5 text-[#118253]" strokeWidth={2} />
                  Simulated invitation URL
                </label>
                <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#52615A]">
                  /invite/accept/&lt;token&gt;/
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <input
                  id="simulated-invite-url"
                  type="text"
                  readOnly
                  aria-readonly="true"
                  value={generatedInvite.fullUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[#DCE4DF] bg-[#FAFBFB] px-3 font-mono text-[12px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] ${
                    copyStatus === 'copied'
                      ? 'border border-[#BCE5CC] bg-[#ECF7F1] text-[#0C6842]'
                      : 'bg-[#118253] text-white hover:bg-[#0C6842]'
                  }`}
                >
                  {copyStatus === 'copied' ? (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={2.1} />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>

              <div aria-live="polite" role="status" className="min-h-[18px] text-[11.5px]">
                {copyStatus === 'copied' && (
                  <span className="font-medium text-[#0C6842]">
                    Simulated invitation URL copied to clipboard.
                  </span>
                )}
                {copyStatus === 'manual' && (
                  <span className="font-medium text-[#9A5B06]">
                    Clipboard unavailable in this browser context — select and copy the URL above manually.
                  </span>
                )}
                {copyStatus === 'idle' && (
                  <span className="text-[#6C7B74]">
                    Prototype route pattern:{' '}
                    <span className="font-mono text-[#52615A]">{generatedInvite.path}</span>
                    . Do not treat as a live authentication link.
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EEF2F0] pt-4">
              <button
                type="button"
                onClick={resetFormFields}
                className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
              >
                Invite Another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl bg-[#118253] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-5 sm:px-6">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="invite-name" label="Full name" error={errors.name}>
                <input
                  id="invite-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="e.g., Jordan Patel"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField id="invite-email" label="Work email" error={errors.email}>
                <input
                  id="invite-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="jordan.patel@company.com"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="invite-role" label="Assigned role">
                <select
                  id="invite-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as TeamMemberRole)}
                  className={SELECT_CLASS}
                >
                  {APPROVED_TEAM_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="invite-dept" label="Department">
                <select
                  id="invite-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {TEAM_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[#2A3831]">
                Project scope ({selectedProjectIds.length} selected)
              </span>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] p-2.5 sm:grid-cols-2">
                {projects.map((project) => {
                  const checked = selectedProjectIds.includes(project.id);
                  return (
                    <label
                      key={project.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                        checked
                          ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
                          : 'border-transparent bg-white text-[#2A3831] hover:border-[#DFE6E2]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProject(project.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                      />
                      <span className="min-w-0 leading-snug">
                        <span className="block font-mono text-[11px] font-semibold">
                          {project.id}
                        </span>
                        <span className="block truncate text-[11.5px] text-[#52615A]">
                          {project.name}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <FormField id="invite-notes" label="Invitation note (optional)">
              <textarea
                id="invite-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context for assigned programs, controls, or review expectations..."
                className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
              />
            </FormField>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[#EEF2F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={2.2} />
              Send Invitation
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}

interface MemberDetailModalProps {
  member: TeamMemberItem | null;
  breakdown: MemberAssignmentBreakdown | null;
  projects: ProjectItem[];
  existingEmails: Map<string, string>; // email -> memberId
  canManageAdmin: boolean;
  onClose: () => void;
  onSave: (member: TeamMemberItem) => void;
  onResendInvite: (memberId: string) => void;
  onRequestRevoke: (member: TeamMemberItem) => void;
  onRequestToggleStatus: (member: TeamMemberItem) => void;
}

function MemberDetailModal({
  member,
  breakdown,
  projects,
  existingEmails,
  canManageAdmin,
  onClose,
  onSave,
  onResendInvite,
  onRequestRevoke,
  onRequestToggleStatus,
}: MemberDetailModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamMemberRole>('Viewer');
  const [department, setDepartment] = useState<string>(TEAM_DEPARTMENTS[0]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  useEffect(() => {
    if (!member) return;
    setName(member.name);
    setEmail(member.email);
    setRole(member.role);
    setDepartment(member.department);
    setSelectedProjectIds(member.assignedProjectIds);
    setNotes(member.notes ?? '');
    setErrors({});
  }, [member]);

  useEffect(() => {
    if (!member) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [member, onClose]);

  if (!member || !breakdown) return null;

  const isDirty =
    name.trim() !== member.name ||
    email.trim().toLowerCase() !== member.email.toLowerCase() ||
    role !== member.role ||
    department !== member.department ||
    (notes.trim() || '') !== (member.notes ?? '') ||
    selectedProjectIds.slice().sort().join(',') !==
      member.assignedProjectIds.slice().sort().join(',');

  const toggleProject = (projectId: string) => {
    if (!canManageAdmin) return;
    setSelectedProjectIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId],
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAdmin) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const nextErrors: { name?: string; email?: string } = {};

    if (!trimmedName) {
      nextErrors.name = 'Full name is required.';
    }
    if (!trimmedEmail) {
      nextErrors.email = 'Work email is required.';
    } else if (!isValidEmail(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address.';
    } else {
      const ownerOfEmail = existingEmails.get(trimmedEmail);
      if (ownerOfEmail && ownerOfEmail !== member.id) {
        nextErrors.email = 'Another team member already uses this email.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      ...member,
      name: trimmedName,
      initials: getMemberInitials(trimmedName),
      email: trimmedEmail,
      role,
      department,
      assignedProjectIds: selectedProjectIds,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-detail-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close member details"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <div className="animate-modal-enter relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECF7F1] text-[14px] font-bold text-[#0C6842]">
              {member.initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="member-detail-title"
                  className="truncate text-[17px] font-semibold tracking-[-0.01em] text-[#141F1A]"
                >
                  {member.name}
                </h2>
                <span className="font-mono text-[11.5px] font-medium text-[#6C7B74]">
                  {member.id}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <StatusBadge label={member.role} tone={ROLE_TONE[member.role]} />
                <StatusBadge label={member.status} tone={STATUS_TONE[member.status]} />
                {isDirty && (
                  <StatusBadge label="Unsaved changes" tone="warning" />
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member detail modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5E6E66] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="overflow-y-auto px-5 py-5 sm:px-6">
          {/* Live workload breakdown */}
          <div className="rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-[#2A3831]">
                Live Assigned Records Breakdown
              </p>
              <span className="font-mono text-[12px] font-bold text-[#118253] tabular-nums">
                {breakdown.total} total items
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {[
                { label: 'Projects', value: breakdown.projects },
                { label: 'Risks', value: breakdown.risks },
                { label: 'Controls', value: breakdown.controls },
                { label: 'Tests', value: breakdown.tests },
                { label: 'Evidence', value: breakdown.evidence },
                { label: 'Open Issues', value: breakdown.openIssues },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-[#E5EAE7] bg-white px-2.5 py-2 text-center"
                >
                  <p className="font-mono text-[16px] font-bold leading-tight text-[#141F1A] tabular-nums">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 truncate text-[10.5px] font-medium text-[#65756E]">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#5E6E66]">
              <span>
                Invited: <strong className="font-medium text-[#2A3831]">{formatShortDate(member.invitedDate)}</strong>
              </span>
              <span>
                Last active: <strong className="font-medium text-[#2A3831]">{member.lastActiveDate ? formatShortDate(member.lastActiveDate) : 'Pending activation'}</strong>
              </span>
            </div>
          </div>

          {/* Editable fields */}
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="edit-member-name" label="Full name" error={errors.name}>
                <input
                  id="edit-member-name"
                  type="text"
                  disabled={!canManageAdmin}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-[#F2F4F3]`}
                />
              </FormField>

              <FormField id="edit-member-email" label="Work email" error={errors.email}>
                <input
                  id="edit-member-email"
                  type="email"
                  disabled={!canManageAdmin}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-[#F2F4F3]`}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="edit-member-role" label="Role">
                <select
                  id="edit-member-role"
                  disabled={!canManageAdmin}
                  value={role}
                  onChange={(e) => setRole(e.target.value as TeamMemberRole)}
                  className={`${SELECT_CLASS} disabled:cursor-not-allowed disabled:bg-[#F2F4F3]`}
                >
                  {APPROVED_TEAM_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="edit-member-dept" label="Department">
                <select
                  id="edit-member-dept"
                  disabled={!canManageAdmin}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className={`${SELECT_CLASS} disabled:cursor-not-allowed disabled:bg-[#F2F4F3]`}
                >
                  {TEAM_DEPARTMENTS.includes(department) ? null : (
                    <option value={department}>{department}</option>
                  )}
                  {TEAM_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[#2A3831]">
                Assigned projects ({selectedProjectIds.length})
              </span>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] p-2.5 sm:grid-cols-2">
                {projects.map((project) => {
                  const checked = selectedProjectIds.includes(project.id);
                  return (
                    <label
                      key={project.id}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                        canManageAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                      } ${
                        checked
                          ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
                          : 'border-transparent bg-white text-[#2A3831] hover:border-[#DFE6E2]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canManageAdmin}
                        checked={checked}
                        onChange={() => toggleProject(project.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                      />
                      <span className="min-w-0 leading-snug">
                        <span className="block font-mono text-[11px] font-semibold">
                          {project.id}
                        </span>
                        <span className="block truncate text-[11.5px] text-[#52615A]">
                          {project.name}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <FormField id="edit-member-notes" label="Notes & governance history">
              <textarea
                id="edit-member-notes"
                rows={2}
                disabled={!canManageAdmin}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes on audit scope, delegation, or review history..."
                className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F2F4F3]"
              />
            </FormField>
          </div>

          {/* Lifecycle actions */}
          {canManageAdmin && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EEF2F0] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {member.status === 'Pending Invitation' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onResendInvite(member.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] px-3 text-[12.5px] font-semibold text-[#0C6842] transition-colors hover:bg-[#D8F0E2]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                      Resend Invite
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestRevoke(member)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FACAC6] bg-[#FEECEB] px-3 text-[12.5px] font-semibold text-[#B42318] transition-colors hover:bg-[#FDDAD7]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                      Revoke Invite
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestToggleStatus(member)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold transition-colors ${
                      member.status === 'Active'
                        ? 'border-[#FACAC6] bg-[#FEECEB] text-[#B42318] hover:bg-[#FDDAD7]'
                        : 'border-[#CBE3D5] bg-[#ECF7F1] text-[#0C6842] hover:bg-[#D8F0E2]'
                    }`}
                  >
                    {member.status === 'Active' ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5" strokeWidth={2} />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                        Reactivate
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-xl px-3.5 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={!isDirty}
                  className="h-9 rounded-xl bg-[#118253] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Save Changes
                </button>
              </div>
            </div>
          )}

          {!canManageAdmin && (
            <div className="mt-5 flex justify-end border-t border-[#EEF2F0] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-xl border border-[#DFE6E2] bg-white px-4 text-[13px] font-medium text-[#2A3831] hover:bg-[#F3F6F4]"
              >
                Close
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export function TeamManagementView({
  teamMembers,
  projects,
  risks,
  controls,
  controlTests,
  evidence,
  issues,
  canManageAdmin,
  isInviteModalOpen,
  onOpenInviteModal,
  onCloseInviteModal,
  onInviteMember,
  onUpdateMember,
  onResendInvite,
  onRevokeInvite,
  onToggleMemberStatus,
  nextSequenceNumber,
  onNotify,
}: TeamManagementViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('name-asc');

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<TeamMemberItem | null>(null);
  const [pendingToggle, setPendingToggle] = useState<TeamMemberItem | null>(null);

  const breakdowns = useMemo(() => {
    const map = new Map<string, MemberAssignmentBreakdown>();
    const records = { projects, risks, controls, controlTests, evidence, issues };
    teamMembers.forEach((member) => {
      map.set(member.id, computeMemberAssignmentBreakdown(member.name, records));
    });
    return map;
  }, [teamMembers, projects, risks, controls, controlTests, evidence, issues]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    teamMembers.forEach((m) => set.add(m.department));
    return Array.from(set).sort();
  }, [teamMembers]);

  const kpis = useMemo(() => {
    const active = teamMembers.filter((m) => m.status === 'Active').length;
    const pending = teamMembers.filter((m) => m.status === 'Pending Invitation').length;
    const deactivated = teamMembers.filter((m) => m.status === 'Deactivated').length;
    return { total: teamMembers.length, active, pending, deactivated };
  }, [teamMembers]);

  const existingEmailSet = useMemo(
    () => new Set(teamMembers.map((m) => m.email.toLowerCase())),
    [teamMembers],
  );

  const existingEmailMap = useMemo(() => {
    const map = new Map<string, string>();
    teamMembers.forEach((m) => map.set(m.email.toLowerCase(), m.id));
    return map;
  }, [teamMembers]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = teamMembers.filter((member) => {
      if (roleFilter !== 'ALL' && member.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && member.status !== statusFilter) return false;
      if (departmentFilter !== 'ALL' && member.department !== departmentFilter) return false;
      if (query) {
        const hay = [
          member.id,
          member.name,
          member.email,
          member.role,
          member.department,
          member.status,
          ...member.assignedProjectIds,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return list.slice().sort((a, b) => {
      switch (sortBy) {
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'assigned-desc':
          return (breakdowns.get(b.id)?.total ?? 0) - (breakdowns.get(a.id)?.total ?? 0);
        case 'role':
          return a.role.localeCompare(b.role) || a.name.localeCompare(b.name);
        case 'status':
          return (
            STATUS_SORT_WEIGHT[b.status] - STATUS_SORT_WEIGHT[a.status] ||
            a.name.localeCompare(b.name)
          );
        case 'name-asc':
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [teamMembers, search, roleFilter, statusFilter, departmentFilter, sortBy, breakdowns]);

  const selectedMember = useMemo(
    () => teamMembers.find((m) => m.id === selectedMemberId) ?? null,
    [teamMembers, selectedMemberId],
  );

  const activeSecondaryChips: ActiveFilterChip[] = useMemo(() => {
    const chips: ActiveFilterChip[] = [];
    if (departmentFilter !== 'ALL') {
      chips.push({
        key: 'department',
        label: `Dept: ${departmentFilter}`,
        onClear: () => setDepartmentFilter('ALL'),
      });
    }
    if (sortBy !== 'name-asc') {
      const sortLabel: Record<SortOption, string> = {
        'name-asc': 'Name A–Z',
        'name-desc': 'Name Z–A',
        'assigned-desc': 'Most Assigned',
        role: 'Role',
        status: 'Status',
      };
      chips.push({
        key: 'sort',
        label: `Sort: ${sortLabel[sortBy]}`,
        onClear: () => setSortBy('name-asc'),
      });
    }
    return chips;
  }, [departmentFilter, sortBy]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    roleFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    departmentFilter !== 'ALL' ||
    sortBy !== 'name-asc';

  const mobileActiveFilterCount =
    (roleFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    activeSecondaryChips.length;

  const resetFilters = () => {
    setSearch('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setDepartmentFilter('ALL');
    setSortBy('name-asc');
  };

  if (!canManageAdmin) {
    return (
      <section className="rounded-2xl border border-[#E5EAE7] bg-white p-6 shadow-[var(--shadow-panel)]">
        <EmptyState
          icon={Lock}
          title="Administrator access required"
          description="Team Management is restricted to Admin users. Switch the role preview to Admin to manage members, roles, and invitations."
        />
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Members"
          value={kpis.total}
          sublabel="Directory accounts"
        />
        <CompactStatCard
          label="Active"
          value={kpis.active}
          sublabel="Synced to owner pickers"
          accent="green"
        />
        <CompactStatCard
          label="Pending Invitations"
          value={kpis.pending}
          sublabel="Awaiting acceptance"
        />
        <CompactStatCard
          label="Deactivated"
          value={kpis.deactivated}
          sublabel="Removed from active pickers"
        />
      </div>

      {/* Reconciled directory note */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6E0] bg-[#F6FAF8] px-4 py-2.5 text-[12.5px] text-[#35463E]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#118253]" strokeWidth={2} />
          <span>
            Assigned item counts reflect live records across Projects, Risks, Controls, Testing, Evidence, and Open Issues. Simulated directory — no backend auth enforcement.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenInviteModal}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#118253] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
          Invite Member
        </button>
      </div>

      {/* Filter Toolbar */}
      <CompactFilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, role, department, or project ID..."
        searchAriaLabel="Search team members"
        primaryFilters={
          <>
            <ToolbarSelect
              inline
              ariaLabel="Filter by role"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'ALL', label: 'All Roles' },
                ...APPROVED_TEAM_ROLES.map((r) => ({ value: r, label: r })),
              ]}
            />
            <ToolbarSelect
              inline
              ariaLabel="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'Active', label: 'Active' },
                { value: 'Pending Invitation', label: 'Pending Invitation' },
                { value: 'Deactivated', label: 'Deactivated' },
              ]}
            />
          </>
        }
        mobilePrimaryFilters={
          <>
            <ToolbarSelect
              label="Role"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'ALL', label: 'All Roles' },
                ...APPROVED_TEAM_ROLES.map((r) => ({ value: r, label: r })),
              ]}
            />
            <ToolbarSelect
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'Active', label: 'Active' },
                { value: 'Pending Invitation', label: 'Pending Invitation' },
                { value: 'Deactivated', label: 'Deactivated' },
              ]}
            />
          </>
        }
        secondaryFilters={
          <>
            <ToolbarSelect
              label="Department"
              value={departmentFilter}
              onChange={setDepartmentFilter}
              options={[
                { value: 'ALL', label: 'All Departments' },
                ...departments.map((d) => ({ value: d, label: d })),
              ]}
            />
            <ToolbarSelect
              label="Sort by"
              value={sortBy}
              onChange={(val) => setSortBy(val as SortOption)}
              options={[
                { value: 'name-asc', label: 'Name (A–Z)' },
                { value: 'name-desc', label: 'Name (Z–A)' },
                { value: 'assigned-desc', label: 'Most Assigned Items' },
                { value: 'role', label: 'Role' },
                { value: 'status', label: 'Status' },
              ]}
            />
          </>
        }
        activeSecondaryChips={activeSecondaryChips}
        mobileActiveFilterCount={mobileActiveFilterCount}
        hasActiveFilters={hasActiveFilters}
        onClearSecondary={() => {
          setDepartmentFilter('ALL');
          setSortBy('name-asc');
        }}
        onResetAll={resetFilters}
      />

      {/* Directory Table (Desktop/Tablet) + Cards (Mobile) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFED] px-5 py-3.5">
          <div>
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Member Directory
            </h2>
            <p className="text-[12px] text-[#65756E] tabular-nums">
              Showing {filteredMembers.length} of {teamMembers.length} members
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAE7] bg-[#F8FAF9] px-2.5 py-1 text-[11.5px] font-medium text-[#52615A]">
            <Users className="h-3.5 w-3.5 text-[#118253]" strokeWidth={2} />
            5 Approved Roles
          </span>
        </div>

        {filteredMembers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching team members"
            description="Try adjusting your search query (supports name, email, role, or project ID) or clearing active filters."
            actionLabel="Reset Filters"
            onAction={resetFilters}
          />
        ) : (
          <>
            {/* Desktop / Tablet Table (no horizontal scrolling) */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F8FAF9] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                    <th className="w-[34%] px-4 py-3 xl:w-[26%] xl:px-5">Member</th>
                    <th className="w-[22%] px-2 py-3 xl:w-[16%] xl:px-3">Role</th>
                    <th className="hidden px-3 py-3 xl:table-cell xl:w-[16%]">Department</th>
                    <th className="w-[12%] px-2 py-3 xl:w-[11%] xl:px-3">Projects</th>
                    <th className="w-[9%] px-2 py-3 text-right xl:w-[9%] xl:px-3">Assigned</th>
                    <th className="w-[16%] px-2 py-3 xl:w-[14%] xl:px-3">Status</th>
                    <th className="w-[7%] px-2 py-3 text-right xl:w-[8%] xl:px-3">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {filteredMembers.map((member) => {
                    const stat = breakdowns.get(member.id);
                    const total = stat?.total ?? 0;
                    return (
                      <tr
                        key={member.id}
                        onClick={() => setSelectedMemberId(member.id)}
                        className="cursor-pointer transition-colors hover:bg-[#F7FAF8]"
                      >
                        <td className="px-4 py-3.5 align-middle xl:px-5">
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[12px] font-bold ${
                                member.status === 'Active'
                                  ? 'bg-[#ECF7F1] text-[#0C6842]'
                                  : member.status === 'Pending Invitation'
                                  ? 'bg-[#FEF3DD] text-[#9A5B06]'
                                  : 'bg-[#EEF1EF] text-[#65756E]'
                              }`}
                            >
                              {member.initials}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-semibold text-[#141F1A]">
                                {member.name}
                              </p>
                              <p className="truncate text-[12px] text-[#65756E]">
                                {member.email}
                                <span className="xl:hidden"> · {member.department}</span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-3.5 align-middle xl:px-3">
                          <StatusBadge
                            label={member.role}
                            tone={ROLE_TONE[member.role]}
                          />
                        </td>
                        <td className="hidden px-3 py-3.5 align-middle xl:table-cell">
                          <span className="block truncate text-[12.5px] text-[#35463E]">
                            {member.department}
                          </span>
                        </td>
                        <td className="px-2 py-3.5 align-middle xl:px-3">
                          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#2A3831]">
                            <FolderKanban
                              className="h-3.5 w-3.5 shrink-0 text-[#788780]"
                              strokeWidth={2}
                            />
                            <span className="font-mono tabular-nums">
                              {member.assignedProjectIds.length}
                            </span>
                            <span className="hidden truncate text-[11.5px] font-normal text-[#6C7B74] xl:inline">
                              {member.assignedProjectIds.length === 1
                                ? member.assignedProjectIds[0]
                                : member.assignedProjectIds.length > 1
                                ? `${member.assignedProjectIds[0]}+${member.assignedProjectIds.length - 1}`
                                : 'None'}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-3.5 text-right align-middle xl:px-3">
                          <span
                            title={
                              stat
                                ? `${stat.projects}P · ${stat.risks}R · ${stat.controls}C · ${stat.tests}T · ${stat.evidence}E · ${stat.openIssues}I`
                                : undefined
                            }
                            className="font-mono text-[13px] font-semibold text-[#141F1A] tabular-nums"
                          >
                            {total}
                          </span>
                        </td>
                        <td className="px-2 py-3.5 align-middle xl:px-3">
                          <StatusBadge
                            label={
                              member.status === 'Pending Invitation'
                                ? 'Pending'
                                : member.status
                            }
                            tone={STATUS_TONE[member.status]}
                          />
                        </td>
                        <td className="px-2 py-3.5 text-right align-middle xl:px-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMemberId(member.id);
                            }}
                            aria-label={`Edit ${member.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5C6B64] transition-colors hover:bg-[#ECF7F1] hover:text-[#118253]"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {filteredMembers.map((member) => {
                const total = breakdowns.get(member.id)?.total ?? 0;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedMemberId(member.id)}
                    className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-[#F7FAF8]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[12px] font-bold ${
                            member.status === 'Active'
                              ? 'bg-[#ECF7F1] text-[#0C6842]'
                              : member.status === 'Pending Invitation'
                              ? 'bg-[#FEF3DD] text-[#9A5B06]'
                              : 'bg-[#EEF1EF] text-[#65756E]'
                          }`}
                        >
                          {member.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-[#141F1A]">
                            {member.name}
                          </p>
                          <p className="truncate text-[12px] text-[#65756E]">
                            {member.email}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        label={
                          member.status === 'Pending Invitation'
                            ? 'Pending'
                            : member.status
                        }
                        tone={STATUS_TONE[member.status]}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          label={member.role}
                          tone={ROLE_TONE[member.role]}
                        />
                        <span className="text-[11.5px] text-[#5C6B64]">
                          {member.department}
                        </span>
                      </div>
                      <span className="font-mono text-[11.5px] font-semibold text-[#35463E] tabular-nums">
                        {member.assignedProjectIds.length} proj · {total} items
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Modals */}
      <InviteMemberModal
        isOpen={isInviteModalOpen}
        projects={projects}
        existingEmails={existingEmailSet}
        nextSequenceNumber={nextSequenceNumber}
        onClose={onCloseInviteModal}
        onSubmit={onInviteMember}
      />

      <MemberDetailModal
        member={selectedMember}
        breakdown={selectedMember ? breakdowns.get(selectedMember.id) ?? null : null}
        projects={projects}
        existingEmails={existingEmailMap}
        canManageAdmin={canManageAdmin}
        onClose={() => setSelectedMemberId(null)}
        onSave={onUpdateMember}
        onResendInvite={(id) => {
          onResendInvite(id);
          onNotify('Simulated invitation resent');
        }}
        onRequestRevoke={(member) => setPendingRevoke(member)}
        onRequestToggleStatus={(member) => setPendingToggle(member)}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingRevoke)}
        title="Revoke pending invitation?"
        description={
          pendingRevoke
            ? `Remove the pending invitation for ${pendingRevoke.name} (${pendingRevoke.email}). You can send a new invitation later.`
            : ''
        }
        confirmLabel="Revoke Invitation"
        destructive
        onCancel={() => setPendingRevoke(null)}
        onConfirm={() => {
          if (pendingRevoke) {
            onRevokeInvite(pendingRevoke.id);
            if (selectedMemberId === pendingRevoke.id) {
              setSelectedMemberId(null);
            }
          }
          setPendingRevoke(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingToggle)}
        title={
          pendingToggle?.status === 'Active'
            ? 'Deactivate team member?'
            : 'Reactivate team member?'
        }
        description={
          pendingToggle?.status === 'Active'
            ? `${pendingToggle.name} will be marked Deactivated and removed from active owner selectors. Existing assigned records remain intact for audit traceability.`
            : `${pendingToggle?.name ?? 'This member'} will be marked Active and restored to owner selectors.`
        }
        confirmLabel={
          pendingToggle?.status === 'Active' ? 'Deactivate' : 'Reactivate'
        }
        destructive={pendingToggle?.status === 'Active'}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => {
          if (pendingToggle) {
            onToggleMemberStatus(pendingToggle.id);
          }
          setPendingToggle(null);
        }}
      />
    </div>
  );
}
