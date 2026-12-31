import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { ControlItem, ProjectItem, RiskItem } from '../types/grc';
import { StatusBadge } from './ui/DesignSystem';

export type RcmImportScenarioId = 'valid' | 'errors' | 'empty';

export interface RcmImportRawRow {
  rowNumber: number;
  projectId: string;
  riskId: string;
  controlCode: string;
  mappingAction?: string;
  note?: string;
}

export interface RcmValidatedRow extends RcmImportRawRow {
  status: 'Valid' | 'Error';
  column: string;
  message: string;
  resolvedControlId?: string;
}

export interface RcmValidationResult {
  rows: RcmValidatedRow[];
  validCount: number;
  invalidCount: number;
  canCommitAllOrNothing: boolean;
  emptyWorkbookError?: string;
}

export interface RcmImportModalProps {
  isOpen: boolean;
  projects: ProjectItem[];
  risks: RiskItem[];
  controls: ControlItem[];
  onClose: () => void;
  onConfirmImport: (
    mappingsToAdd: Record<string, string[]>,
    meta: { scenarioLabel: string; rowCount: number; fileName?: string },
  ) => void;
  onDownloadTemplatePreview: () => void;
}

const TEMPLATE_COLUMNS: {
  name: string;
  required: boolean;
  example: string;
  note: string;
}[] = [
  {
    name: 'project_id',
    required: true,
    example: 'PRJ-201',
    note: 'Must match an accessible project in your scope',
  },
  {
    name: 'risk_id',
    required: true,
    example: 'RSK-1041',
    note: 'Existing Risk ID belonging to the project row',
  },
  {
    name: 'control_code',
    required: true,
    example: 'AC-04',
    note: 'Control code present in your visible library',
  },
  {
    name: 'mapping_action',
    required: false,
    example: 'link',
    note: 'Defaults to link in this prototype preview',
  },
  {
    name: 'rationale',
    required: false,
    example: 'Compensating review',
    note: 'Optional reviewer note (not persisted)',
  },
];

const SCENARIO_LABELS: Record<RcmImportScenarioId, string> = {
  valid: 'Valid sample workbook',
  errors: 'Workbook with row validation errors',
  empty: 'Empty / invalid workbook',
};

/**
 * Pure row-wise validation helper for the simulated RCM Excel import preview.
 * Enforces project/risk/control existence strictly within the caller's role scope
 * and enforces all-or-nothing commit eligibility (`invalidCount === 0 && validCount > 0`).
 */
export function validateRcmImportRows(
  rawRows: RcmImportRawRow[],
  scopedProjects: ProjectItem[],
  scopedRisks: RiskItem[],
  scopedControls: ControlItem[],
): RcmValidationResult {
  if (rawRows.length === 0) {
    return {
      rows: [],
      validCount: 0,
      invalidCount: 0,
      canCommitAllOrNothing: false,
      emptyWorkbookError:
        'Workbook contains no importable data rows or does not match the expected template headers.',
    };
  }

  const projectById = new Map(scopedProjects.map((p) => [p.id, p]));
  const riskById = new Map(scopedRisks.map((r) => [r.id, r]));
  const controlByCode = new Map(
    scopedControls.map((c) => [c.code.toUpperCase(), c]),
  );

  const seenPairs = new Set<string>();
  const rows: RcmValidatedRow[] = rawRows.map((row) => {
    const pid = row.projectId.trim();
    const rid = row.riskId.trim();
    const ccode = row.controlCode.trim().toUpperCase();

    if (!pid) {
      return {
        ...row,
        status: 'Error',
        column: 'project_id',
        message: 'Project ID is required.',
      };
    }
    if (!projectById.has(pid)) {
      return {
        ...row,
        status: 'Error',
        column: 'project_id',
        message: `Project "${pid}" was not found in your accessible scope.`,
      };
    }
    if (!rid) {
      return {
        ...row,
        status: 'Error',
        column: 'risk_id',
        message: 'Risk ID is required.',
      };
    }
    const risk = riskById.get(rid);
    if (!risk) {
      return {
        ...row,
        status: 'Error',
        column: 'risk_id',
        message: `Risk "${rid}" does not exist in your accessible scope.`,
      };
    }
    if (risk.projectId !== pid) {
      return {
        ...row,
        status: 'Error',
        column: 'project_id',
        message: `${rid} belongs to ${risk.projectId}, not ${pid}.`,
      };
    }
    if (!ccode) {
      return {
        ...row,
        status: 'Error',
        column: 'control_code',
        message: 'Control Code is required.',
      };
    }
    const control = controlByCode.get(ccode);
    if (!control) {
      return {
        ...row,
        status: 'Error',
        column: 'control_code',
        message: `Control "${ccode}" was not found in your visible control library.`,
      };
    }
    const pairKey = `${rid}::${control.id}`;
    if (seenPairs.has(pairKey)) {
      return {
        ...row,
        status: 'Error',
        column: 'control_code',
        message: `Duplicate mapping row for ${rid} → ${control.code}.`,
      };
    }
    seenPairs.add(pairKey);

    return {
      ...row,
      controlCode: control.code,
      status: 'Valid',
      column: '—',
      message: `Ready to map ${rid} → ${control.code} (local RCM state).`,
      resolvedControlId: control.id,
    };
  });

  const validCount = rows.filter((r) => r.status === 'Valid').length;
  const invalidCount = rows.length - validCount;

  return {
    rows,
    validCount,
    invalidCount,
    canCommitAllOrNothing: validCount > 0 && invalidCount === 0,
  };
}

