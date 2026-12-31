import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ControlEffectiveness,
  ControlFrequency,
  ControlItem,
  ControlType,
  ProjectItem,
} from '../types/grc';
import {
  CONTROL_DOMAINS,
  CONTROL_EFFECTIVENESS_OPTIONS,
  CONTROL_FRAMEWORKS,
  CONTROL_FREQUENCIES,
  CONTROL_OWNERS,
  CONTROL_TYPES,
  formatControlFrameworks,
  parseControlFrameworks,
} from '../utils/control';
import { PROTOTYPE_TODAY_ISO } from '../utils/risk';
import { FormField, INPUT_CLASS, SELECT_CLASS } from './ui/DesignSystem';

interface AddControlModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialControl: ControlItem | null;
  nextSequenceNumber: number;
  availableProjects: ProjectItem[];
  existingCodes: string[];
  ownerOptions?: string[];
  onClose: () => void;
  onSaveControl: (control: ControlItem, mode: 'create' | 'edit') => void;
}

interface FormErrors {
  code?: string;
  name?: string;
  projectIds?: string;
  frameworks?: string;
  lastTested?: string;
}

export function AddControlModal({
  isOpen,
  mode,
  initialControl,
  nextSequenceNumber,
  availableProjects,
  existingCodes,
  ownerOptions: ownerOptionsProp,
  onClose,
  onSaveControl,
}: AddControlModalProps) {
  const effectiveOwners = useMemo(() => {
    const base =
      ownerOptionsProp && ownerOptionsProp.length > 0
        ? ownerOptionsProp
        : Array.from(CONTROL_OWNERS);
    const merged = new Set(base);
    if (mode === 'edit' && initialControl?.owner) {
      merged.add(initialControl.owner);
    }
    return Array.from(merged);
  }, [initialControl?.owner, mode, ownerOptionsProp]);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [domain, setDomain] = useState<string>(CONTROL_DOMAINS[0]);
  const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>(['SOC 2']);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [controlType, setControlType] = useState<ControlType>('Preventive');
  const [owner, setOwner] = useState<string>(effectiveOwners[0] ?? CONTROL_OWNERS[0]);
  const [frequency, setFrequency] = useState<ControlFrequency>('Quarterly');
  const [effectiveness, setEffectiveness] =
    useState<ControlEffectiveness>('Pending Review');
  const [lastTested, setLastTested] = useState<string>(PROTOTYPE_TODAY_ISO);
  const [errors, setErrors] = useState<FormErrors>({});

  const hydrateFromState = useCallback(() => {
    if (mode === 'edit' && initialControl) {
      setCode(initialControl.code);
      setName(initialControl.name);
      setDescription(initialControl.description ?? '');
      setDomain(initialControl.domain);
      const parsedFw = parseControlFrameworks(initialControl.frameworks);
      setSelectedFrameworks(parsedFw.length > 0 ? parsedFw : ['SOC 2']);
      const availableSet = new Set(availableProjects.map((p) => p.id));
      const keptProjects = initialControl.projectIds.filter((pid) =>
        availableSet.has(pid),
      );
      setSelectedProjectIds(
        keptProjects.length > 0
          ? keptProjects
          : initialControl.projectIds.length > 0
          ? initialControl.projectIds
          : availableProjects[0]
          ? [availableProjects[0].id]
          : [],
      );
      setControlType(initialControl.controlType);
      setOwner(initialControl.owner);
      setFrequency(initialControl.frequency);
      setEffectiveness(initialControl.effectiveness);
      setLastTested(initialControl.lastTested || PROTOTYPE_TODAY_ISO);
    } else {
      setCode('');
      setName('');
      setDescription('');
      setDomain(CONTROL_DOMAINS[0]);
      setSelectedFrameworks(['SOC 2']);
      setSelectedProjectIds(availableProjects[0] ? [availableProjects[0].id] : []);
      setControlType('Preventive');
      setOwner(effectiveOwners[0] ?? CONTROL_OWNERS[0]);
      setFrequency('Quarterly');
      setEffectiveness('Pending Review');
      setLastTested(PROTOTYPE_TODAY_ISO);
    }
    setErrors({});
  }, [availableProjects, effectiveOwners, initialControl, mode]);

  useEffect(() => {
    if (isOpen) {
      hydrateFromState();
    } else {
      setErrors({});
    }
  }, [hydrateFromState, isOpen]);

  const handleClose = useCallback(() => {
    setErrors({});
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [handleClose, isOpen]);

  if (!isOpen) return null;

  const toggleProject = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId],
    );
    if (errors.projectIds) {
      setErrors((prev) => ({ ...prev, projectIds: undefined }));
    }
  };

  const toggleFramework = (framework: string) => {
    setSelectedFrameworks((prev) =>
      prev.includes(framework)
        ? prev.filter((fw) => fw !== framework)
        : [...prev, framework],
    );
    if (errors.frameworks) {
      setErrors((prev) => ({ ...prev, frameworks: undefined }));
    }
  };

  const availableProjectIds = new Set(availableProjects.map((p) => p.id));
  const outOfScopeProjectIds =
    mode === 'edit' && initialControl
      ? initialControl.projectIds.filter((pid) => !availableProjectIds.has(pid))
      : [];

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const normalizedCode = code.trim().toUpperCase();

    if (mode === 'create') {
      if (normalizedCode.length < 2) {
        nextErrors.code = 'Enter a short control code (e.g. AM-02).';
      } else if (
        existingCodes.some((c) => c.trim().toUpperCase() === normalizedCode)
      ) {
        nextErrors.code = `Control code ${normalizedCode} already exists.`;
      }
    } else if (normalizedCode.length < 2) {
      nextErrors.code = 'Control code is required.';
    } else if (
      initialControl &&
      normalizedCode !== initialControl.code.trim().toUpperCase() &&
      existingCodes.some((c) => c.trim().toUpperCase() === normalizedCode)
    ) {
      nextErrors.code = `Control code ${normalizedCode} already exists.`;
    }

    if (name.trim().length < 5) {
      nextErrors.name = 'Enter a control title (at least 5 characters).';
    }

    const mergedProjectIds = Array.from(
      new Set([...selectedProjectIds, ...outOfScopeProjectIds]),
    );
    if (mergedProjectIds.length === 0) {
      nextErrors.projectIds = 'Select at least one linked project.';
    }

    if (selectedFrameworks.length === 0) {
      nextErrors.frameworks = 'Select at least one compliance framework.';
    }

    if (!lastTested) {
      nextErrors.lastTested = 'Select a last tested date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const savedControl: ControlItem = {
      id:
        mode === 'edit' && initialControl
          ? initialControl.id
          : `CTL-${String(nextSequenceNumber).padStart(2, '0')}`,
      code: normalizedCode,
      name: name.trim(),
      description:
        description.trim() ||
        'Operational control tracked in prototype session state.',
      domain,
      frameworks: formatControlFrameworks(selectedFrameworks),
      projectIds: mergedProjectIds,
      controlType,
      owner,
      frequency,
      effectiveness,
      lastTested,
    };

    onSaveControl(savedControl, mode);
    handleClose();
  };

  // Preserve any custom/out-of-scope framework when editing
  const extraFrameworks = selectedFrameworks.filter(
    (fw) => !CONTROL_FRAMEWORKS.includes(fw),
  );
  const frameworkChoices = [...CONTROL_FRAMEWORKS, ...extraFrameworks];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-control-title"
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="Close control modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="add-control-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              {mode === 'edit' ? `Edit Control ${initialControl?.code ?? ''}` : 'Add Control'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              {mode === 'edit'
                ? 'Updates control metadata in prototype session state.'
                : 'Adds a new mapped control to your session library.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField id="control-code" label="Control code" error={errors.code}>
              <input
                id="control-code"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errors.code) setErrors((p) => ({ ...p, code: undefined }));
                }}
                placeholder="e.g. AM-02"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField id="control-name" label="Control name" error={errors.name}>
                <input
                  id="control-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                  }}
                  placeholder="e.g. Privileged Session Recording"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          </div>

          <FormField id="control-description" label="Description">
            <textarea
              id="control-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize control objective, scope, and operating mechanism..."
              className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-[#2A3831]">
              Linked projects
            </legend>
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-3 sm:grid-cols-2">
              {availableProjects.map((proj) => {
                const checked = selectedProjectIds.includes(proj.id);
                return (
                  <label
                    key={proj.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-[12.5px] transition-colors ${
                      checked
                        ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#141F1A]'
                        : 'border-transparent bg-white text-[#37463F] hover:border-[#DCE3DF]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProject(proj.id)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#118253]"
                    />
                    <span className="min-w-0 leading-snug">
                      <span className="block font-mono text-[11px] font-semibold text-[#118253]">
                        {proj.id}
                      </span>
                      <span className="block truncate">{proj.name}</span>
                    </span>
                  </label>
                );
              })}
              {outOfScopeProjectIds.map((pid) => (
                <div
                  key={pid}
                  className="flex items-center gap-2 rounded-lg border border-[#E5EAE7] bg-[#F2F4F3] px-2.5 py-2 text-[12px] text-[#5C6B64]"
                >
                  <span className="font-mono font-semibold">{pid}</span>
                  <span className="truncate">(Shared outside scope)</span>
                </div>
              ))}
            </div>
            {errors.projectIds && (
              <p className="mt-1 text-[12px] font-medium text-[#B42318]">
                {errors.projectIds}
              </p>
            )}
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-[#2A3831]">
              Frameworks
            </legend>
            <div className="flex flex-wrap gap-2">
              {frameworkChoices.map((fw) => {
                const checked = selectedFrameworks.includes(fw);
                return (
                  <label
                    key={fw}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                      checked
                        ? 'border-[#118253]/45 bg-[#ECF7F1] text-[#0B6B42]'
                        : 'border-[#DCE3DF] bg-[#FAFBFB] text-[#37463F] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFramework(fw)}
                      className="h-3.5 w-3.5 accent-[#118253]"
                    />
                    <span>{fw}</span>
                  </label>
                );
              })}
            </div>
            {errors.frameworks && (
              <p className="mt-1 text-[12px] font-medium text-[#B42318]">
                {errors.frameworks}
              </p>
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="control-domain" label="Domain">
              <select
                id="control-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className={SELECT_CLASS}
              >
                {CONTROL_DOMAINS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="control-type" label="Control type">
              <select
                id="control-type"
                value={controlType}
                onChange={(e) => setControlType(e.target.value as ControlType)}
                className={SELECT_CLASS}
              >
                {CONTROL_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="control-owner" label="Owner">
              <select
                id="control-owner"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className={SELECT_CLASS}
              >
                {effectiveOwners.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="control-frequency" label="Frequency">
              <select
                id="control-frequency"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as ControlFrequency)
                }
                className={SELECT_CLASS}
              >
                {CONTROL_FREQUENCIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="control-effectiveness" label="Effectiveness">
              <select
                id="control-effectiveness"
                value={effectiveness}
                onChange={(e) =>
                  setEffectiveness(e.target.value as ControlEffectiveness)
                }
                className={SELECT_CLASS}
              >
                {CONTROL_EFFECTIVENESS_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="control-last-tested"
              label="Last tested"
              error={errors.lastTested}
            >
              <input
                id="control-last-tested"
                type="date"
                value={lastTested}
                onChange={(e) => {
                  setLastTested(e.target.value);
                  if (errors.lastTested) {
                    setErrors((p) => ({ ...p, lastTested: undefined }));
                  }
                }}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </FormField>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            {mode === 'edit' ? 'Save Changes' : 'Add Control'}
          </button>
        </div>
      </form>
    </div>
  );
}
