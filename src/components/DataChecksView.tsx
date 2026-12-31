import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ControlTestItem, NavItemId } from '../types/grc';
import {
  MAX_DEMO_CSV_BYTES,
  SAMPLE_DEMO_CSV_FILENAME,
  SAMPLE_DEMO_CSV_TEXT,
  TEMPLATE_DEMO_CSV_TEXT,
  createEmptyColumnMapping,
  downloadFlaggedRowsCsv,
  downloadTextFile,
  formatBytes,
  inferColumnMapping,
  parseCsvText,
  runPrototypeDataChecks,
} from '../utils/dataChecks';
import type {
  DataCheckColumnMapping,
  DataCheckFlaggedRow,
  DataCheckId,
  DataCheckRunResult,
  DataCheckStatus,
  ParsedCsvData,
} from '../utils/dataChecks';
import { EmptyState, FormField, SELECT_CLASS, StatusBadge } from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

interface DataChecksViewProps {
  controlTests: ControlTestItem[];
  canPromoteSamples: boolean;
  readOnly?: boolean;
  scopeLabel?: string;
  onPromoteSamplesToTest: (
    testId: string,
    flaggedRows: DataCheckFlaggedRow[],
  ) => { ok: boolean; addedCount?: number; message?: string };
  onNavigate: (view: NavItemId) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

type WorkflowStep = 'select' | 'map' | 'results';

const RULE_STATUS_TONE: Record<DataCheckStatus, BadgeTone> = {
  pass: 'success',
  warning: 'warning',
  error: 'danger',
  skipped: 'neutral',
};

const RULE_STATUS_LABEL: Record<DataCheckStatus, string> = {
  pass: 'Pass',
  warning: 'Warning',
  error: 'Issues Found',
  skipped: 'Not Mapped',
};

const MAPPING_FIELDS: {
  key: keyof DataCheckColumnMapping;
  label: string;
  required?: boolean;
  helper: string;
}[] = [
  {
    key: 'recordId',
    label: 'Record / Payment ID',
    required: true,
    helper: 'Row identifier for traceability and promoted sample references.',
  },
  {
    key: 'vendor',
    label: 'Vendor',
    helper: 'Used in Duplicate Payments, Missing Vendors, and Split Purchases previews.',
  },
  {
    key: 'invoiceNumber',
    label: 'Invoice Number',
    helper: 'Paired with Vendor for Duplicate Payments demo matching.',
  },
  {
    key: 'amount',
    label: 'Amount',
    helper: 'Used for 7-day duplicate amount and Split Purchases previews.',
  },
  {
    key: 'paymentDate',
    label: 'Payment / Order Date',
    helper: 'Used for 7-day window, Paid Before Approved, and same-day split previews.',
  },
  {
    key: 'approvalDate',
    label: 'Approval Date',
    helper: 'Paired with Payment Date for Paid Before Approved preview.',
  },
  {
    key: 'enteredBy',
    label: 'Entered By',
    helper: 'Paired with Approved By for Same Person Entered and Approved preview.',
  },
  {
    key: 'approvedBy',
    label: 'Approved By',
    helper: 'Compares approver against preparer for SoD demo preview.',
  },
  {
    key: 'vendorListStatus',
    label: 'Vendor List Status',
    helper: 'Demo stand-in for backend master vendor list lookup (Missing Vendors).',
  },
  {
    key: 'accessStatus',
    label: 'Access Status',
    helper: 'Paired with Departure Date for Leavers with Active Access preview.',
  },
  {
    key: 'terminationDate',
    label: 'Departure / Termination Date',
    helper: 'Demo stand-in for backend HRIS leaver join.',
  },
];

export function DataChecksView({
  controlTests,
  canPromoteSamples,
  readOnly = false,
  scopeLabel,
  onPromoteSamplesToTest,
  onNavigate,
  onNotify,
}: DataChecksViewProps) {
  const [step, setStep] = useState<WorkflowStep>('select');
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    sizeBytes: number;
    isDemoSample: boolean;
  } | null>(null);
  const [fileError, setFileError] = useState<string>('');
  const [parsedData, setParsedData] = useState<ParsedCsvData | null>(null);
  const [mapping, setMapping] = useState<DataCheckColumnMapping>(
    createEmptyColumnMapping,
  );
  const [mappingError, setMappingError] = useState('');
  const [highValueThreshold, setHighValueThreshold] = useState('10000');
  const [isRunningChecks, setIsRunningChecks] = useState(false);
  const [results, setResults] = useState<DataCheckRunResult | null>(null);

  // Results filters & selection
  const [selectedRuleId, setSelectedRuleId] = useState<'all' | DataCheckId>('all');
  const [flaggedQuery, setFlaggedQuery] = useState('');
  const [selectedFlagKeys, setSelectedFlagKeys] = useState<string[]>([]);
  const [promotedFlagKeys, setPromotedFlagKeys] = useState<string[]>([]);

