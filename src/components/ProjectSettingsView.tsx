import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Bell,
  Building2,
  ClipboardList,
  FolderCog,
  Gauge,
  History,
  Info,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CustomFieldConfig,
  CustomFieldEntity,
  CustomFieldType,
  HistoryEntry,
  ProjectItem,
  ProjectTypeConfig,
  RiskScaleConfig,
  RiskScaleOverride,
  SettingsAuditEntry,
  WorkspaceSettings,
} from '../types/grc';
import { getRecordHistory } from '../data/historyData';
import { HistoryTimeline, RecordDetailTabs } from './HistoryTimeline';
import type { RecordDetailTabId } from './HistoryTimeline';
import {
  DEFAULT_RISK_SCALE_CONFIG,
  formatShortDate,
  getRiskSeverityFromScore,
  isValidRiskScaleOverride,
} from '../utils/risk';
import { CompactStatCard } from './ui/CompactFilterToolbar';
import {
  ConfirmDialog,
  EmptyState,
  FormField,
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';

interface ProjectSettingsViewProps {
  projectTypes: ProjectTypeConfig[];
  projects: ProjectItem[];
  riskScaleConfig: RiskScaleConfig;
  customFields: CustomFieldConfig[];
  workspaceSettings: WorkspaceSettings;
  settingsAudit: SettingsAuditEntry[];
  historyEntries?: HistoryEntry[];
  canManageAdmin: boolean;
  isCreateProjectTypeOpen: boolean;
  onOpenCreateProjectType: () => void;
  onCloseCreateProjectType: () => void;
  onSaveProjectType: (item: ProjectTypeConfig, mode: 'create' | 'edit') => void;
  onToggleArchiveProjectType: (id: string) => void;
  onDeleteProjectType: (id: string) => void;
  onSaveRiskScaleConfig: (config: RiskScaleConfig) => void;
  onSaveCustomField: (field: CustomFieldConfig, mode: 'create' | 'edit') => void;
  onDeleteCustomField: (id: string) => void;
  onSaveWorkspaceSettings: (settings: WorkspaceSettings, sectionLabel: string) => void;
  onNotify: (msg: string) => void;
}

type SettingsTab =
  | 'project-types'
  | 'risk-scales'
  | 'custom-fields'
  | 'preferences'
  | 'organization';

const SETTINGS_TABS: {
  id: SettingsTab;
  label: string;
  icon: typeof FolderCog;
}[] = [
  { id: 'project-types', label: 'Project Types', icon: FolderCog },
  { id: 'risk-scales', label: 'Risk Scales & Thresholds', icon: Gauge },
  { id: 'custom-fields', label: 'Custom Fields', icon: ClipboardList },
  { id: 'preferences', label: 'Workspace Preferences', icon: Bell },
  { id: 'organization', label: 'Organization & AI Governance', icon: Building2 },
];

const DEFAULT_FRAMEWORKS = [
  'SOC 2 Type II',
  'ISO 27001:2022',
  'GDPR',
  'NIST CSF',
  'Vendor Risk',
  'HIPAA',
  'PCI DSS',
];

const FIELD_TYPES: CustomFieldType[] = ['Text', 'Number', 'Select', 'Date', 'Boolean'];
const FIELD_ENTITIES: CustomFieldEntity[] = ['Project', 'Risk', 'Control'];

/* -------------------------------------------------------------------------- */
/*                           Project Type Modal                               */
/* -------------------------------------------------------------------------- */

interface ProjectTypeModalProps {
  isOpen: boolean;
  initialItem: ProjectTypeConfig | null;
  existingNames: Map<string, string>; // lowercase name -> id
  globalRiskScale: RiskScaleConfig;
  historyEntries?: HistoryEntry[];
  onClose: () => void;
  onSubmit: (item: ProjectTypeConfig, mode: 'create' | 'edit') => void;
}

function ProjectTypeModal({
  isOpen,
  initialItem,
  existingNames,
  globalRiskScale,
  historyEntries = [],
  onClose,
  onSubmit,
}: ProjectTypeModalProps) {
  const mode = initialItem ? 'edit' : 'create';
  const [modalTab, setModalTab] = useState<RecordDetailTabId>('details');
  const [name, setName] = useState('');
  const [defaultFramework, setDefaultFramework] = useState('SOC 2 Type II');
  const [slaDays, setSlaDays] = useState('14');
  const [requireEvidence, setRequireEvidence] = useState(true);
  const [description, setDescription] = useState('');
  const [useScaleOverride, setUseScaleOverride] = useState(false);
  const [overrideDraft, setOverrideDraft] = useState<RiskScaleOverride>(() => ({
    likelihoodLabels: { ...globalRiskScale.likelihoodLabels },
    impactLabels: { ...globalRiskScale.impactLabels },
    mediumThreshold: globalRiskScale.mediumThreshold,
    highThreshold: globalRiskScale.highThreshold,
  }));
  const [errors, setErrors] = useState<{
    name?: string;
    slaDays?: string;
    scaleOverride?: string;
  }>({});

  const typeHistory = useMemo(
    () =>
      initialItem
        ? getRecordHistory(historyEntries, 'project-type', initialItem.id)
        : [],
    [historyEntries, initialItem],
  );

  useEffect(() => {
    if (!isOpen) return;
    setModalTab('details');
    if (initialItem) {
      setName(initialItem.name);
      setDefaultFramework(initialItem.defaultFramework);
      setSlaDays(String(initialItem.slaDays));
      setRequireEvidence(initialItem.requireEvidence);
      setDescription(initialItem.description ?? '');
      if (initialItem.riskScaleOverride) {
        setUseScaleOverride(true);
        setOverrideDraft({
          likelihoodLabels: { ...initialItem.riskScaleOverride.likelihoodLabels },
          impactLabels: { ...initialItem.riskScaleOverride.impactLabels },
          mediumThreshold: initialItem.riskScaleOverride.mediumThreshold,
          highThreshold: initialItem.riskScaleOverride.highThreshold,
        });
      } else {
        setUseScaleOverride(false);
        setOverrideDraft({
          likelihoodLabels: { ...globalRiskScale.likelihoodLabels },
          impactLabels: { ...globalRiskScale.impactLabels },
          mediumThreshold: globalRiskScale.mediumThreshold,
          highThreshold: globalRiskScale.highThreshold,
        });
      }
    } else {
      setName('');
      setDefaultFramework('SOC 2 Type II');
      setSlaDays('14');
      setRequireEvidence(true);
      setDescription('');
      setUseScaleOverride(false);
      setOverrideDraft({
        likelihoodLabels: { ...globalRiskScale.likelihoodLabels },
        impactLabels: { ...globalRiskScale.impactLabels },
        mediumThreshold: globalRiskScale.mediumThreshold,
        highThreshold: globalRiskScale.highThreshold,
      });
    }
    setErrors({});
  }, [globalRiskScale, isOpen, initialItem]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedSla = Number(slaDays);
    const nextErrors: {
      name?: string;
      slaDays?: string;
      scaleOverride?: string;
    } = {};

    if (!trimmedName) {
      nextErrors.name = 'Project type name is required.';
    } else {
      const existingId = existingNames.get(trimmedName.toLowerCase());
      if (existingId && existingId !== initialItem?.id) {
        nextErrors.name = 'A project type with this name already exists.';
      }
    }

    if (!Number.isInteger(parsedSla) || parsedSla < 1 || parsedSla > 365) {
      nextErrors.slaDays = 'Enter a whole number between 1 and 365 days.';
    }

    let cleanedOverride: RiskScaleOverride | undefined;
    if (useScaleOverride) {
      const med = Math.round(Number(overrideDraft.mediumThreshold));
      const high = Math.round(Number(overrideDraft.highThreshold));
      const likelihoodLabels: Record<number, string> = {};
      const impactLabels: Record<number, string> = {};
      for (const lvl of [1, 2, 3, 4, 5]) {
        likelihoodLabels[lvl] = overrideDraft.likelihoodLabels[lvl]?.trim() ?? '';
        impactLabels[lvl] = overrideDraft.impactLabels[lvl]?.trim() ?? '';
      }
      const candidate: RiskScaleOverride = {
        likelihoodLabels,
        impactLabels,
        mediumThreshold: med,
        highThreshold: high,
      };
      if (!isValidRiskScaleOverride(candidate)) {
        nextErrors.scaleOverride =
          'Ensure all 1–5 labels are filled and 2 ≤ Medium < High ≤ 25.';
      } else {
        cleanedOverride = candidate;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const saved: ProjectTypeConfig = {
      id: initialItem?.id ?? `PT-${Date.now().toString().slice(-4)}`,
      name: trimmedName,
      defaultFramework: defaultFramework.trim() || 'SOC 2 Type II',
      slaDays: parsedSla,
      requireEvidence,
      activeProjects: initialItem?.activeProjects ?? 0,
      description: description.trim() || undefined,
      archived: initialItem?.archived ?? false,
      riskScaleOverride: cleanedOverride,
      updatedAt: '2026-12-29',
      updatedBy: 'Elena Vance',
    };
    onSubmit(saved, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-type-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close project type modal"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="project-type-modal-title"
              className="text-[17px] font-semibold tracking-[-0.01em] text-[#141F1A]"
            >
              {mode === 'create' ? 'Add Project Type' : 'Edit Project Type'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              Changes sync immediately to Create Project, Projects filters, and risk scale lookups.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E6E66] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {mode === 'edit' && (
          <RecordDetailTabs
            activeTab={modalTab}
            onTabChange={setModalTab}
            historyCount={typeHistory.length}
            idPrefix="project-type-detail"
          />
        )}

        {mode === 'edit' && modalTab === 'history' ? (
          <div
            id="project-type-detail-panel-history"
            role="tabpanel"
            aria-labelledby="project-type-detail-tab-history"
            className="subtle-scroll animate-content-enter flex-1 overflow-y-auto px-5 py-5 sm:px-6"
          >
            <HistoryTimeline
              entries={typeHistory}
              variant="compact"
              showCoverageNote
              emptyTitle={`No demo history for ${initialItem?.id ?? 'this project type'}`}
              emptyDescription="No demo sample events have been recorded for this project type template in this prototype."
            />
            <div className="mt-5 flex justify-end border-t border-[#EEF2F0] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
        <form
          id="project-type-detail-panel-details"
          onSubmit={handleSubmit}
          className="subtle-scroll animate-content-enter flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6"
        >
          <FormField id="pt-name" label="Type name" error={errors.name}>
            <input
              id="pt-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Security Readiness Sprint"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="pt-framework" label="Default framework">
              <select
                id="pt-framework"
                value={defaultFramework}
                onChange={(e) => setDefaultFramework(e.target.value)}
                className={SELECT_CLASS}
              >
                {DEFAULT_FRAMEWORKS.includes(defaultFramework) ? null : (
                  <option value={defaultFramework}>{defaultFramework}</option>
                )}
                {DEFAULT_FRAMEWORKS.map((fw) => (
                  <option key={fw} value={fw}>
                    {fw}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="pt-sla" label="Remediation SLA (days)" error={errors.slaDays}>
              <input
                id="pt-sla"
                type="number"
                min={1}
                max={365}
                value={slaDays}
                onChange={(e) => {
                  setSlaDays(e.target.value);
                  if (errors.slaDays) setErrors((prev) => ({ ...prev, slaDays: undefined }));
                }}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField id="pt-desc" label="Description (optional)">
            <textarea
              id="pt-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When should teams select this project template?"
              className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] px-3.5 py-3">
            <div>
              <span className="block text-[13px] font-medium text-[#141F1A]">
                Require supporting evidence
              </span>
              <span className="block text-[11.5px] text-[#65756E]">
                Enforce artifact attachment before marking tests complete.
              </span>
            </div>
            <input
              type="checkbox"
              checked={requireEvidence}
              onChange={(e) => setRequireEvidence(e.target.checked)}
              className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
            />
          </label>

          {/* Optional per-project-type risk scale override */}
          <div className="rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <span className="block text-[13px] font-semibold text-[#141F1A]">
                  Override default risk scale
                </span>
                <span className="block text-[11.5px] text-[#65756E]">
                  Customize Impact/Likelihood labels (1–5) and severity cutoffs for projects of this type.
                </span>
              </div>
              <input
                type="checkbox"
                checked={useScaleOverride}
                onChange={(e) => {
                  setUseScaleOverride(e.target.checked);
                  if (errors.scaleOverride) {
                    setErrors((prev) => ({ ...prev, scaleOverride: undefined }));
                  }
                }}
                className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
              />
            </label>

            {useScaleOverride && (
              <div className="mt-3.5 space-y-3 border-t border-[#E5EAE7] pt-3">
                <div className="grid grid-cols-2 gap-3">
                  <FormField id="pt-med-threshold" label="Medium threshold">
                    <input
                      id="pt-med-threshold"
                      type="number"
                      min={2}
                      max={24}
                      value={overrideDraft.mediumThreshold}
                      onChange={(e) => {
                        setOverrideDraft((prev) => ({
                          ...prev,
                          mediumThreshold: Number(e.target.value),
                        }));
                        setErrors((prev) => ({ ...prev, scaleOverride: undefined }));
                      }}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="pt-high-threshold" label="High threshold">
                    <input
                      id="pt-high-threshold"
                      type="number"
                      min={3}
                      max={25}
                      value={overrideDraft.highThreshold}
                      onChange={(e) => {
                        setOverrideDraft((prev) => ({
                          ...prev,
                          highThreshold: Number(e.target.value),
                        }));
                        setErrors((prev) => ({ ...prev, scaleOverride: undefined }));
                      }}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                      Likelihood (1–5)
                    </p>
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <div key={`pt-l-${lvl}`} className="flex items-center gap-1.5">
                        <span className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DFE6E2] bg-white font-mono text-[11px] font-bold text-[#118253]">
                          {lvl}
                        </span>
                        <input
                          type="text"
                          aria-label={`Project type likelihood label ${lvl}`}
                          value={overrideDraft.likelihoodLabels[lvl] ?? ''}
                          onChange={(e) =>
                            setOverrideDraft((prev) => ({
                              ...prev,
                              likelihoodLabels: {
                                ...prev.likelihoodLabels,
                                [lvl]: e.target.value,
                              },
                            }))
                          }
                          className="h-8 w-full rounded-lg border border-[#DFE6E2] bg-white px-2.5 text-[12px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                      Impact (1–5)
                    </p>
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <div key={`pt-i-${lvl}`} className="flex items-center gap-1.5">
                        <span className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DFE6E2] bg-white font-mono text-[11px] font-bold text-[#118253]">
                          {lvl}
                        </span>
                        <input
                          type="text"
                          aria-label={`Project type impact label ${lvl}`}
                          value={overrideDraft.impactLabels[lvl] ?? ''}
                          onChange={(e) =>
                            setOverrideDraft((prev) => ({
                              ...prev,
                              impactLabels: {
                                ...prev.impactLabels,
                                [lvl]: e.target.value,
                              },
                            }))
                          }
                          className="h-8 w-full rounded-lg border border-[#DFE6E2] bg-white px-2.5 text-[12px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {errors.scaleOverride && (
                  <p className="rounded-lg border border-[#FACAC6] bg-[#FEECEB] px-2.5 py-1.5 text-[12px] font-medium text-[#B42318]">
                    {errors.scaleOverride}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#EEF2F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
            >
              {mode === 'create' ? 'Create Project Type' : 'Save Changes'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Custom Field Modal                              */
/* -------------------------------------------------------------------------- */

interface CustomFieldModalProps {
  isOpen: boolean;
  defaultEntity: CustomFieldEntity;
  initialField: CustomFieldConfig | null;
  existingFields: CustomFieldConfig[];
  onClose: () => void;
  onSubmit: (field: CustomFieldConfig, mode: 'create' | 'edit') => void;
}

function CustomFieldModal({
  isOpen,
  defaultEntity,
  initialField,
  existingFields,
  onClose,
  onSubmit,
}: CustomFieldModalProps) {
  const mode = initialField ? 'edit' : 'create';
  const [entity, setEntity] = useState<CustomFieldEntity>(defaultEntity);
  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFieldType>('Text');
  const [required, setRequired] = useState(false);
  const [optionsText, setOptionsText] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; options?: string }>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialField) {
      setEntity(initialField.entity);
      setName(initialField.name);
      setType(initialField.type);
      setRequired(initialField.required);
      setOptionsText((initialField.options ?? []).join(', '));
      setDescription(initialField.description ?? '');
    } else {
      setEntity(defaultEntity);
      setName('');
      setType('Text');
      setRequired(false);
      setOptionsText('');
      setDescription('');
    }
    setErrors({});
  }, [isOpen, initialField, defaultEntity]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const nextErrors: { name?: string; options?: string } = {};

    if (!trimmedName) {
      nextErrors.name = 'Field label is required.';
    } else {
      const duplicate = existingFields.find(
        (f) =>
          f.entity === entity &&
          f.name.toLowerCase() === trimmedName.toLowerCase() &&
          f.id !== initialField?.id,
      );
      if (duplicate) {
        nextErrors.name = `A field named "${trimmedName}" already exists on ${entity}.`;
      }
    }

    const parsedOptions =
      type === 'Select'
        ? optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    if (type === 'Select' && (!parsedOptions || parsedOptions.length === 0)) {
      nextErrors.options = 'Provide at least one comma-separated option.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const saved: CustomFieldConfig = {
      id: initialField?.id ?? `CF-${Date.now().toString().slice(-4)}`,
      entity,
      name: trimmedName,
      type,
      required,
      options: parsedOptions,
      description: description.trim() || undefined,
      updatedAt: '2026-12-29',
      updatedBy: 'Elena Vance',
    };
    onSubmit(saved, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-field-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close custom field modal"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <div className="animate-modal-enter relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="custom-field-modal-title"
              className="text-[17px] font-semibold tracking-[-0.01em] text-[#141F1A]"
            >
              {mode === 'create' ? 'Add Custom Field' : 'Edit Custom Field'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              Schema metadata stored in prototype state for {entity} forms.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E6E66] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="cf-entity" label="Entity">
              <select
                id="cf-entity"
                value={entity}
                onChange={(e) => setEntity(e.target.value as CustomFieldEntity)}
                className={SELECT_CLASS}
              >
                {FIELD_ENTITIES.map((ent) => (
                  <option key={ent} value={ent}>
                    {ent}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="cf-type" label="Field type">
              <select
                id="cf-type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as CustomFieldType);
                  if (errors.options) setErrors((prev) => ({ ...prev, options: undefined }));
                }}
                className={SELECT_CLASS}
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField id="cf-name" label="Field name" error={errors.name}>
            <input
              id="cf-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Business Unit Code"
              className={INPUT_CLASS}
            />
          </FormField>

          {type === 'Select' && (
            <FormField
              id="cf-options"
              label="Dropdown options (comma-separated)"
              error={errors.options}
            >
              <input
                id="cf-options"
                type="text"
                value={optionsText}
                onChange={(e) => {
                  setOptionsText(e.target.value);
                  if (errors.options) setErrors((prev) => ({ ...prev, options: undefined }));
                }}
                placeholder="Tier 1, Tier 2, Tier 3"
                className={INPUT_CLASS}
              />
            </FormField>
          )}

          <FormField id="cf-desc" label="Help text (optional)">
            <input
              id="cf-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown below the field to guide contributors"
              className={INPUT_CLASS}
            />
          </FormField>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] px-3.5 py-2.5">
            <div>
              <span className="block text-[13px] font-medium text-[#141F1A]">
                Required field
              </span>
              <span className="block text-[11.5px] text-[#65756E]">
                Marked mandatory in schema metadata.
              </span>
            </div>
            <input
              type="checkbox"
              checked={required}
              onChange={(e) => setRequired(e.target.checked)}
              className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#EEF2F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
            >
              {mode === 'create' ? 'Add Field' : 'Save Field'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Main Settings Component                           */
/* -------------------------------------------------------------------------- */

export function ProjectSettingsView({
  projectTypes,
  projects,
  riskScaleConfig,
  customFields,
  workspaceSettings,
  settingsAudit,
  historyEntries = [],
  canManageAdmin,
  isCreateProjectTypeOpen,
  onOpenCreateProjectType,
  onCloseCreateProjectType,
  onSaveProjectType,
  onToggleArchiveProjectType,
  onDeleteProjectType,
  onSaveRiskScaleConfig,
  onSaveCustomField,
  onDeleteCustomField,
  onSaveWorkspaceSettings,
  onNotify,
}: ProjectSettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('project-types');

  // Project Types state
  const [showArchived, setShowArchived] = useState(false);
  const [editingProjectType, setEditingProjectType] = useState<ProjectTypeConfig | null>(null);
  const [deletingProjectType, setDeletingProjectType] = useState<ProjectTypeConfig | null>(null);

  // Risk Scales draft state
  const [scaleDraft, setScaleDraft] = useState<RiskScaleConfig>(riskScaleConfig);
  const [scaleError, setScaleError] = useState<string | null>(null);

  // Custom Fields state
  const [selectedEntity, setSelectedEntity] = useState<CustomFieldEntity>('Project');
  const [isCustomFieldModalOpen, setIsCustomFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<CustomFieldConfig | null>(null);
  const [deletingField, setDeletingField] = useState<CustomFieldConfig | null>(null);

  // Workspace Preferences & Org draft state
  const [prefsDraft, setPrefsDraft] = useState<WorkspaceSettings>(workspaceSettings);

  useEffect(() => {
    setScaleDraft(riskScaleConfig);
    setScaleError(null);
  }, [riskScaleConfig]);

  useEffect(() => {
    setPrefsDraft(workspaceSettings);
  }, [workspaceSettings]);

  const projectCountByType = useMemo(() => {
    const map = new Map<string, number>();
    projects.forEach((p) => {
      map.set(p.type, (map.get(p.type) ?? 0) + 1);
    });
    return map;
  }, [projects]);

  const existingTypeNames = useMemo(() => {
    const map = new Map<string, string>();
    projectTypes.forEach((pt) => map.set(pt.name.toLowerCase(), pt.id));
    return map;
  }, [projectTypes]);

  const visibleProjectTypes = useMemo(
    () => projectTypes.filter((pt) => (showArchived ? true : !pt.archived)),
    [projectTypes, showArchived],
  );

  const archivedCount = useMemo(
    () => projectTypes.filter((pt) => pt.archived).length,
    [projectTypes],
  );

  const entityFields = useMemo(
    () => customFields.filter((f) => f.entity === selectedEntity),
    [customFields, selectedEntity],
  );

  const isScaleDirty = useMemo(
    () =>
      JSON.stringify({
        likelihoodLabels: scaleDraft.likelihoodLabels,
        impactLabels: scaleDraft.impactLabels,
        mediumThreshold: scaleDraft.mediumThreshold,
        highThreshold: scaleDraft.highThreshold,
      }) !==
      JSON.stringify({
        likelihoodLabels: riskScaleConfig.likelihoodLabels,
        impactLabels: riskScaleConfig.impactLabels,
        mediumThreshold: riskScaleConfig.mediumThreshold,
        highThreshold: riskScaleConfig.highThreshold,
      }),
    [scaleDraft, riskScaleConfig],
  );

  const isPrefsDirty = useMemo(
    () =>
      prefsDraft.digestEnabled !== workspaceSettings.digestEnabled ||
      prefsDraft.digestDay !== workspaceSettings.digestDay ||
      prefsDraft.digestTime !== workspaceSettings.digestTime ||
      prefsDraft.autoEscalation !== workspaceSettings.autoEscalation ||
      prefsDraft.escalationThresholdHours !== workspaceSettings.escalationThresholdHours ||
      prefsDraft.escalationMinSeverity !== workspaceSettings.escalationMinSeverity ||
      prefsDraft.defaultReviewCycle !== workspaceSettings.defaultReviewCycle,
    [prefsDraft, workspaceSettings],
  );

  const isOrgDirty = useMemo(
    () =>
      prefsDraft.organizationName !== workspaceSettings.organizationName ||
      prefsDraft.primaryComplianceContact !== workspaceSettings.primaryComplianceContact ||
      prefsDraft.dataRetentionNote !== workspaceSettings.dataRetentionNote ||
      prefsDraft.aiHumanReviewRequired !== workspaceSettings.aiHumanReviewRequired ||
      prefsDraft.aiDraftApprovalRequired !== workspaceSettings.aiDraftApprovalRequired ||
      prefsDraft.aiDraftScope !== workspaceSettings.aiDraftScope,
    [prefsDraft, workspaceSettings],
  );

  const handleSaveScale = () => {
    const med = Number(scaleDraft.mediumThreshold);
    const high = Number(scaleDraft.highThreshold);
    if (!Number.isInteger(med) || !Number.isInteger(high)) {
      setScaleError('Thresholds must be whole numbers.');
      return;
    }
    if (med <= 1 || high <= med || high > 25) {
      setScaleError('Require 1 < Medium Threshold < High Threshold ≤ 25.');
      return;
    }
    setScaleError(null);
    onSaveRiskScaleConfig({
      ...scaleDraft,
      mediumThreshold: med,
      highThreshold: high,
      updatedAt: '2026-12-29',
      updatedBy: 'Elena Vance',
    });
  };

  if (!canManageAdmin) {
    return (
      <section className="rounded-2xl border border-[#E5EAE7] bg-white p-6 shadow-[var(--shadow-panel)]">
        <EmptyState
          icon={Lock}
          title="Administrator access required"
          description="Project Types & Settings can only be modified by Admin users. Switch the role preview to Admin to configure workspace standards."
        />
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Overview KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Active Project Types"
          value={projectTypes.length - archivedCount}
          sublabel={archivedCount > 0 ? `${archivedCount} archived` : 'No archived types'}
          accent="green"
        />
        <CompactStatCard
          label="Risk Thresholds"
          value={`${riskScaleConfig.mediumThreshold} / ${riskScaleConfig.highThreshold}`}
          sublabel="Medium / High cutoffs"
        />
        <CompactStatCard
          label="Custom Fields"
          value={customFields.length}
          sublabel="Across Project, Risk, Control"
        />
        <CompactStatCard
          label="Default Review Cycle"
          value={workspaceSettings.defaultReviewCycle}
          sublabel={workspaceSettings.autoEscalation ? 'Escalation enabled' : 'Manual escalation'}
        />
      </div>

      {/* Category Tabs (responsive, zero horizontal scroll) */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto rounded-2xl border border-[#E5EAE7] bg-white p-1.5 shadow-[var(--shadow-panel)] sm:flex-wrap sm:gap-1.5"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const showDirtyDot =
            (tab.id === 'risk-scales' && isScaleDirty) ||
            (tab.id === 'preferences' && isPrefsDirty) ||
            (tab.id === 'organization' && isOrgDirty);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-center text-[12px] font-medium leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] sm:min-h-[40px] sm:flex-1 sm:basis-auto sm:gap-2 sm:text-[13px] ${
                active
                  ? 'bg-[#118253] text-white shadow-[0_1px_2px_rgba(17,130,83,0.2)]'
                  : 'text-[#4A5B53] hover:bg-[#F3F6F4] hover:text-[#141F1A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" strokeWidth={1.9} />
              <span>{tab.label}</span>
              {showDirtyDot && (
                <span
                  aria-label="Unsaved changes"
                  className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-[#CCF1BC]' : 'bg-[#D97706]'}`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div key={activeTab} className="animate-tab-enter">
      {/* ================================================================== */}
      {/* TAB 1: PROJECT TYPES                                               */}
      {/* ================================================================== */}
      {activeTab === 'project-types' && (
        <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEFED] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                Project Types & Templates
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                Linked dynamically to Projects and the Create Project modal. Types in use cannot be deleted.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 py-1.5 text-[12.5px] font-medium text-[#35463E]">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                />
                Show archived ({archivedCount})
              </label>
              <button
                type="button"
                onClick={onOpenCreateProjectType}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#118253] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                Add Project Type
              </button>
            </div>
          </div>

          {visibleProjectTypes.length === 0 ? (
            <EmptyState
              icon={FolderCog}
              title="No active project types"
              description="Create a project type template or toggle 'Show archived' to restore an existing one."
              actionLabel="Add Project Type"
              onAction={onOpenCreateProjectType}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5">
              {visibleProjectTypes.map((pt) => {
                const liveCount = projectCountByType.get(pt.name) ?? 0;
                const isInUse = liveCount > 0;
                return (
                  <article
                    key={pt.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      pt.archived
                        ? 'border-[#E5EAE7] bg-[#F8FAF9] opacity-80'
                        : 'border-[#E5EAE7] bg-white hover:border-[#CBE3D5]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-[14.5px] font-semibold text-[#141F1A]">
                              {pt.name}
                            </h3>
                            <StatusBadge
                              label={pt.archived ? 'Archived' : 'Active'}
                              tone={pt.archived ? 'neutral' : 'success'}
                            />
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] font-medium text-[#6C7B74]">
                            {pt.id} · Default: {pt.defaultFramework}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border border-[#E5EAE7] bg-[#F8FAF9] px-2 py-1 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                          {liveCount} {liveCount === 1 ? 'project' : 'projects'}
                        </span>
                      </div>

                      {pt.description && (
                        <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#52615A]">
                          {pt.description}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-[#35463E]">
                        <span className="rounded-lg border border-[#E5EAE7] bg-[#FAFBFB] px-2.5 py-1 font-medium">
                          SLA: <strong className="font-mono tabular-nums">{pt.slaDays}d</strong>
                        </span>
                        <span className="rounded-lg border border-[#E5EAE7] bg-[#FAFBFB] px-2.5 py-1 font-medium">
                          Evidence: {pt.requireEvidence ? 'Required' : 'Optional'}
                        </span>
                        {pt.riskScaleOverride ? (
                          <span className="rounded-lg border border-[#D4DCF5] bg-[#EEF2FF] px-2.5 py-1 font-medium text-[#374EA2]">
                            Custom scale:{' '}
                            <strong className="font-mono tabular-nums">
                              {pt.riskScaleOverride.mediumThreshold}/{pt.riskScaleOverride.highThreshold}
                            </strong>
                          </span>
                        ) : (
                          <span className="rounded-lg border border-[#E5EAE7] bg-[#FAFBFB] px-2.5 py-1 font-medium text-[#6C7B74]">
                            Global risk scale
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F0] pt-3">
                      <span className="text-[11px] text-[#6C7B74]">
                        Updated {formatShortDate(pt.updatedAt)}
                        {pt.updatedBy ? ` · ${pt.updatedBy}` : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingProjectType(pt)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-[#35463E] hover:bg-[#ECF7F1] hover:text-[#118253]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleArchiveProjectType(pt.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
                        >
                          {pt.archived ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" strokeWidth={2} />
                              Archive
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isInUse}
                          title={
                            isInUse
                              ? `Cannot delete while ${liveCount} project(s) use this type`
                              : 'Delete project type'
                          }
                          onClick={() => {
                            if (isInUse) {
                              onNotify(
                                `Cannot delete "${pt.name}" — ${liveCount} active project(s) use it.`,
                              );
                              return;
                            }
                            setDeletingProjectType(pt);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#B42318] hover:bg-[#FEECEB] disabled:cursor-not-allowed disabled:text-[#C5D0CA] disabled:hover:bg-transparent"
                          aria-label={`Delete ${pt.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 2: RISK SCALES & THRESHOLDS                                    */}
      {/* ================================================================== */}
      {activeTab === 'risk-scales' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EEF2F0] pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-[#141F1A]">
                    Scoring Scale & Severity Cutoffs
                  </h2>
                  {isScaleDirty && <StatusBadge label="Unsaved changes" tone="warning" />}
                </div>
                <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                  Synchronized with Risk Assessment 5×5 heatmap, Add Risk modal, and Reports & Analytics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScaleDraft({ ...DEFAULT_RISK_SCALE_CONFIG });
                  setScaleError(null);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3 text-[12px] font-medium text-[#35463E] hover:bg-[#F3F6F4]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                Reset Defaults
              </button>
            </div>

            {/* Threshold inputs */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="scale-med" label="Medium threshold (minimum score)">
                <input
                  id="scale-med"
                  type="number"
                  min={2}
                  max={24}
                  value={scaleDraft.mediumThreshold}
                  onChange={(e) => {
                    setScaleDraft((prev) => ({
                      ...prev,
                      mediumThreshold: Number(e.target.value),
                    }));
                    setScaleError(null);
                  }}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="scale-high" label="High threshold (minimum score)">
                <input
                  id="scale-high"
                  type="number"
                  min={3}
                  max={25}
                  value={scaleDraft.highThreshold}
                  onChange={(e) => {
                    setScaleDraft((prev) => ({
                      ...prev,
                      highThreshold: Number(e.target.value),
                    }));
                    setScaleError(null);
                  }}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            {scaleError && (
              <p className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#FACAC6] bg-[#FEECEB] px-3 py-2 text-[12.5px] font-medium text-[#B42318]">
                <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={2} />
                {scaleError}
              </p>
            )}

            {/* Editable 1–5 labels */}
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-2.5">
                <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                  Likelihood Labels (1–5)
                </h3>
                {[1, 2, 3, 4, 5].map((level) => (
                  <div key={level} className="flex items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFE6E2] bg-[#F8FAF9] font-mono text-[12.5px] font-bold text-[#118253]">
                      {level}
                    </span>
                    <input
                      type="text"
                      aria-label={`Likelihood level ${level}`}
                      value={scaleDraft.likelihoodLabels[level] ?? ''}
                      onChange={(e) =>
                        setScaleDraft((prev) => ({
                          ...prev,
                          likelihoodLabels: {
                            ...prev.likelihoodLabels,
                            [level]: e.target.value,
                          },
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                  Impact Labels (1–5)
                </h3>
                {[1, 2, 3, 4, 5].map((level) => (
                  <div key={level} className="flex items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFE6E2] bg-[#F8FAF9] font-mono text-[12.5px] font-bold text-[#118253]">
                      {level}
                    </span>
                    <input
                      type="text"
                      aria-label={`Impact level ${level}`}
                      value={scaleDraft.impactLabels[level] ?? ''}
                      onChange={(e) =>
                        setScaleDraft((prev) => ({
                          ...prev,
                          impactLabels: {
                            ...prev.impactLabels,
                            [level]: e.target.value,
                          },
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F0] pt-4">
              <span className="text-[11.5px] text-[#6C7B74]">
                Last saved {formatShortDate(riskScaleConfig.updatedAt)}
                {riskScaleConfig.updatedBy ? ` · ${riskScaleConfig.updatedBy}` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!isScaleDirty}
                  onClick={() => {
                    setScaleDraft(riskScaleConfig);
                    setScaleError(null);
                  }}
                  className="h-9 rounded-xl px-3.5 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveScale}
                  disabled={!isScaleDirty}
                  className="h-9 rounded-xl bg-[#118253] px-4 text-[13px] font-semibold text-white hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Save Scale
                </button>
              </div>
            </div>
          </section>

          {/* Live 5×5 Matrix Preview */}
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-3.5 shadow-[var(--shadow-panel)] sm:p-5 xl:col-span-5">
            <h2 className="text-[16px] font-semibold text-[#141F1A]">
              Live 5×5 Matrix Preview
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              Low: 1–{Math.max(1, scaleDraft.mediumThreshold - 1)} · Medium:{' '}
              {scaleDraft.mediumThreshold}–{Math.max(scaleDraft.mediumThreshold, scaleDraft.highThreshold - 1)} · High:{' '}
              {scaleDraft.highThreshold}–25
            </p>

            <div className="mt-4">
              <div className="grid grid-cols-6 gap-1 text-center sm:gap-1.5">
                <div className="flex items-end justify-center pb-1 text-[10px] font-semibold uppercase tracking-[0.04em] text-[#788780]">
                  L \ I
                </div>
                {[1, 2, 3, 4, 5].map((impact) => (
                  <div
                    key={impact}
                    className="truncate pb-1 text-[11px] font-semibold text-[#4A5B53]"
                    title={scaleDraft.impactLabels[impact]}
                  >
                    {impact}
                  </div>
                ))}

                {[5, 4, 3, 2, 1].map((likelihood) => (
                  <div key={likelihood} className="contents">
                    <div
                      className="flex items-center justify-end pr-1.5 text-[11px] font-semibold text-[#4A5B53]"
                      title={scaleDraft.likelihoodLabels[likelihood]}
                    >
                      {likelihood}
                    </div>
                    {[1, 2, 3, 4, 5].map((impact) => {
                      const score = likelihood * impact;
                      const sev = getRiskSeverityFromScore(score, {
                        mediumThreshold: scaleDraft.mediumThreshold,
                        highThreshold: scaleDraft.highThreshold,
                      });
                      const tone =
                        sev === 'High'
                          ? 'bg-[#FEECEB] border-[#FACAC6] text-[#B42318]'
                          : sev === 'Medium'
                          ? 'bg-[#FEF3DD] border-[#F9DFA9] text-[#9A5B06]'
                          : 'bg-[#E5F7EC] border-[#C6EBD5] text-[#0B6B42]';
                      return (
                        <div
                          key={`${likelihood}-${impact}`}
                          title={`${scaleDraft.likelihoodLabels[likelihood]} × ${scaleDraft.impactLabels[impact]} = ${score} (${sev})`}
                          className={`flex h-9 items-center justify-center rounded-lg border font-mono text-[12px] font-bold tabular-nums sm:h-11 sm:rounded-xl sm:text-[13px] ${tone}`}
                        >
                          {score}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#EEF2F0] pt-3.5 text-[11.5px] font-medium text-[#52615A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-[#C6EBD5] bg-[#E5F7EC]" />
                Low
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-[#F9DFA9] bg-[#FEF3DD]" />
                Medium
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-[#FACAC6] bg-[#FEECEB]" />
                High
              </span>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: CUSTOM FIELDS                                               */}
      {/* ================================================================== */}
      {activeTab === 'custom-fields' && (
        <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEFED] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#141F1A]">
                Custom Field Definitions
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                Define prototype metadata fields for Projects, Risks, and Controls.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] p-1">
                {FIELD_ENTITIES.map((ent) => {
                  const count = customFields.filter((f) => f.entity === ent).length;
                  const active = selectedEntity === ent;
                  return (
                    <button
                      key={ent}
                      type="button"
                      onClick={() => setSelectedEntity(ent)}
                      className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#118253] text-white'
                          : 'text-[#4A5B53] hover:text-[#141F1A]'
                      }`}
                    >
                      {ent} ({count})
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingField(null);
                  setIsCustomFieldModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#118253] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#0C6842]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                Add Field
              </button>
            </div>
          </div>

          {entityFields.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={`No custom fields for ${selectedEntity}`}
              description={`Add structured metadata fields to extend ${selectedEntity.toLowerCase()} records in this prototype.`}
              actionLabel="Add Custom Field"
              onAction={() => {
                setEditingField(null);
                setIsCustomFieldModalOpen(true);
              }}
            />
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {entityFields.map((field) => (
                <div
                  key={field.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#F8FAF9]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-semibold text-[#141F1A]">
                        {field.name}
                      </p>
                      <StatusBadge label={field.type} tone="indigo" />
                      {field.required && <StatusBadge label="Required" tone="warning" />}
                    </div>
                    {field.description && (
                      <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                        {field.description}
                      </p>
                    )}
                    {field.options && field.options.length > 0 && (
                      <p className="mt-1 text-[11.5px] text-[#52615A]">
                        Options: {field.options.join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="hidden text-[11px] text-[#788780] sm:inline">
                      {formatShortDate(field.updatedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingField(field);
                        setIsCustomFieldModalOpen(true);
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5C6B64] hover:bg-[#ECF7F1] hover:text-[#118253]"
                      aria-label={`Edit ${field.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingField(field)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#B42318] hover:bg-[#FEECEB]"
                      aria-label={`Remove ${field.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 4: WORKSPACE PREFERENCES                                       */}
      {/* ================================================================== */}
      {activeTab === 'preferences' && (
        <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)]">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EEF2F0] pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Digest, Escalation & Review Defaults
                </h2>
                {isPrefsDirty && <StatusBadge label="Unsaved changes" tone="warning" />}
              </div>
              <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                Simulated scheduling preferences — no background emails or notifications are dispatched.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-5">
            {/* Weekly Digest */}
            <div className="rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#141F1A]">
                    Weekly Compliance Digest
                  </h3>
                  <p className="text-[12px] text-[#65756E]">
                    Summarize open risks, pending evidence, and upcoming remediation deadlines.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#2A3831]">
                  <input
                    type="checkbox"
                    checked={prefsDraft.digestEnabled}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        digestEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                  />
                  Enabled
                </label>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField id="pref-day" label="Delivery day">
                  <select
                    id="pref-day"
                    disabled={!prefsDraft.digestEnabled}
                    value={prefsDraft.digestDay}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        digestDay: e.target.value as WorkspaceSettings['digestDay'],
                      }))
                    }
                    className={`${SELECT_CLASS} disabled:opacity-50`}
                  >
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="pref-time" label="Delivery time (UTC)">
                  <input
                    id="pref-time"
                    type="time"
                    disabled={!prefsDraft.digestEnabled}
                    value={prefsDraft.digestTime}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        digestTime: e.target.value,
                      }))
                    }
                    className={`${INPUT_CLASS} disabled:opacity-50`}
                  />
                </FormField>
              </div>
            </div>

            {/* Automatic Escalation */}
            <div className="rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#141F1A]">
                    Automatic Overdue Escalation
                  </h3>
                  <p className="text-[12px] text-[#65756E]">
                    Flag unresolved issues for program lead review after exceeding threshold hours.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#2A3831]">
                  <input
                    type="checkbox"
                    checked={prefsDraft.autoEscalation}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        autoEscalation: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                  />
                  Enabled
                </label>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField id="pref-hours" label="Escalation threshold">
                  <select
                    id="pref-hours"
                    disabled={!prefsDraft.autoEscalation}
                    value={String(prefsDraft.escalationThresholdHours)}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        escalationThresholdHours: Number(e.target.value),
                      }))
                    }
                    className={`${SELECT_CLASS} disabled:opacity-50`}
                  >
                    {[12, 24, 48, 72].map((hrs) => (
                      <option key={hrs} value={String(hrs)}>
                        {hrs} hours overdue
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="pref-sev" label="Minimum issue priority">
                  <select
                    id="pref-sev"
                    disabled={!prefsDraft.autoEscalation}
                    value={prefsDraft.escalationMinSeverity}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        escalationMinSeverity: e.target.value as 'High' | 'Medium',
                      }))
                    }
                    className={`${SELECT_CLASS} disabled:opacity-50`}
                  >
                    <option value="High">High priority only</option>
                    <option value="Medium">Medium and High priority</option>
                  </select>
                </FormField>
              </div>
            </div>

            <div className="max-w-xs">
              <FormField id="pref-cycle" label="Default control review cycle">
                <select
                  id="pref-cycle"
                  value={prefsDraft.defaultReviewCycle}
                  onChange={(e) =>
                    setPrefsDraft((prev) => ({
                      ...prev,
                      defaultReviewCycle: e.target.value as WorkspaceSettings['defaultReviewCycle'],
                    }))
                  }
                  className={SELECT_CLASS}
                >
                  <option value="Quarterly">Quarterly</option>
                  <option value="Semi-Annual">Semi-Annual</option>
                  <option value="Annual">Annual</option>
                </select>
              </FormField>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F0] pt-4">
            <span className="text-[11.5px] text-[#6C7B74]">
              Last updated {formatShortDate(workspaceSettings.updatedAt)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isPrefsDirty}
                onClick={() => setPrefsDraft(workspaceSettings)}
                className="h-9 rounded-xl px-3.5 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isPrefsDirty}
                onClick={() =>
                  onSaveWorkspaceSettings(
                    {
                      ...workspaceSettings,
                      digestEnabled: prefsDraft.digestEnabled,
                      digestDay: prefsDraft.digestDay,
                      digestTime: prefsDraft.digestTime,
                      autoEscalation: prefsDraft.autoEscalation,
                      escalationThresholdHours: prefsDraft.escalationThresholdHours,
                      escalationMinSeverity: prefsDraft.escalationMinSeverity,
                      defaultReviewCycle: prefsDraft.defaultReviewCycle,
                      updatedAt: '2026-12-29',
                      updatedBy: 'Elena Vance',
                    },
                    'Workspace Preferences',
                  )
                }
                className="h-9 rounded-xl bg-[#118253] px-4 text-[13px] font-semibold text-white hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 5: ORGANIZATION & AI GOVERNANCE                                */}
      {/* ================================================================== */}
      {activeTab === 'organization' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#F9DFA9] bg-[#FEF8EA] px-4 py-3 text-[12.5px] text-[#7A4B05]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06]" strokeWidth={2} />
            <p>
              <strong>Prototype settings only:</strong> Values below are stored strictly in browser memory and reset on reload. They do <strong>not</strong> represent real tenant isolation, legal retention enforcement, cryptographic security controls, or external AI integrations.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-7">
              <div className="flex flex-wrap items-center gap-2 border-b border-[#EEF2F0] pb-3.5">
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Organization Profile & AI Governance
                </h2>
                {isOrgDirty && <StatusBadge label="Unsaved changes" tone="warning" />}
              </div>

              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField id="org-name" label="Organization name">
                    <input
                      id="org-name"
                      type="text"
                      value={prefsDraft.organizationName}
                      onChange={(e) =>
                        setPrefsDraft((prev) => ({
                          ...prev,
                          organizationName: e.target.value,
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="org-contact" label="Primary compliance contact">
                    <input
                      id="org-contact"
                      type="email"
                      value={prefsDraft.primaryComplianceContact}
                      onChange={(e) =>
                        setPrefsDraft((prev) => ({
                          ...prev,
                          primaryComplianceContact: e.target.value,
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>

                <FormField id="org-retention" label="Data retention policy note">
                  <textarea
                    id="org-retention"
                    rows={2}
                    value={prefsDraft.dataRetentionNote}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        dataRetentionNote: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2 text-[13px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                  />
                </FormField>

                <div className="rounded-xl border border-[#DCE6E0] bg-[#F6FAF8] p-4">
                  <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#141F1A]">
                    <Sparkles className="h-4 w-4 text-[#118253]" strokeWidth={2} />
                    AI-Assisted Workflow Policy (Future Production Placeholder)
                  </div>
                  <div className="mt-3 space-y-2.5">
                    <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#2A3831]">
                      <input
                        type="checkbox"
                        checked={prefsDraft.aiHumanReviewRequired}
                        onChange={(e) =>
                          setPrefsDraft((prev) => ({
                            ...prev,
                            aiHumanReviewRequired: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                      />
                      Require mandatory human review for AI-generated summaries
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#2A3831]">
                      <input
                        type="checkbox"
                        checked={prefsDraft.aiDraftApprovalRequired}
                        onChange={(e) =>
                          setPrefsDraft((prev) => ({
                            ...prev,
                            aiDraftApprovalRequired: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                      />
                      Require admin approval before enabling draft workflows
                    </label>
                    <div className="pt-1 sm:max-w-xs">
                      <FormField id="org-ai-scope" label="Allowed AI draft scope">
                        <select
                          id="org-ai-scope"
                          value={prefsDraft.aiDraftScope}
                          onChange={(e) =>
                            setPrefsDraft((prev) => ({
                              ...prev,
                              aiDraftScope: e.target.value as WorkspaceSettings['aiDraftScope'],
                            }))
                          }
                          className={SELECT_CLASS}
                        >
                          <option value="Disabled">Disabled</option>
                          <option value="Draft Summaries Only">Draft Summaries Only</option>
                          <option value="Drafts + Control Mappings">
                            Drafts + Control Mappings
                          </option>
                        </select>
                      </FormField>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#EEF2F0] pt-4">
                <button
                  type="button"
                  disabled={!isOrgDirty}
                  onClick={() => setPrefsDraft(workspaceSettings)}
                  className="h-9 rounded-xl px-3.5 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!isOrgDirty}
                  onClick={() =>
                    onSaveWorkspaceSettings(
                      {
                        ...workspaceSettings,
                        organizationName: prefsDraft.organizationName.trim() || workspaceSettings.organizationName,
                        primaryComplianceContact: prefsDraft.primaryComplianceContact.trim(),
                        dataRetentionNote: prefsDraft.dataRetentionNote.trim(),
                        aiHumanReviewRequired: prefsDraft.aiHumanReviewRequired,
                        aiDraftApprovalRequired: prefsDraft.aiDraftApprovalRequired,
                        aiDraftScope: prefsDraft.aiDraftScope,
                        updatedAt: '2026-12-29',
                        updatedBy: 'Elena Vance',
                      },
                      'Organization & AI Governance',
                    )
                  }
                  className="h-9 rounded-xl bg-[#118253] px-4 text-[13px] font-semibold text-white hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Save Settings
                </button>
              </div>
            </section>

            {/* Recent Audit Log */}
            <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-5">
              <div className="flex items-center gap-2 border-b border-[#EEF2F0] pb-3.5">
                <History className="h-4 w-4 text-[#118253]" strokeWidth={2} />
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Recent Settings Activity
                </h2>
              </div>
              <div className="mt-3 divide-y divide-[#EEF2F0]">
                {settingsAudit.slice(0, 8).map((entry, idx) => (
                  <div key={`${entry.section}-${entry.updatedAt}-${idx}`} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#141F1A]">
                        {entry.section}
                      </span>
                      <span className="font-mono text-[11px] text-[#788780]">
                        {formatShortDate(entry.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[#52615A]">
                      {entry.summary}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#788780]">
                      By {entry.updatedBy}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
      </div>

      {/* Modals */}
      <ProjectTypeModal
        isOpen={isCreateProjectTypeOpen || Boolean(editingProjectType)}
        initialItem={editingProjectType}
        existingNames={existingTypeNames}
        globalRiskScale={riskScaleConfig}
        historyEntries={historyEntries}
        onClose={() => {
          onCloseCreateProjectType();
          setEditingProjectType(null);
        }}
        onSubmit={onSaveProjectType}
      />

      <CustomFieldModal
        isOpen={isCustomFieldModalOpen}
        defaultEntity={selectedEntity}
        initialField={editingField}
        existingFields={customFields}
        onClose={() => {
          setIsCustomFieldModalOpen(false);
          setEditingField(null);
        }}
        onSubmit={onSaveCustomField}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingProjectType)}
        title="Delete project type?"
        description={
          deletingProjectType
            ? `Permanently delete "${deletingProjectType.name}" from prototype settings. This is only allowed because no project currently uses this type.`
            : ''
        }
        confirmLabel="Delete Type"
        destructive
        onCancel={() => setDeletingProjectType(null)}
        onConfirm={() => {
          if (deletingProjectType) {
            onDeleteProjectType(deletingProjectType.id);
          }
          setDeletingProjectType(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingField)}
        title="Remove custom field?"
        description={
          deletingField
            ? `Remove "${deletingField.name}" from ${deletingField.entity} field definitions.`
            : ''
        }
        confirmLabel="Remove Field"
        destructive
        onCancel={() => setDeletingField(null)}
        onConfirm={() => {
          if (deletingField) {
            onDeleteCustomField(deletingField.id);
          }
          setDeletingField(null);
        }}
      />
    </div>
  );
}
