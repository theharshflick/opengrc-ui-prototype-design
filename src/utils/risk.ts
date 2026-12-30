import type {
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskScaleOverride,
  RiskSeverity,
} from '../types/grc';

/**
 * Shared prototype reference date used for deterministic overdue calculations.
 */
export const PROTOTYPE_TODAY_ISO = '2026-12-29';

export const RISK_CATEGORIES: readonly string[] = [
  'Access Control',
  'Change Management',
  'Data Governance',
  'Human Resources',
  'Infrastructure',
  'Legal & Compliance',
  'Privacy & GDPR',
  'Resilience',
  'Third-Party Risk',
] as const;

export const RISK_OWNERS: readonly string[] = [
  'Elena Vance',
  'Nadia Okafor',
  'Hannah Lindqvist',
  'David Park',
  'Marcus Chen',
  'Priya Nair',
  'Thomas Alvarez',
  'Sofia Morales',
] as const;

export const LIKELIHOOD_LABELS: Record<number, string> = {
  1: '1 — Rare',
  2: '2 — Unlikely',
  3: '3 — Possible',
  4: '4 — Likely',
  5: '5 — Almost Certain',
};

export const IMPACT_LABELS: Record<number, string> = {
  1: '1 — Negligible',
  2: '2 — Minor',
  3: '3 — Moderate',
  4: '4 — Major',
  5: '5 — Severe',
};

export const DEFAULT_RISK_SCALE_CONFIG: RiskScaleConfig = {
  likelihoodLabels: {
    1: 'Rare',
    2: 'Unlikely',
    3: 'Possible',
    4: 'Likely',
    5: 'Almost Certain',
  },
  impactLabels: {
    1: 'Negligible',
    2: 'Minor',
    3: 'Moderate',
    4: 'Major',
    5: 'Severe',
  },
  mediumThreshold: 9,
  highThreshold: 15,
  updatedAt: '2026-12-15',
  updatedBy: 'Elena Vance',
};

export function formatScaleOptionLabel(
  level: number,
  labels?: Record<number, string>,
  fallback?: Record<number, string>,
): string {
  const short = labels?.[level]?.trim();
  if (short) return `${level} — ${short}`;
  return fallback?.[level] ?? String(level);
}

export function getShortScaleLabel(
  level: number,
  labels?: Record<number, string>,
  fallback?: Record<number, string>,
): string {
  const custom = labels?.[level]?.trim();
  if (custom) return custom;
  const raw = fallback?.[level] ?? '';
  return raw.includes(' — ') ? raw.split(' — ')[1] : raw;
}

export function calculateRiskScore(likelihood: number, impact: number): number {
  return likelihood * impact;
}

/**
 * Canonical inherent risk severity thresholds shared across Risk Register,
 * Add Risk Modal, Risk Assessment (5×5 matrix), and Project Settings.
 */
export function getRiskSeverityFromScore(
  score: number,
  config?: Pick<RiskScaleConfig, 'mediumThreshold' | 'highThreshold'>,
): RiskSeverity {
  const highMin = config?.highThreshold ?? DEFAULT_RISK_SCALE_CONFIG.highThreshold;
  const mediumMin = config?.mediumThreshold ?? DEFAULT_RISK_SCALE_CONFIG.mediumThreshold;
  if (score >= highMin) return 'High';
  if (score >= mediumMin) return 'Medium';
  return 'Low';
}

export interface ResolvedRiskScale {
  config: RiskScaleConfig;
  source: 'project-type' | 'global';
  projectTypeName?: string;
}

export function isValidRiskScaleOverride(
  override: RiskScaleOverride | undefined,
): override is RiskScaleOverride {
  if (!override) return false;
  const { mediumThreshold, highThreshold, likelihoodLabels, impactLabels } = override;
  if (
    !Number.isInteger(mediumThreshold) ||
    !Number.isInteger(highThreshold) ||
    mediumThreshold < 2 ||
    highThreshold > 25 ||
    mediumThreshold >= highThreshold
  ) {
    return false;
  }
  for (const level of [1, 2, 3, 4, 5]) {
    if (!likelihoodLabels?.[level]?.trim() || !impactLabels?.[level]?.trim()) {
      return false;
    }
  }
  return true;
}

/**
 * Resolves the effective RiskScaleConfig for a project:
 * 1) Project's configured ProjectTypeConfig.riskScaleOverride when valid
 * 2) Global workspace RiskScaleConfig fallback
 */
export function resolveRiskScaleForProject(
  projectOrId: ProjectItem | string | undefined,
  projectTypes: ProjectTypeConfig[] | undefined,
  globalScale: RiskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  projects?: ProjectItem[],
): ResolvedRiskScale {
  const project =
    typeof projectOrId === 'string'
      ? projects?.find((p) => p.id === projectOrId)
      : projectOrId;

  if (project && projectTypes && projectTypes.length > 0) {
    const matchedType = projectTypes.find(
      (pt) => pt.name.toLowerCase() === project.type.toLowerCase(),
    );
    if (matchedType && isValidRiskScaleOverride(matchedType.riskScaleOverride)) {
      const ov = matchedType.riskScaleOverride;
      return {
        config: {
          likelihoodLabels: { ...ov.likelihoodLabels },
          impactLabels: { ...ov.impactLabels },
          mediumThreshold: ov.mediumThreshold,
          highThreshold: ov.highThreshold,
          updatedAt: matchedType.updatedAt,
          updatedBy: matchedType.updatedBy,
        },
        source: 'project-type',
        projectTypeName: matchedType.name,
      };
    }
  }

  return {
    config: globalScale,
    source: 'global',
    projectTypeName: project?.type,
  };
}