  // Promote-to-sample modal state
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [targetTestId, setTargetTestId] = useState('');
  const [promoteError, setPromoteError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const runTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (runTimerRef.current !== null) {
        window.clearTimeout(runTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isPromoteOpen) return;
    if (!targetTestId && controlTests.length > 0) {
      setTargetTestId(controlTests[0].id);
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPromoteOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [controlTests, isPromoteOpen, targetTestId]);

  const applyCsvText = (
    text: string,
    meta: { name: string; sizeBytes: number; isDemoSample: boolean },
  ) => {
    const parsed = parseCsvText(text);
    if (parsed.error) {
      setFileMeta(meta);
      setParsedData(null);
      setFileError(parsed.error);
      setResults(null);
      return;
    }
    setFileError('');
    setFileMeta(meta);
    setParsedData(parsed);
    setMapping(inferColumnMapping(parsed.headers));
    setMappingError('');
    setResults(null);
    setSelectedRuleId('all');
    setSelectedFlagKeys([]);
    setPromotedFlagKeys([]);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const isCsvName = /\.csv$/i.test(file.name);

    if (!isCsvName) {
      setFileMeta({ name: file.name, sizeBytes: file.size, isDemoSample: false });
      setParsedData(null);
      setResults(null);
      setFileError(
        `Unsupported file format ("${file.name}"). Please select a comma-separated .csv file.`,
      );
      return;
    }

    if (file.size === 0) {
      setFileMeta({ name: file.name, sizeBytes: 0, isDemoSample: false });
      setParsedData(null);
      setResults(null);
      setFileError('The selected file is empty (0 bytes).');
      return;
    }

    if (file.size > MAX_DEMO_CSV_BYTES) {
      setFileMeta({ name: file.name, sizeBytes: file.size, isDemoSample: false });
      setParsedData(null);
      setResults(null);
      setFileError(
        `File exceeds the ${formatBytes(MAX_DEMO_CSV_BYTES)} client-side prototype limit (${formatBytes(file.size)} selected).`,
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      applyCsvText(content, {
        name: file.name,
        sizeBytes: file.size,
        isDemoSample: false,
      });
    };
    reader.onerror = () => {
      setParsedData(null);
      setFileError('Could not read the selected file in this browser session.');
    };
    reader.readAsText(file);
  };

  const handleLoadDemoSample = () => {
    const bytes = new Blob([SAMPLE_DEMO_CSV_TEXT]).size;
    applyCsvText(SAMPLE_DEMO_CSV_TEXT, {
      name: SAMPLE_DEMO_CSV_FILENAME,
      sizeBytes: bytes,
      isDemoSample: true,
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
    onNotify('Loaded synthetic demo CSV sample (12 rows)', 'info');
  };

  const handleDownloadTemplate = () => {
    downloadTextFile(TEMPLATE_DEMO_CSV_TEXT, 'opengrc-data-checks-template.csv');
    onNotify('Downloaded opengrc-data-checks-template.csv', 'info');
  };

  const handleResetAll = () => {
    if (runTimerRef.current !== null) {
      window.clearTimeout(runTimerRef.current);
      runTimerRef.current = null;
    }
    setStep('select');
    setFileMeta(null);
    setFileError('');
    setParsedData(null);
    setMapping(createEmptyColumnMapping());
    setMappingError('');
    setIsRunningChecks(false);
    setResults(null);
    setSelectedRuleId('all');
    setFlaggedQuery('');
    setSelectedFlagKeys([]);
    setPromotedFlagKeys([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRunChecks = () => {
    if (!parsedData) return;
    if (!mapping.recordId) {
      setMappingError('Map a Record ID column before running the 6 demo checks.');
      return;
    }
    setMappingError('');
    setIsRunningChecks(true);

    const parsedThreshold = Number(highValueThreshold);
    const safeThreshold =
      Number.isFinite(parsedThreshold) && parsedThreshold > 0
        ? parsedThreshold
        : 10000;

    runTimerRef.current = window.setTimeout(() => {
      const runResult = runPrototypeDataChecks(
        parsedData,
        mapping,
        safeThreshold,
      );
      setResults(runResult);
      setSelectedRuleId('all');
      setFlaggedQuery('');
      setSelectedFlagKeys([]);
      setIsRunningChecks(false);
      setStep('results');
      onNotify(
        `Completed 6 demo checks: ${runResult.flaggedRows.length} flagged finding${runResult.flaggedRows.length === 1 ? '' : 's'}`,
        runResult.errorRulesCount > 0 ? 'warning' : 'success',
      );
      runTimerRef.current = null;
    }, 450);
  };

  const filteredFlaggedRows = useMemo(() => {
    if (!results) return [];
    const q = flaggedQuery.trim().toLowerCase();
    return results.flaggedRows.filter((row) => {
      if (selectedRuleId !== 'all' && row.checkId !== selectedRuleId) return false;
      if (!q) return true;
      return (
        row.recordId.toLowerCase().includes(q) ||
        row.checkLabel.toLowerCase().includes(q) ||
        row.column.toLowerCase().includes(q) ||
        row.value.toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        String(row.rowNumber).includes(q)
      );
    });
  }, [flaggedQuery, results, selectedRuleId]);

  const promotedSet = useMemo(() => new Set(promotedFlagKeys), [promotedFlagKeys]);
  const selectedSet = useMemo(() => new Set(selectedFlagKeys), [selectedFlagKeys]);

  const toggleFlagKey = (flagKey: string) => {
    setSelectedFlagKeys((prev) =>
      prev.includes(flagKey)
        ? prev.filter((k) => k !== flagKey)
        : [...prev, flagKey],
    );
  };

  const allVisibleSelected =
    filteredFlaggedRows.length > 0 &&
    filteredFlaggedRows.every((r) => selectedSet.has(r.flagKey));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleKeys = new Set(filteredFlaggedRows.map((r) => r.flagKey));
      setSelectedFlagKeys((prev) => prev.filter((k) => !visibleKeys.has(k)));
    } else {
      setSelectedFlagKeys((prev) =>
        Array.from(
          new Set([...prev, ...filteredFlaggedRows.map((r) => r.flagKey)]),
        ),
      );
    }
  };

  const selectedFlaggedObjects = useMemo(() => {
    if (!results) return [];
    return results.flaggedRows.filter((r) => selectedSet.has(r.flagKey));
  }, [results, selectedSet]);

  const handleExportCsv = () => {
    if (filteredFlaggedRows.length === 0) {
      onNotify('No flagged rows in the current filter to export', 'info');
      return;
    }
    const baseName =
      selectedRuleId === 'all'
        ? 'opengrc-data-check-findings.csv'
        : `opengrc-data-check-${selectedRuleId}.csv`;
    downloadFlaggedRowsCsv(filteredFlaggedRows, baseName);
    onNotify(
      `Exported ${filteredFlaggedRows.length} flagged finding${filteredFlaggedRows.length === 1 ? '' : 's'} to ${baseName}`,
      'info',
    );
  };

  const handleConfirmPromote = () => {
    if (!targetTestId) {
      setPromoteError('Select a control test to receive the promoted sample rows.');
      return;
    }
    if (selectedFlaggedObjects.length === 0) {
      setPromoteError('Select at least one flagged row to promote.');
      return;
    }
    const outcome = onPromoteSamplesToTest(targetTestId, selectedFlaggedObjects);
    if (!outcome.ok) {
      setPromoteError(
        outcome.message ?? 'Could not promote selected rows in this demo session.',
      );
      return;
    }
    setPromotedFlagKeys((prev) =>
      Array.from(new Set([...prev, ...selectedFlaggedObjects.map((r) => r.flagKey)])),
    );
    setSelectedFlagKeys([]);
    setPromoteError('');
    setIsPromoteOpen(false);
  };

  const previewRows = parsedData ? parsedData.rows.slice(0, 10) : [];
  const mappedPreviewRows = useMemo(() => {
    if (!parsedData) return [];
    const idxMap = new Map(parsedData.headers.map((h, i) => [h, i]));
    const read = (row: string[], header: string) => {
      const idx = idxMap.get(header);
      return idx === undefined ? '—' : row[idx] || '(blank)';
    };
    return parsedData.rows.slice(0, 5).map((row, idx) => ({
      rowNumber: idx + 2,
      recordId: mapping.recordId ? read(row, mapping.recordId) : '—',
      vendor: mapping.vendor ? read(row, mapping.vendor) : '—',
      invoiceNumber: mapping.invoiceNumber ? read(row, mapping.invoiceNumber) : '—',
      amount: mapping.amount ? read(row, mapping.amount) : '—',
      paymentDate: mapping.paymentDate ? read(row, mapping.paymentDate) : '—',
    }));
  }, [mapping, parsedData]);

  const steps: { id: WorkflowStep; num: number; label: string }[] = [
    { id: 'select', num: 1, label: 'Select CSV & Preview' },
    { id: 'map', num: 2, label: 'Map Columns' },
    { id: 'results', num: 3, label: '6 Checks & Flagged Rows' },
  ];

  const activeStepIdx = steps.findIndex((s) => s.id === step);

  return (
    <div className="space-y-4">
      {/* Honest Architecture & Spec Gap Notice */}
      <div
        role="note"
        className="flex flex-wrap items-start gap-3 rounded-2xl border border-[#DCE5E0] bg-white px-4 py-3 shadow-[var(--shadow-panel)] sm:px-5"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#0C6842]">
          <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13.5px] font-semibold text-[#141F1A]">
              CSV Data Checks — Frontend Workflow Preview
            </h2>
            <StatusBadge
              label="Simulated client-side checks"
              tone="neutral"
              className="px-2 py-0 text-[10.5px] leading-[18px]"
            />
            {readOnly && (
              <StatusBadge
                label="Read-only role"
                tone="indigo"
                className="px-2 py-0 text-[10.5px] leading-[18px]"
              />
            )}
          </div>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#52615A]">
            <strong>Specification note (v2.4.2 §6.6):</strong> The 6 check concepts below
            mirror the documented AP &amp; access checks (Duplicate Payments, Missing Vendors,
            Same Person Entered and Approved, Paid Before Approved, Split Purchases, and
            Leavers with Active Access). All execution here is a{' '}
            <strong>simulated client-side placeholder preview</strong> — production rule
            logic, CSV column contracts, vendor/HRIS joins, and approval limits are
            backend-owned in Django 5.2 and pending Ravi&apos;s confirmation.
          </p>
        </div>
      </div>

      {/* Stepper Rail */}
      <nav
        aria-label="CSV Data Checks workflow steps"
        className="rounded-2xl border border-[#E5EAE7] bg-white px-4 py-3 shadow-[var(--shadow-panel)] sm:px-5"
      >
        <ol className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {steps.map((s, idx) => {
            const isActive = s.id === step;
            const isDone = idx < activeStepIdx;
            const canClick =
              (s.id === 'select') ||
              (s.id === 'map' && Boolean(parsedData)) ||
              (s.id === 'results' && Boolean(results));
            return (
              <li key={s.id} className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  disabled={!canClick || isRunningChecks}
                  onClick={() => canClick && setStep(s.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#ECF7F1] text-[#0C6842]'
                      : isDone
                        ? 'text-[#118253] hover:bg-[#F4F8F6]'
                        : 'text-[#6C7B74]'
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      isActive
                        ? 'bg-[#118253] text-white'
                        : isDone
                          ? 'bg-[#CBE3D5] text-[#0C6842]'
                          : 'bg-[#EEF2F0] text-[#5C6B64]'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.5} /> : s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <ArrowRight
                    className="hidden h-4 w-4 shrink-0 text-[#C6D1CB] sm:block"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* STEP 1: SELECT CSV & PREVIEW */}
      {step === 'select' && (
        <div className="animate-content-enter space-y-4">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  1. Select a CSV Extract
                </h2>
                <p className="mt-0.5 text-[13px] text-[#5C6B64]">
                  Upload a UTF-8 comma-separated <span className="font-mono">.csv</span>{' '}
                  file (max {formatBytes(MAX_DEMO_CSV_BYTES)} in browser) or load the
                  built-in synthetic demo dataset.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={2} />
                  Download Template CSV
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemoSample}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECF7F1] px-3.5 py-2 text-[12.5px] font-semibold text-[#0C6842] transition-colors hover:bg-[#DCF0E5]"
                >
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                  Load Demo Sample CSV
                </button>
              </div>
            </div>

            {/* File Picker */}
            <div className="mt-4 rounded-2xl border-2 border-dashed border-[#CFDAD4] bg-[#FAFBFB] p-5 text-center transition-colors hover:border-[#118253]/50 sm:p-7">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#0C6842]">
                <Upload className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </div>
              <p className="mt-3 text-[13.5px] font-semibold text-[#141F1A]">
                Choose a CSV file from your computer
              </p>
              <p className="mt-1 text-[12px] text-[#6C7B74]">
                Supported: <span className="font-mono">.csv</span> (comma-delimited,
                header row required). Files stay strictly in your browser session.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <label
                  htmlFor="dc-file-picker"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                >
                  <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
                  Browse CSV File
                </label>
                <input
                  ref={fileInputRef}
                  id="dc-file-picker"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                {fileMeta && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#52615A] hover:bg-[#F3F6F4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Invalid File Alert */}
            {fileError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FACAC6] bg-[#FEECEB] px-4 py-3 text-[13px] text-[#B42318]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.2} />
                <div>
                  <p className="font-semibold">Unable to load CSV file</p>
                  <p className="mt-0.5 text-[12.5px]">{fileError}</p>
                </div>
              </div>
            )}

            {/* Selected File Summary */}
            {fileMeta && parsedData && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileSpreadsheet
                    className="h-5 w-5 shrink-0 text-[#118253]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-mono text-[13px] font-semibold text-[#141F1A]">
                        {fileMeta.name}
                      </span>
                      {fileMeta.isDemoSample && (
                        <StatusBadge
                          label="Demo sample"
                          tone="info"
                          className="px-2 py-0 text-[10.5px] leading-[18px]"
                        />
                      )}
                    </div>
                    <p className="text-[12px] text-[#3B5949] tabular-nums">
                      {formatBytes(fileMeta.sizeBytes)} · {parsedData.rows.length} data{' '}
                      {parsedData.rows.length === 1 ? 'row' : 'rows'} ·{' '}
                      {parsedData.headers.length} columns
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('map')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                >
                  Continue to Column Mapping
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                </button>
              </div>
            )}
          </section>

          {/* Data Preview Table */}
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#141F1A]">
                  Data Preview
                </h3>
                <p className="text-[12.5px] text-[#6C7B74]">
                  {parsedData
                    ? `Showing first ${previewRows.length} of ${parsedData.rows.length} parsed data rows.`
                    : 'Select a CSV file or load the demo sample above to inspect columns and rows.'}
                </p>
              </div>
              {parsedData && (
                <StatusBadge
                  label={`${parsedData.headers.length} columns`}
                  tone="neutral"
                />
              )}
            </div>

            {!parsedData ? (
              <div className="rounded-xl border border-[#EEF2F0] bg-[#FAFBFB] py-8">
                <EmptyState
                  icon={FileSpreadsheet}
                  title="No CSV data selected"
                  description="Browse for a local .csv file or click Load Demo Sample CSV to preview structured rows."
                  actionLabel="Load Demo Sample CSV"
                  onAction={handleLoadDemoSample}
                />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E5EAE7]">
                <table className="w-full min-w-[640px] border-collapse text-left text-[12.5px]">
                  <thead className="bg-[#FAFBFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6B64]">
                    <tr>
                      <th className="w-12 border-b border-[#E5EAE7] px-3 py-2.5 text-right">
                        Row
                      </th>
                      {parsedData.headers.map((header) => (
                        <th
                          key={header}
                          className="border-b border-[#E5EAE7] px-3 py-2.5 font-mono"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0] bg-white">
                    {previewRows.map((row, rIdx) => (
                      <tr key={`prev-${rIdx}`} className="hover:bg-[#FAFBFB]">
                        <td className="px-3 py-2 text-right font-mono text-[11.5px] text-[#788780] tabular-nums">
                          {rIdx + 2}
                        </td>
                        {row.map((cell, cIdx) => (
                          <td
                            key={`prev-${rIdx}-${cIdx}`}
                            className={`max-w-[240px] truncate px-3 py-2 ${
                              cell
                                ? 'text-[#2A3831]'
                                : 'italic text-[#B42318]/80'
                            }`}
                          >
                            {cell || '(blank)'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* STEP 2: COLUMN MAPPING */}
      {step === 'map' && parsedData && (
        <div className="animate-content-enter space-y-4">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF2F0] pb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  2. Map CSV Columns
                </h2>
                <p className="mt-0.5 text-[13px] text-[#5C6B64]">
                  Optionally map columns from{' '}
                  <span className="font-mono font-medium text-[#141F1A]">
                    {fileMeta?.name}
                  </span>{' '}
                  to preview the 6 AP &amp; access check concepts. These mappings are for
                  demo preview only (not a finalized CSV contract); unmapped checks appear
                  as <strong>Not Mapped</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('select')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                Back to File
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MAPPING_FIELDS.map((field) => (
                <FormField
                  key={field.key}
                  id={`dc-map-${field.key}`}
                  label={field.required ? `${field.label} *` : field.label}
                  error={
                    field.key === 'recordId' && mappingError ? mappingError : undefined
                  }
                >
                  <select
                    id={`dc-map-${field.key}`}
                    value={mapping[field.key]}
                    onChange={(e) => {
                      setMapping((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }));
                      if (field.key === 'recordId' && mappingError) {
                        setMappingError('');
                      }
                    }}
                    className={SELECT_CLASS}
                  >
                    <option value="">
                      {field.required ? 'Select column...' : '— Skip / not mapped —'}
                    </option>
                    {parsedData.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11.5px] text-[#6C7B74]">{field.helper}</p>
                </FormField>
              ))}
            </div>

            {/* Configurable demo threshold */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#141F1A]">
                  Demo Approval Limit (Preview Parameter Only)
                </p>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  Used only to illustrate Check #5 (Split Purchases) in this browser preview.
                  It is not a confirmed production threshold — actual approval limits are
                  pending Ravi&apos;s backend confirmation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="dc-high-value-threshold"
                  className="text-[12.5px] font-medium text-[#52615A]"
                >
                  Demo limit:
                </label>
                <input
                  id="dc-high-value-threshold"
                  type="number"
                  min={1}
                  step="any"
                  value={highValueThreshold}
                  onChange={(e) => setHighValueThreshold(e.target.value)}
                  className="h-9 w-32 rounded-xl border border-[#DFE6E2] bg-white px-3 font-mono text-[13px] text-[#141F1A] tabular-nums focus:border-[#118253] focus:outline-none"
                />
              </div>
            </div>

            {/* Mapped preview */}
            <div className="mt-5">
              <h3 className="text-[13px] font-semibold text-[#141F1A]">
                Mapped Sample Preview (first 5 rows)
              </h3>
              <div className="mt-2 overflow-x-auto rounded-xl border border-[#E5EAE7]">
                <table className="w-full min-w-[580px] border-collapse text-left text-[12.5px]">
                  <thead className="bg-[#FAFBFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6B64]">
                    <tr>
                      <th className="border-b border-[#E5EAE7] px-3 py-2 text-right">Row</th>
                      <th className="border-b border-[#E5EAE7] px-3 py-2">Record ID</th>
                      <th className="border-b border-[#E5EAE7] px-3 py-2">Vendor</th>
                      <th className="border-b border-[#E5EAE7] px-3 py-2">Invoice #</th>
                      <th className="border-b border-[#E5EAE7] px-3 py-2">Amount</th>
                      <th className="border-b border-[#E5EAE7] px-3 py-2">Payment Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0] bg-white">
                    {mappedPreviewRows.map((r) => (
                      <tr key={`map-prev-${r.rowNumber}`}>
                        <td className="px-3 py-2 text-right font-mono text-[11.5px] text-[#788780] tabular-nums">
                          {r.rowNumber}
                        </td>
                        <td className="px-3 py-2 font-mono font-medium text-[#118253]">
                          {r.recordId}
                        </td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-[#2A3831]">
                          {r.vendor}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#52615A]">
                          {r.invoiceNumber}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#2A3831] tabular-nums">
                          {r.amount}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#2A3831] tabular-nums">
                          {r.paymentDate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Run Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2F0] pt-4">
              {isRunningChecks ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 text-[13px] font-medium text-[#0C6842]"
                >
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.2} />
                  <span>Running 6 client-side demo checks across {parsedData.rows.length} rows…</span>
                </div>
              ) : (
                <span className="text-[12px] text-[#6C7B74]">
                  Client-side execution only. No file is uploaded to a server.
                </span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRunningChecks}
                  onClick={() => setStep('select')}
                  className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRunningChecks}
                  onClick={handleRunChecks}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:opacity-70"
                >
                  {isRunningChecks && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.2} />
                  )}
                  Run 6 Demo Checks
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* STEP 3: RESULTS, 6 RULE VIEWS, FLAGGED ROWS & ACTIONS */}
      {step === 'results' && results && (
        <div className="animate-content-enter space-y-4">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
              <p className="text-[12px] font-medium text-[#6C7B74]">Rows Scanned</p>
              <p className="mt-1.5 text-[24px] font-bold leading-none text-[#141F1A] tabular-nums">
                {results.totalRows}
              </p>
              <p className="mt-1 truncate font-mono text-[11px] text-[#6C7B74]">
                {fileMeta?.name}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
              <p className="text-[12px] font-medium text-[#6C7B74]">Checks Passed</p>
              <p className="mt-1.5 text-[24px] font-bold leading-none text-[#118253] tabular-nums">
                {results.passedRulesCount} / 6
              </p>
              <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                {results.skippedRulesCount > 0
                  ? `${results.skippedRulesCount} unmapped`
                  : 'All 6 rules executed'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
              <p className="text-[12px] font-medium text-[#6C7B74]">Errors / Warnings</p>
              <p className="mt-1.5 text-[24px] font-bold leading-none text-[#B42318] tabular-nums">
                {results.errorRulesCount}{' '}
                <span className="text-[16px] font-semibold text-[#9A5B06]">
                  / {results.warningRulesCount}
                </span>
              </p>
              <p className="mt-1 text-[11.5px] text-[#6C7B74]">Rule categories flagged</p>
            </div>
            <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
              <p className="text-[12px] font-medium text-[#6C7B74]">Flagged Findings</p>
              <p className="mt-1.5 text-[24px] font-bold leading-none text-[#141F1A] tabular-nums">
                {results.flaggedRows.length}
              </p>
              <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                {promotedFlagKeys.length} promoted (demo)
              </p>
            </div>
          </div>

          {/* 6 Rule Cards (Filter Tabs) */}
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#141F1A]">
                  6 AP &amp; Access Data Checks (Demo Preview)
                </h2>
                <p className="text-[12px] text-[#6C7B74]">
                  Select a check card to filter simulated findings below. Backend rule
                  execution and thresholds remain pending Ravi&apos;s confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRuleId('all')}
                className={`rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  selectedRuleId === 'all'
                    ? 'border-[#118253] bg-[#ECF7F1] text-[#0C6842]'
                    : 'border-[#DFE6E2] bg-white text-[#52615A] hover:bg-[#F3F6F4]'
                }`}
              >
                All Flagged ({results.flaggedRows.length})
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {results.rules.map((rule, idx) => {
                const isSelected = selectedRuleId === rule.id;
                return (
                  <button
                    key={rule.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedRuleId(rule.id)}
                    className={`flex h-full flex-col rounded-xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-[#118253] bg-[#F5FBF7] ring-1 ring-[#118253]/25'
                        : 'border-[#E5EAE7] bg-[#FAFBFB] hover:border-[#C5D5CC] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#6C7B74]">
                        CHECK {idx + 1} · DEMO
                      </span>
                      <StatusBadge
                        label={RULE_STATUS_LABEL[rule.status]}
                        tone={RULE_STATUS_TONE[rule.status]}
                        className="px-2 py-0 text-[10.5px] leading-[18px]"
                      />
                    </div>
                    <p className="mt-1.5 text-[13.5px] font-semibold text-[#141F1A]">
                      {rule.label}
                    </p>
                    <p className="mt-1 flex-1 text-[12px] leading-relaxed text-[#5C6B64]">
                      {rule.description}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E5EAE7]/80 pt-2 text-[11.5px]">
                      <span className="truncate text-[#6C7B74]">{rule.columnNote}</span>
                      <span className="shrink-0 font-mono font-semibold text-[#141F1A] tabular-nums">
                        {rule.flaggedCount} flagged
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Flagged Rows & Next Actions */}
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)] sm:p-5">
            <div className="flex flex-col gap-3 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 lg:max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#788780]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <input
                  id="dc-flagged-search"
                  type="search"
                  value={flaggedQuery}
                  onChange={(e) => setFlaggedQuery(e.target.value)}
                  placeholder="Search row, record ID, column, finding..."
                  aria-label="Search flagged rows"
                  className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] pl-9 pr-3 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 text-[12.5px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={2} />
                  Export Flagged CSV
                </button>
                {canPromoteSamples && !readOnly ? (
                  <button
                    type="button"
                    disabled={selectedFlaggedObjects.length === 0}
                    onClick={() => {
                      setPromoteError('');
                      setIsPromoteOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#118253] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FlaskConical className="h-3.5 w-3.5" strokeWidth={2} />
                    Promote to Sample ({selectedFlaggedObjects.length})
                  </button>
                ) : (
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E5EAE7] bg-[#F4F6F5] px-3 text-[12px] font-medium text-[#52615A]">
                    <Lock className="h-3.5 w-3.5" strokeWidth={2} />
                    Sample promotion restricted (read-only)
                  </span>
                )}
              </div>
            </div>

            {filteredFlaggedRows.length === 0 ? (
              <div className="rounded-xl border border-[#EEF2F0] bg-[#FAFBFB] py-8">
                <EmptyState
                  icon={CheckCircle2}
                  title="No flagged rows in this view"
                  description={
                    selectedRuleId === 'all' && !flaggedQuery.trim()
                      ? 'All mapped illustrative checks returned 0 flagged findings for this CSV.'
                      : 'No flagged findings match the currently selected check card or search query.'
                  }
                  actionLabel={selectedRuleId !== 'all' || flaggedQuery ? 'Show All Flagged' : undefined}
                  onAction={
                    selectedRuleId !== 'all' || flaggedQuery
                      ? () => {
                          setSelectedRuleId('all');
                          setFlaggedQuery('');
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="hidden overflow-x-auto rounded-xl border border-[#E5EAE7] md:block">
                  <table className="w-full min-w-[740px] border-collapse text-left text-[12.5px]">
                    <thead className="bg-[#FAFBFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6B64]">
                      <tr>
                        {canPromoteSamples && !readOnly && (
                          <th className="w-10 border-b border-[#E5EAE7] px-3 py-2.5">
                            <input
                              type="checkbox"
                              aria-label="Select all visible flagged rows"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAllVisible}
                              className="h-4 w-4 rounded border-[#CBD5D0] accent-[#118253]"
                            />
                          </th>
                        )}
                        <th className="w-14 border-b border-[#E5EAE7] px-3 py-2.5 text-right">
                          Row
                        </th>
                        <th className="border-b border-[#E5EAE7] px-3 py-2.5">Record ID</th>
                        <th className="border-b border-[#E5EAE7] px-3 py-2.5">Check</th>
                        <th className="border-b border-[#E5EAE7] px-3 py-2.5">Column</th>
                        <th className="border-b border-[#E5EAE7] px-3 py-2.5">Value</th>
                        <th className="border-b border-[#E5EAE7] px-3 py-2.5">Finding</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F0] bg-white">
                      {filteredFlaggedRows.map((row) => {
                        const checked = selectedSet.has(row.flagKey);
                        const isPromoted = promotedSet.has(row.flagKey);
                        return (
                          <tr
                            key={row.flagKey}
                            className={checked ? 'bg-[#F5FBF7]' : 'hover:bg-[#FAFBFB]'}
                          >
                            {canPromoteSamples && !readOnly && (
                              <td className="px-3 py-2.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Select row ${row.rowNumber} (${row.recordId})`}
                                  checked={checked}
                                  onChange={() => toggleFlagKey(row.flagKey)}
                                  className="h-4 w-4 rounded border-[#CBD5D0] accent-[#118253]"
                                />
                              </td>
                            )}
                            <td className="px-3 py-2.5 text-right font-mono text-[11.5px] text-[#788780] tabular-nums">
                              {row.rowNumber}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-[#118253]">
                              {row.recordId}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge
                                  label={row.severity === 'error' ? 'Error' : 'Warning'}
                                  tone={row.severity === 'error' ? 'danger' : 'warning'}
                                  className="px-2 py-0 text-[10.5px] leading-[18px]"
                                />
                                <span className="text-[11.5px] text-[#52615A]">
                                  {row.checkLabel}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11.5px] text-[#4C5B54]">
                              {row.column}
                            </td>
                            <td className="max-w-[140px] truncate px-3 py-2.5 font-mono text-[12px] text-[#141F1A]">
                              {row.value}
                            </td>
                            <td className="px-3 py-2.5 text-[#3B4A43]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{row.reason}</span>
                                {isPromoted && (
                                  <StatusBadge
                                    label="Promoted (Demo)"
                                    tone="success"
                                    className="px-1.5 py-0 text-[10px] leading-[16px]"
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="space-y-2.5 md:hidden">
                  {filteredFlaggedRows.map((row) => {
                    const checked = selectedSet.has(row.flagKey);
                    const isPromoted = promotedSet.has(row.flagKey);
                    return (
                      <div
                        key={`mob-${row.flagKey}`}
                        className={`rounded-xl border p-3.5 ${
                          checked
                            ? 'border-[#118253] bg-[#F5FBF7]'
                            : 'border-[#E5EAE7] bg-[#FAFBFB]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {canPromoteSamples && !readOnly && (
                              <input
                                type="checkbox"
                                aria-label={`Select row ${row.rowNumber} (${row.recordId})`}
                                checked={checked}
                                onChange={() => toggleFlagKey(row.flagKey)}
                                className="h-4 w-4 rounded border-[#CBD5D0] accent-[#118253]"
                              />
                            )}
                            <span className="font-mono text-[12.5px] font-semibold text-[#118253]">
                              {row.recordId}
                            </span>
                            <span className="font-mono text-[11px] text-[#788780]">
                              Row {row.rowNumber}
                            </span>
                          </div>
                          <StatusBadge
                            label={row.severity === 'error' ? 'Error' : 'Warning'}
                            tone={row.severity === 'error' ? 'danger' : 'warning'}
                            className="px-2 py-0 text-[10.5px] leading-[18px]"
                          />
                        </div>
                        <p className="mt-1.5 text-[12px] font-semibold text-[#141F1A]">
                          {row.checkLabel}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[#52615A]">{row.reason}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#6C7B74]">
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono border border-[#E5EAE7]">
                            {row.column}: {row.value}
                          </span>
                          {isPromoted && (
                            <StatusBadge
                              label="Promoted (Demo)"
                              tone="success"
                              className="px-1.5 py-0 text-[10px] leading-[16px]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Footer Navigation Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F0] pt-3.5 text-[12px] text-[#6C7B74]">
              <span>
                {scopeLabel ? `${scopeLabel} · ` : ''}
                Demo findings stay in session memory only.
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('map')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                  Adjust Mapping
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#52615A] hover:bg-[#F3F6F4]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                  Start New Check
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Promote Flagged Rows to Control Test Sample Modal */}
      {isPromoteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dc-promote-title"
        >
          <button
            type="button"
            onClick={() => setIsPromoteOpen(false)}
            aria-label="Close sample promotion dialog backdrop"
            className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
          />
          <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4">
              <div>
                <h2
                  id="dc-promote-title"
                  className="text-[16.5px] font-semibold text-[#141F1A]"
                >
                  Promote Flagged Rows to Test Sample
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#65756E]">
                  Simulated action appending {selectedFlaggedObjects.length} selected{' '}
                  {selectedFlaggedObjects.length === 1 ? 'finding' : 'findings'} into the
                  chosen control test&apos;s per-sample grid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPromoteOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E6E66] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {controlTests.length === 0 ? (
                <div className="rounded-xl border border-[#F9DFA9] bg-[#FEF3DD] p-3 text-[12.5px] text-[#9A5B06]">
                  <AlertTriangle className="mb-1 inline h-4 w-4" /> No control tests are
                  available in your current role scope.
                </div>
              ) : (
                <FormField
                  id="dc-target-test"
                  label="Target Control Test"
                  error={promoteError || undefined}
                >
                  <select
                    id="dc-target-test"
                    value={targetTestId}
                    onChange={(e) => {
                      setTargetTestId(e.target.value);
                      setPromoteError('');
                    }}
                    className={SELECT_CLASS}
                  >
                    {controlTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id} · {t.controlCode} — {t.controlName} ({t.sampleSize} samples)
                      </option>
                    ))}
                  </select>
                </FormField>
              )}

              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                  Rows to promote ({selectedFlaggedObjects.length})
                </p>
                <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-2.5 text-[12px]">
                  {selectedFlaggedObjects.map((row) => (
                    <li
                      key={`prom-${row.flagKey}`}
                      className="flex items-start justify-between gap-2 rounded-lg bg-white px-2.5 py-2 border border-[#EEF2F0]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#118253]">
                          {row.recordId}
                        </span>
                        <span className="ml-1.5 text-[#788780]">Row {row.rowNumber}</span>
                        <p className="truncate text-[#52615A]">{row.reason}</p>
                      </div>
                      <StatusBadge
                        label={row.checkLabel}
                        tone={row.severity === 'error' ? 'danger' : 'warning'}
                        className="shrink-0 px-2 py-0 text-[10px] leading-[16px]"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F0] bg-[#FAFBFB] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setIsPromoteOpen(false);
                  onNavigate('control-testing');
                }}
                className="text-[12.5px] font-semibold text-[#118253] hover:underline"
              >
                Open Control Testing
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPromoteOpen(false)}
                  className="rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[13px] font-medium text-[#52615A] hover:bg-[#F3F6F4]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={controlTests.length === 0}
                  onClick={handleConfirmPromote}
                  className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842] disabled:opacity-45"
                >
                  Promote {selectedFlaggedObjects.length} Sample
                  {selectedFlaggedObjects.length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