/**
 * Generates deterministic simulated import rows from the user's current role-scoped
 * records so Admin, Project Manager, and other permitted roles always preview
 * realistic scoped validation results.
 */
export function buildRcmDemoRows(
  scenario: RcmImportScenarioId,
  risks: RiskItem[],
  controls: ControlItem[],
): RcmImportRawRow[] {
  if (scenario === 'empty') return [];

  const r1 = risks[0];
  const r2 = risks[1] ?? risks[0];
  const r3 = risks[2] ?? risks[0];
  const c1 = controls[0];
  const c2 = controls[1] ?? controls[0];
  const c3 = controls[2] ?? controls[0];

  if (!r1 || !c1) return [];

  if (scenario === 'valid') {
    const candidates: RcmImportRawRow[] = [
      {
        rowNumber: 2,
        projectId: r1.projectId,
        riskId: r1.id,
        controlCode: c2.code,
        mappingAction: 'link',
        note: 'Secondary preventive coverage',
      },
      {
        rowNumber: 3,
        projectId: r2.projectId,
        riskId: r2.id,
        controlCode: c3.code,
        mappingAction: 'link',
        note: 'Cross-program control alignment',
      },
      {
        rowNumber: 4,
        projectId: r3.projectId,
        riskId: r3.id,
        controlCode: c1.code,
        mappingAction: 'link',
        note: 'Detective monitoring link',
      },
    ];
    // Deduplicate in case scope has fewer than 3 unique risk/control pairs
    const seen = new Set<string>();
    return candidates.filter((row) => {
      const key = `${row.riskId}::${row.controlCode}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  // Error scenario: 1 valid row + 3 distinct validation errors
  return [
    {
      rowNumber: 2,
      projectId: r1.projectId,
      riskId: r1.id,
      controlCode: c2.code,
      mappingAction: 'link',
      note: 'Valid reference row',
    },
    {
      rowNumber: 3,
      projectId: r2.projectId,
      riskId: 'RSK-9999',
      controlCode: c1.code,
      mappingAction: 'link',
      note: 'Non-existent risk ID',
    },
    {
      rowNumber: 4,
      projectId: r1.projectId,
      riskId: r1.id,
      controlCode: 'XX-404',
      mappingAction: 'link',
      note: 'Unknown control code',
    },
    {
      rowNumber: 5,
      projectId: 'PRJ-999',
      riskId: r3.id,
      controlCode: c3.code,
      mappingAction: 'link',
      note: 'Out-of-scope project ID',
    },
  ];
}

export function RcmImportModal({
  isOpen,
  projects,
  risks,
  controls,
  onClose,
  onConfirmImport,
  onDownloadTemplatePreview,
}: RcmImportModalProps) {
  const [scenario, setScenario] = useState<RcmImportScenarioId>('valid');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    sizeLabel: string;
  } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'validating' | 'validated' | 'importing' | 'success'>('idle');
  const [validationResult, setValidationResult] = useState<RcmValidationResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setScenario('valid');
      setSelectedFile(null);
      setPhase('idle');
      setValidationResult(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'importing') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose, phase]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const canRunDemoScenario = useMemo(
    () => projects.length > 0 && risks.length > 0 && controls.length > 0,
    [controls.length, projects.length, risks.length],
  );

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    setSelectedFile({
      name: file.name,
      sizeLabel: `${sizeKb} KB`,
    });
    setPhase('idle');
    setValidationResult(null);
  };

  const handleRunValidation = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPhase('validating');
    timerRef.current = window.setTimeout(() => {
      const demoRows = buildRcmDemoRows(scenario, risks, controls);
      const result = validateRcmImportRows(demoRows, projects, risks, controls);
      setValidationResult(result);
      setPhase('validated');
      timerRef.current = null;
    }, 240);
  };

  const handleCommitImport = () => {
    if (!validationResult || !validationResult.canCommitAllOrNothing) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPhase('importing');
    timerRef.current = window.setTimeout(() => {
      const mappingsToAdd: Record<string, string[]> = {};
      for (const row of validationResult.rows) {
        if (row.status === 'Valid' && row.resolvedControlId) {
          if (!mappingsToAdd[row.riskId]) {
            mappingsToAdd[row.riskId] = [];
          }
          if (!mappingsToAdd[row.riskId].includes(row.resolvedControlId)) {
            mappingsToAdd[row.riskId].push(row.resolvedControlId);
          }
        }
      }
      onConfirmImport(mappingsToAdd, {
        scenarioLabel: SCENARIO_LABELS[scenario],
        rowCount: validationResult.validCount,
        fileName: selectedFile?.name,
      });
      setPhase('success');
      timerRef.current = null;
    }, 260);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rcm-import-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        disabled={phase === 'importing'}
        aria-label="Close RCM import modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#118253]" strokeWidth={2} />
              <h2
                id="rcm-import-modal-title"
                className="text-[17px] font-bold tracking-[-0.015em] text-[#141F1A]"
              >
                Import RCM Workbook
              </h2>
              <StatusBadge label="Prototype preview" tone="indigo" />
            </div>
            <p className="mt-1 text-[12.5px] text-[#65756E]">
              Simulated client-side Excel import workflow. No real `.xlsx` file is parsed or persisted, and valid imports update isolated local RCM mappings only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'importing'}
            aria-label="Close import modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-5 w-5" strokeWidth={1.9} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Template Preview */}
          <section className="rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-semibold text-[#141F1A]">
                  1. Expected Template Columns (Prototype Preview)
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[#65756E]">
                  Final production column headers are subject to backend confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={onDownloadTemplatePreview}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCE4DF] bg-white px-3 text-[12px] font-semibold text-[#1F2C26] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2.2} />
                Download Template (Preview)
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {TEMPLATE_COLUMNS.map((col) => (
                <div
                  key={col.name}
                  className="rounded-lg border border-[#E5EAE7] bg-white px-2.5 py-2"
                >
                  <p className="font-mono text-[11px] font-bold text-[#141F1A]">
                    {col.name}
                    {col.required && (
                      <span className="ml-0.5 text-[#D92D20]" title="Required">
                        *
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 font-mono text-[10.5px] text-[#118253]">
                    {col.example}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-snug text-[#6C7B74]">
                    {col.note}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* File Selection + Demo Scenario Picker */}
          <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <div className="rounded-xl border border-dashed border-[#C7D2CC] bg-white p-4">
              <h3 className="text-[13px] font-semibold text-[#141F1A]">
                2. Select Workbook (Optional UI Preview)
              </h3>
              <p className="mt-0.5 text-[11.5px] text-[#65756E]">
                Choose a local `.xlsx` or `.csv` file to preview file metadata. Validation below runs the selected demo scenario.
              </p>
              <input
                ref={fileInputRef}
                id="rcm-import-file"
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFileChange}
                className="sr-only"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="rcm-import-file"
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE4DF] bg-[#F8FAF9] px-3 text-[12.5px] font-semibold text-[#1F2C26] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                  Choose file
                </label>
                {selectedFile ? (
                  <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-[#ECF7F1] px-2.5 py-1 text-[11.5px] font-medium text-[#0C6842]">
                    <span className="max-w-[160px] truncate">{selectedFile.name}</span>
                    <span className="font-mono text-[10.5px] text-[#52615A]">
                      ({selectedFile.sizeLabel})
                    </span>
                  </span>
                ) : (
                  <span className="text-[11.5px] text-[#788780]">
                    No file selected
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5EAE7] bg-white p-4">
              <h3 className="text-[13px] font-semibold text-[#141F1A]">
                3. Demo Validation Scenario
              </h3>
              <p className="mt-0.5 text-[11.5px] text-[#65756E]">
                Test valid, error, and empty workbook states safely against your current role scope.
              </p>
              <div className="mt-2.5 space-y-1.5">
                {(['valid', 'errors', 'empty'] as RcmImportScenarioId[]).map((id) => (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-1.5 text-[12.5px] transition-colors ${
                      scenario === id
                        ? 'border-[#118253] bg-[#ECF7F1] font-medium text-[#0C6842]'
                        : 'border-[#E5EAE7] bg-[#FAFBFB] text-[#35463E] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="rcm-import-scenario"
                      value={id}
                      checked={scenario === id}
                      onChange={() => {
                        setScenario(id);
                        setPhase('idle');
                        setValidationResult(null);
                      }}
                      className="h-3.5 w-3.5 border-[#C5D0CA] text-[#118253] focus:ring-[#118253]"
                    />
                    <span>{SCENARIO_LABELS[id]}</span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={phase === 'validating' || phase === 'importing' || (!canRunDemoScenario && scenario !== 'empty')}
                onClick={handleRunValidation}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#118253] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {phase === 'validating' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Validating preview rows...
                  </>
                ) : (
                  'Validate Workbook Preview'
                )}
              </button>
            </div>
          </section>

          {/* Validation Output */}
          {phase === 'success' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#AEE2C2] bg-[#E5F7EC] px-4 py-3 text-[13px] text-[#0B6B42]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.2} />
              <div>
                <p className="font-semibold">
                  Import preview applied to local RCM state
                </p>
                <p className="mt-0.5 text-[12px] text-[#0C6842]">
                  {validationResult?.validCount ?? 0} validated mapping(s) merged into the isolated RCM matrix overlay. Risk Register and Controls remain unchanged.
                </p>
              </div>
            </div>
          )}

          {validationResult && phase !== 'success' && (
            <section className="space-y-3">
              {/* Summary banner + counts */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#6C7B74]">Total Rows</p>
                  <p className="mt-0.5 font-mono text-[18px] font-bold text-[#141F1A] tabular-nums">
                    {validationResult.rows.length}
                  </p>
                </div>
                <div className="rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#0C6842]">Valid Rows</p>
                  <p className="mt-0.5 font-mono text-[18px] font-bold text-[#0C6842] tabular-nums">
                    {validationResult.validCount}
                  </p>
                </div>
                <div
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    validationResult.invalidCount > 0 || validationResult.emptyWorkbookError
                      ? 'border-[#F2B8B3] bg-[#FEECEB]'
                      : 'border-[#E5EAE7] bg-[#FAFBFB]'
                  }`}
                >
                  <p
                    className={`text-[11px] font-medium ${
                      validationResult.invalidCount > 0 || validationResult.emptyWorkbookError
                        ? 'text-[#B42318]'
                        : 'text-[#6C7B74]'
                    }`}
                  >
                    Invalid Rows
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-[18px] font-bold tabular-nums ${
                      validationResult.invalidCount > 0 || validationResult.emptyWorkbookError
                        ? 'text-[#B42318]'
                        : 'text-[#141F1A]'
                    }`}
                  >
                    {validationResult.invalidCount}
                  </p>
                </div>
              </div>

              {validationResult.emptyWorkbookError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#F2B8B3] bg-[#FEECEB] px-4 py-3 text-[12.5px] text-[#B42318]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.2} />
                  <div>
                    <p className="font-semibold">Empty or invalid workbook</p>
                    <p className="mt-0.5">{validationResult.emptyWorkbookError}</p>
                  </div>
                </div>
              ) : validationResult.invalidCount > 0 ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#F2B8B3] bg-[#FEECEB] px-4 py-3 text-[12.5px] text-[#B42318]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.2} />
                  <div>
                    <p className="font-semibold">
                      All-or-nothing guard active — import blocked
                    </p>
                    <p className="mt-0.5">
                      Fix all {validationResult.invalidCount} error row(s) before committing. Valid rows are never partially applied.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#AEE2C2] bg-[#E5F7EC] px-4 py-3 text-[12.5px] text-[#0B6B42]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.2} />
                  <div>
                    <p className="font-semibold">
                      All {validationResult.validCount} rows passed preview validation
                    </p>
                    <p className="mt-0.5">
                      Confirming will merge these links into the isolated local RCM mapping state only.
                    </p>
                  </div>
                </div>
              )}

              {/* Row-wise validation feedback */}
              {validationResult.rows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[#E5EAE7]">
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#E5EAE7] bg-[#F7F9F8] text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#52615A]">
                        <tr>
                          <th className="px-3 py-2">Row #</th>
                          <th className="px-3 py-2">Project</th>
                          <th className="px-3 py-2">Risk</th>
                          <th className="px-3 py-2">Control</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Message & Column</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {validationResult.rows.map((row) => (
                          <tr
                            key={`${row.rowNumber}-${row.riskId}-${row.controlCode}`}
                            className={row.status === 'Error' ? 'bg-[#FFF9F8]' : 'bg-white'}
                          >
                            <td className="px-3 py-2 font-mono font-semibold text-[#52615A] tabular-nums">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#141F1A]">
                              {row.projectId || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#141F1A]">
                              {row.riskId || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#141F1A]">
                              {row.controlCode || '—'}
                            </td>
                            <td className="px-3 py-2">
                              <StatusBadge
                                label={row.status}
                                tone={row.status === 'Valid' ? 'success' : 'danger'}
                              />
                            </td>
                            <td className="px-3 py-2 text-[#37463F]">
                              {row.status === 'Error' && (
                                <span className="mr-1.5 rounded bg-[#FEECEB] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#B42318]">
                                  {row.column}
                                </span>
                              )}
                              <span>{row.message}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile stacked validation cards */}
                  <div className="divide-y divide-[#EEF2F0] sm:hidden">
                    {validationResult.rows.map((row) => (
                      <div
                        key={`mob-${row.rowNumber}-${row.riskId}-${row.controlCode}`}
                        className={`space-y-1 p-3 text-[12px] ${
                          row.status === 'Error' ? 'bg-[#FFF9F8]' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-[#52615A]">
                            Row {row.rowNumber} · {row.projectId}
                          </span>
                          <StatusBadge
                            label={row.status}
                            tone={row.status === 'Valid' ? 'success' : 'danger'}
                          />
                        </div>
                        <p className="font-mono text-[11.5px] font-semibold text-[#141F1A]">
                          {row.riskId} → {row.controlCode}
                        </p>
                        <p className="text-[11.5px] text-[#37463F]">
                          {row.status === 'Error' && (
                            <span className="mr-1 font-mono font-semibold text-[#B42318]">
                              [{row.column}]
                            </span>
                          )}
                          {row.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <span className="text-[11.5px] text-[#65756E]">
            All-or-nothing rule: import activates only when 0 rows fail validation.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={phase === 'importing'}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A]"
            >
              {phase === 'success' ? 'Done' : 'Cancel'}
            </button>
            {phase !== 'success' && (
              <button
                type="button"
                disabled={
                  !validationResult ||
                  !validationResult.canCommitAllOrNothing ||
                  phase === 'validating' ||
                  phase === 'importing'
                }
                onClick={handleCommitImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:bg-[#B8C4BE]"
              >
                {phase === 'importing' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Applying...
                  </>
                ) : (
                  'Confirm Import'
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