export function isRiskOverdue(
  risk: RiskItem,
  referenceDate: string = PROTOTYPE_TODAY_ISO,
): boolean {
  if (risk.treatment === 'Completed' || !risk.dueDate) return false;
  return risk.dueDate < referenceDate;
}

export function formatShortDate(iso?: string): string {
  if (!iso) return 'Not set';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function filterRisksByScope(
  risks: RiskItem[],
  visibleRiskIds: 'all' | 'by-project' | string[],
  visibleProjectIds: 'all' | string[],
): RiskItem[] {
  if (visibleRiskIds === 'all') return risks;
  if (visibleRiskIds === 'by-project') {
    if (visibleProjectIds === 'all') return risks;
    const allowedProjects = new Set(visibleProjectIds);
    return risks.filter((r) => allowedProjects.has(r.projectId));
  }
  const allowedRisks = new Set(visibleRiskIds);
  return risks.filter((r) => allowedRisks.has(r.id));
}

export function buildProjectNameMap(
  projects: ProjectItem[],
): Map<string, string> {
  const map = new Map<string, string>();
  projects.forEach((p) => {
    map.set(p.id, p.name);
  });
  return map;
}

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula prefixes in exported CSV cells
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface RiskCsvScaleOptions {
  projects?: ProjectItem[];
  projectTypes?: ProjectTypeConfig[];
  riskScaleConfig?: RiskScaleConfig;
}

export interface RiskMatrixCellSummary {
  total: number;
  high: number;
  medium: number;
  low: number;
  highestSeverity: RiskSeverity | null;
  isMixed: boolean;
}

export function createEmptyCellSummary(): RiskMatrixCellSummary {
  return {
    total: 0,
    high: 0,
    medium: 0,
    low: 0,
    highestSeverity: null,
    isMixed: false,
  };
}

export function addSeverityToCellSummary(
  summary: RiskMatrixCellSummary,
  severity: RiskSeverity,
): void {
  summary.total += 1;
  if (severity === 'High') summary.high += 1;
  else if (severity === 'Medium') summary.medium += 1;
  else summary.low += 1;

  if (summary.high > 0) summary.highestSeverity = 'High';
  else if (summary.medium > 0) summary.highestSeverity = 'Medium';
  else summary.highestSeverity = 'Low';

  const activeBands =
    (summary.high > 0 ? 1 : 0) +
    (summary.medium > 0 ? 1 : 0) +
    (summary.low > 0 ? 1 : 0);
  summary.isMixed = activeBands > 1;
}

export function formatCellBreakdownLabel(summary: RiskMatrixCellSummary): string {
  const parts: string[] = [];
  if (summary.high > 0) parts.push(`${summary.high}H`);
  if (summary.medium > 0) parts.push(`${summary.medium}M`);
  if (summary.low > 0) parts.push(`${summary.low}L`);
  return parts.join('·');
}

export function formatCellBreakdownTitle(summary: RiskMatrixCellSummary): string {
  const parts: string[] = [];
  if (summary.high > 0) parts.push(`${summary.high} High`);
  if (summary.medium > 0) parts.push(`${summary.medium} Medium`);
  if (summary.low > 0) parts.push(`${summary.low} Low`);
  return parts.join(', ');
}

export function hasMixedRiskThresholds(
  scales: ResolvedRiskScale[],
): boolean {
  if (scales.length <= 1) return false;
  const first = scales[0].config;
  return scales.slice(1).some(
    (entry) =>
      entry.config.mediumThreshold !== first.mediumThreshold ||
      entry.config.highThreshold !== first.highThreshold,
  );
}

export function buildRiskCsv(
  risks: RiskItem[],
  projectNameById?: Map<string, string>,
  scaleOptions?: RiskCsvScaleOptions,
): string {
  const header = [
    'ID',
    'ProjectID',
    'Project',
    'Title',
    'Category',
    'Owner',
    'Likelihood',
    'Impact',
    'InherentScore',
    'Severity',
    'Treatment',
    'DueDate',
    'LinkedControl',
    'Mitigation',
  ].join(',');

  const rows = risks.map((r) => {
    const score = calculateRiskScore(r.likelihood, r.impact);
    const projectName = projectNameById?.get(r.projectId) ?? '';
    const resolvedScale = resolveRiskScaleForProject(
      r.projectId,
      scaleOptions?.projectTypes,
      scaleOptions?.riskScaleConfig ?? DEFAULT_RISK_SCALE_CONFIG,
      scaleOptions?.projects,
    );
    const severity = getRiskSeverityFromScore(score, resolvedScale.config);
    return [
      r.id,
      r.projectId,
      projectName,
      r.title,
      r.category,
      r.owner,
      r.likelihood,
      r.impact,
      score,
      severity,
      r.treatment,
      r.dueDate,
      r.linkedControl,
      r.mitigation,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header, ...rows].join('\n');
}

export function downloadRiskCsv(
  risks: RiskItem[],
  projectNameById?: Map<string, string>,
  filename = 'opengrc-risk-register.csv',
  scaleOptions?: RiskCsvScaleOptions,
): void {
  const csv = buildRiskCsv(risks, projectNameById, scaleOptions);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
