import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, Plus } from 'lucide-react';
import type { RolePreviewConfig } from '../config/roles';
import {
  EXPOSURE_BAR_DATA,
  INITIAL_CONTROLS,
  INITIAL_ISSUES,
  INITIAL_PROJECTS,
  RESOLUTION_BARS,
  TRAJECTORY_LINE_DATA,
  generateHeatmapMatrix,
} from '../data/mockData';
import type {
  ControlItem,
  IssueActionItem,
  NavItemId,
  ProjectItem,
  RiskItem,
  TeamMemberItem,
} from '../types/grc';
import { StatusBadge, SummaryCard } from './ui/DesignSystem';

interface DashboardViewProps {
  roleConfig: RolePreviewConfig;
  projects?: ProjectItem[];
  risks: RiskItem[];
  controls?: ControlItem[];
  issues?: IssueActionItem[];
  teamMembers?: TeamMemberItem[];
  memberAssignedCounts?: Map<string, number>;
  onOpenAddRisk: () => void;
  onNavigate: (view: NavItemId) => void;
}

const HEATMAP_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const LEVEL_COLORS: Record<'High' | 'Medium' | 'Low', string> = {
  High: '#0C7C4B',
  Medium: '#3BB86E',
  Low: '#AEE4A8',
};

const HEAT_COLORS = ['#F3F5F4', '#B7E7A9', '#41BC6E', '#0C7C4B'];

const CARD_CLASS =
  'rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]';

function CardEmptyState({ message }: { message: string }) {
  return (
    <div className="mt-2.5 rounded-xl border border-dashed border-[#D8E1DC] bg-[#FAFBFB] px-3.5 py-4 text-center text-[12.5px] text-[#65756E]">
      {message}
    </div>
  );
}

export function DashboardView({
  roleConfig,
  projects = INITIAL_PROJECTS,
  risks,
  controls = INITIAL_CONTROLS,
  issues = INITIAL_ISSUES,
  teamMembers,
  memberAssignedCounts,
  onOpenAddRisk,
  onNavigate,
}: DashboardViewProps) {
  const [exposureRange, setExposureRange] = useState<'Yearly' | 'Quarterly'>('Yearly');
  const [activeBarIdx, setActiveBarIdx] = useState<number | null>(null);
  const [activeLineIdx, setActiveLineIdx] = useState<number | null>(null);
  const [activeSegment, setActiveSegment] = useState<string | null>(null);
  const [activeResIdx, setActiveResIdx] = useState<number | null>(null);
  const [heatmapYear, setHeatmapYear] = useState<2026 | 2025>(2026);
  const [activeHeatCell, setActiveHeatCell] = useState<{
    month: string;
    day: number;
    count: number;
  } | null>(null);

  const exposureSeries = EXPOSURE_BAR_DATA[exposureRange];
  const heatmapMatrix = useMemo(() => generateHeatmapMatrix(heatmapYear), [heatmapYear]);

  // Live organization KPIs computed consistently from the prototype dataset
  const liveAdminMetrics = useMemo(() => {
    const unresolvedIssues = issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Draft',
    ).length;
    return roleConfig.metrics.map((metric) => {
      if (metric.id === 'adm-projects') {
        return { ...metric, value: String(projects.length) };
      }
      if (metric.id === 'adm-risks') {
        return { ...metric, value: String(risks.length) };
      }
      if (metric.id === 'adm-controls') {
        return { ...metric, value: String(controls.length) };
      }
      if (metric.id === 'adm-issues') {
        return { ...metric, value: String(unresolvedIssues) };
      }
      return metric;
    });
  }, [controls.length, issues, projects.length, risks.length, roleConfig.metrics]);

  // Dynamically compute treatment breakdown from current live risk state
  const treatmentStats = useMemo(() => {
    const counts = {
      'In Progress': 0,
      Completed: 0,
      'Not Started': 0,
      Scheduled: 0,
    };
    risks.forEach((r) => {
      counts[r.treatment] += 1;
    });
    const total = Math.max(risks.length, 1);
    return [
      { label: 'In Progress', count: counts['In Progress'], pct: (counts['In Progress'] / total) * 100, color: '#0C7C4B' },
      { label: 'Completed', count: counts.Completed, pct: (counts.Completed / total) * 100, color: '#45BF71' },
      { label: 'Not Started', count: counts['Not Started'], pct: (counts['Not Started'] / total) * 100, color: '#B7E5A8' },
      { label: 'Scheduled', count: counts.Scheduled, pct: (counts.Scheduled / total) * 100, color: '#B8CBE8' },
    ];
  }, [risks]);

  // Build compact SVG smooth path for trajectory line chart
  const chartW = 640;
  const chartH = 186;
  const padX = 28;
  const padTop = 14;
  const padBottom = 22;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padTop - padBottom;
  const maxVal = 35;

  const trajectorySummary = useMemo(() => {
    const peak = TRAJECTORY_LINE_DATA.reduce(
      (best, item) => (item.current > best.current ? item : best),
      TRAJECTORY_LINE_DATA[0],
    );
    const avg =
      TRAJECTORY_LINE_DATA.reduce((sum, item) => sum + item.current, 0) /
      Math.max(TRAJECTORY_LINE_DATA.length, 1);
    const latest = TRAJECTORY_LINE_DATA[TRAJECTORY_LINE_DATA.length - 1];
    const delta = latest.current - latest.prior;
    return { peak, avg, latest, delta };
  }, []);

  const toCoords = (values: number[]) =>
    values.map((v, i) => ({
      x: padX + (i / (values.length - 1)) * plotW,
      y: padTop + plotH - (v / maxVal) * plotH,
      v,
    }));

  const currentPts = toCoords(TRAJECTORY_LINE_DATA.map((d) => d.current));
  const priorPts = toCoords(TRAJECTORY_LINE_DATA.map((d) => d.prior));

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const currentLinePath = buildSmoothPath(currentPts);
  const priorLinePath = buildSmoothPath(priorPts);
  const currentAreaPath = `${currentLinePath} L ${currentPts[currentPts.length - 1].x} ${padTop + plotH} L ${currentPts[0].x} ${padTop + plotH} Z`;

  // Compact donut stroke calculations
  const donutSize = 112;
  const donutRadius = 40;
  const circumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;

  return (
    <div className="space-y-4">
      {/* Section 1: Live Organization Snapshot */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
            Live Organization Snapshot
          </h2>
          <span className="text-[11.5px] text-[#6C7B74]">
            Active prototype records
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {liveAdminMetrics.map((metric) => (
            <SummaryCard
              key={metric.id}
              period={metric.period}
              value={metric.value}
              label={metric.label}
              tone={metric.tone}
              onClick={
                metric.targetView ? () => onNavigate(metric.targetView!) : undefined
              }
            />
          ))}
        </div>
      </div>

      {/* Section 2: Open Risk Trajectory + Primary CTA & Live Treatment Status */}
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
        <section className={`flex min-w-0 flex-col xl:col-span-8 ${CARD_CLASS}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                  Open Risk Trajectory
                </h2>
                <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#52615A]">
                  Jan–Jul (H1) · Simulated
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                Open risk volume compared against prior-year H1 baseline.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#52615A]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#141F1A]">
                <span className="h-2 w-2 rounded-full bg-[#22A861]" aria-hidden="true" />
                Current year
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#9DB0C4]" aria-hidden="true" />
                Prior year
              </span>
            </div>
          </div>

          <div className="mt-1.5 flex min-h-[18px] items-center justify-between gap-2 text-[11.5px]">
            {activeLineIdx !== null ? (
              <div className="font-mono text-[#141F1A] tabular-nums">
                {TRAJECTORY_LINE_DATA[activeLineIdx].label}
                <span className="mx-1.5 text-[#C5D0CA]">·</span>
                <span className="font-semibold text-[#118253]">
                  {TRAJECTORY_LINE_DATA[activeLineIdx].current} open
                </span>
                <span className="mx-1 text-[#788780]">vs</span>
                <span className="text-[#6B7E91]">
                  {TRAJECTORY_LINE_DATA[activeLineIdx].prior} prior year
                </span>
              </div>
            ) : (
              <span className="text-[#788780]">
                Hover or tap a month point to inspect counts.
              </span>
            )}
            <span className="text-[11px] text-[#788780] sm:hidden">
              Swipe →
            </span>
          </div>

          <div className="mt-2 flex flex-1 items-center w-full overflow-x-auto pb-0.5">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-[196px] w-full min-w-[420px]"
              role="img"
              aria-label="Open risk trajectory for January through July comparing current year and prior year"
            >
              <defs>
                <linearGradient id="opengrcAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3BB86E" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#3BB86E" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 10, 20, 30].map((tick) => {
                const y = padTop + plotH - (tick / maxVal) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padX}
                      x2={chartW - padX}
                      y1={y}
                      y2={y}
                      stroke="#EEF2F0"
                      strokeWidth="1"
                    />
                    <text
                      x={padX - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="#788780"
                      fontSize="10.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              <path d={currentAreaPath} fill="url(#opengrcAreaGrad)" />
              <path
                d={priorLinePath}
                fill="none"
                stroke="#9DB0C4"
                strokeWidth="1.75"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <path
                d={currentLinePath}
                fill="none"
                stroke="#22A861"
                strokeWidth="2.1"
                strokeLinecap="round"
              />

              {currentPts.map((pt, idx) => {
                const isActive = activeLineIdx === idx;
                const d = TRAJECTORY_LINE_DATA[idx];
                return (
                  <g
                    key={d.label}
                    role="button"
                    tabIndex={0}
                    aria-label={`${d.label}: ${d.current} open risks, ${d.prior} prior year`}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setActiveLineIdx(idx)}
                    onMouseLeave={() => setActiveLineIdx(null)}
                    onClick={() =>
                      setActiveLineIdx((prev) => (prev === idx ? null : idx))
                    }
                    onFocus={() => setActiveLineIdx(idx)}
                    onBlur={() => setActiveLineIdx(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveLineIdx((prev) => (prev === idx ? null : idx));
                      }
                    }}
                  >
                    <rect
                      x={pt.x - 28}
                      y={padTop}
                      width="56"
                      height={plotH + 22}
                      fill="transparent"
                    />
                    {isActive && (
                      <line
                        x1={pt.x}
                        x2={pt.x}
                        y1={padTop}
                        y2={padTop + plotH}
                        stroke="#CBE3D5"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 5 : 3}
                      fill={isActive ? '#118253' : '#FFFFFF'}
                      stroke="#22A861"
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x}
                      y={chartH - 5}
                      textAnchor="middle"
                      fill={isActive ? '#141F1A' : '#788780'}
                      fontWeight={isActive ? 600 : 400}
                      fontSize="11"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#EEF2F0] pt-3 sm:gap-3">
            <div className="min-w-0 rounded-xl bg-[#F8FAF9] px-3 py-2">
              <p className="truncate text-[11px] font-medium text-[#6C7B74]">
                Peak Month
              </p>
              <p className="mt-0.5 truncate font-mono text-[13px] font-semibold text-[#141F1A] tabular-nums">
                {trajectorySummary.peak.label} · {trajectorySummary.peak.current}
              </p>
            </div>
            <div className="min-w-0 rounded-xl bg-[#F8FAF9] px-3 py-2">
              <p className="truncate text-[11px] font-medium text-[#6C7B74]">
                H1 Average
              </p>
              <p className="mt-0.5 truncate font-mono text-[13px] font-semibold text-[#141F1A] tabular-nums">
                {trajectorySummary.avg.toFixed(1)} open
              </p>
            </div>
            <div className="min-w-0 rounded-xl bg-[#F5FBF7] px-3 py-2">
              <p className="truncate text-[11px] font-medium text-[#52615A]">
                {trajectorySummary.latest.label} vs Prior Year
              </p>
              <p className="mt-0.5 truncate font-mono text-[13px] font-semibold text-[#118253] tabular-nums">
                {trajectorySummary.delta > 0
                  ? `+${trajectorySummary.delta}`
                  : trajectorySummary.delta}{' '}
                ({trajectorySummary.latest.current} vs {trajectorySummary.latest.prior})
              </p>
            </div>
          </div>
        </section>

        {/* Right column: Primary CTA + Live Treatment Status donut */}
        <div className="flex min-w-0 flex-col gap-3.5 xl:col-span-4">
          <button
            type="button"
            onClick={onOpenAddRisk}
            className="flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#118253] px-4 text-[14px] font-semibold text-white shadow-[var(--shadow-panel)] transition-all duration-150 hover:bg-[#0D6B43] hover:shadow-[0_6px_16px_-6px_rgba(17,130,83,0.45)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Add New Risk
          </button>

          <section className={`@container flex min-w-0 flex-1 flex-col justify-between overflow-hidden ${CARD_CLASS}`}>
            <div>
              <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                Treatment Status
              </h2>
              <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                Live breakdown of {risks.length} registered risks.
              </p>
            </div>

            {risks.length === 0 ? (
              <CardEmptyState message="No risks recorded yet. Use Add New Risk to populate treatment status." />
            ) : (
              <div className="mt-3 flex flex-col items-center gap-3 @sm:flex-row @sm:justify-between">
                <div className="relative shrink-0">
                  <svg
                    width={donutSize}
                    height={donutSize}
                    viewBox={`0 0 ${donutSize} ${donutSize}`}
                    className="-rotate-90"
                    role="img"
                    aria-label="Risk treatment status breakdown"
                  >
                    {treatmentStats.map((seg) => {
                      const segLen = (seg.pct / 100) * circumference;
                      const gap = segLen > 6 ? 3 : 0;
                      const offset = runningOffset;
                      runningOffset += segLen;
                      const isActive = activeSegment === seg.label;
                      return (
                        <circle
                          key={seg.label}
                          cx={donutSize / 2}
                          cy={donutSize / 2}
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isActive ? 19 : 15}
                          strokeDasharray={`${Math.max(segLen - gap, 0)} ${circumference}`}
                          strokeDashoffset={-offset}
                          className="cursor-pointer transition-all duration-150"
                          onMouseEnter={() => setActiveSegment(seg.label)}
                          onMouseLeave={() => setActiveSegment(null)}
                          onClick={() =>
                            setActiveSegment((prev) =>
                              prev === seg.label ? null : seg.label,
                            )
                          }
                        />
                      );
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-[19px] font-semibold leading-none text-[#141F1A] tabular-nums">
                      {activeSegment
                        ? treatmentStats.find((s) => s.label === activeSegment)?.count ??
                          risks.length
                        : risks.length}
                    </span>
                    <span className="mt-0.5 text-[10.5px] font-medium text-[#6C7B74]">
                      {activeSegment ?? 'Total risks'}
                    </span>
                  </div>
                </div>

                <ul className="w-full min-w-0 space-y-1 @sm:max-w-[192px]">
                  {treatmentStats.map((seg) => {
                    const isActive = activeSegment === seg.label;
                    return (
                      <li key={seg.label}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveSegment(seg.label)}
                          onMouseLeave={() => setActiveSegment(null)}
                          onClick={() =>
                            setActiveSegment((prev) =>
                              prev === seg.label ? null : seg.label,
                            )
                          }
                          className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
                            isActive ? 'bg-[#ECF7F1]' : 'hover:bg-[#F7FAF8]'
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2 whitespace-nowrap text-[#2A3831]">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: seg.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{seg.label}</span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[11.5px] font-semibold text-[#141F1A] tabular-nums">
                            {seg.count} ({seg.pct.toFixed(0)}%)
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Section 3: Historical Analytics */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
            Historical Analytics · Simulated Telemetry
          </h2>
          <span className="text-[11.5px] text-[#6C7B74]">
            Illustrative trend models
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
          {/* Mean Resolution Time */}
          <section className={`flex flex-col md:col-span-5 ${CARD_CLASS}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                  Mean Resolution Time
                </h3>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  SLA attainment vs 100% target.
                </p>
              </div>
              {activeResIdx !== null && (
                <span className="shrink-0 rounded-md bg-[#ECF7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0C6842] tabular-nums">
                  {RESOLUTION_BARS[activeResIdx].avgLabel}
                </span>
              )}
            </div>

            <div className="relative mt-4 flex flex-1 flex-col justify-between">
              <div className="relative h-[132px]">
                {[
                  { label: '150%', top: '0%', dashed: false },
                  { label: '100%', top: '50%', dashed: true },
                  { label: '50%', top: '100%', dashed: false },
                ].map((line) => (
                  <div
                    key={line.label}
                    style={{ top: line.top }}
                    className="absolute left-0 right-0 flex -translate-y-1/2 items-center gap-2.5"
                  >
                    <span className="w-10 shrink-0 text-right font-mono text-[10.5px] font-medium text-[#52615A] tabular-nums">
                      {line.label}
                    </span>
                    <div
                      className={`h-px flex-1 ${
                        line.dashed
                          ? 'border-t border-dashed border-[#1E2B25]'
                          : 'border-t border-[#ECEFED]'
                      }`}
                    />
                  </div>
                ))}

                <div className="absolute bottom-0 left-12 right-2 top-0 flex items-end justify-around">
                  {RESOLUTION_BARS.map((bar, idx) => {
                    const pctHeight = Math.min(Math.max(((bar.valuePct - 50) / 100) * 100, 12), 98);
                    const isActive = activeResIdx === idx;
                    return (
                      <button
                        key={bar.label}
                        type="button"
                        onMouseEnter={() => setActiveResIdx(idx)}
                        onMouseLeave={() => setActiveResIdx(null)}
                        onClick={() =>
                          setActiveResIdx((prev) => (prev === idx ? null : idx))
                        }
                        onFocus={() => setActiveResIdx(idx)}
                        onBlur={() => setActiveResIdx(null)}
                        aria-label={`${bar.label}: ${bar.valuePct}% of SLA target (${bar.avgLabel})`}
                        className="relative flex h-full w-12 items-end justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#118253]"
                      >
                        <span
                          style={{ height: `${pctHeight}%` }}
                          className={`block w-3 rounded-t-full transition-colors duration-150 ${
                            isActive ? 'bg-[#0C6842]' : 'bg-[#3CBD6E]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5 flex justify-around pl-12 pr-2">
                {RESOLUTION_BARS.map((bar) => (
                  <span
                    key={bar.label}
                    className="w-16 text-center text-[11px] leading-tight text-[#5C6B64]"
                  >
                    {bar.label}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Risk Exposure Trend */}
          <section className={`flex flex-col md:col-span-7 ${CARD_CLASS}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                  Risk Exposure Trend
                </h3>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  {exposureRange === 'Yearly'
                    ? 'Monthly weighted exposure index (Jan–Dec).'
                    : 'Weekly weighted exposure index (W1–W12).'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveBarIdx(null);
                  setExposureRange((prev) =>
                    prev === 'Yearly' ? 'Quarterly' : 'Yearly',
                  );
                }}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5EAE7] bg-[#F7F9F8] px-2.5 py-1 text-[11.5px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                {exposureRange}
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-3 text-[#52615A]">
                {(['High', 'Medium', 'Low'] as const).map((lvl) => (
                  <span key={lvl} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: LEVEL_COLORS[lvl] }}
                      aria-hidden="true"
                    />
                    {lvl}
                  </span>
                ))}
              </div>
              {activeBarIdx !== null ? (
                <span className="font-mono text-[11px] font-semibold text-[#118253] tabular-nums">
                  {exposureSeries[activeBarIdx].label}: {exposureSeries[activeBarIdx].value} ({exposureSeries[activeBarIdx].level})
                </span>
              ) : (
                <span className="text-[11px] text-[#788780]">
                  Tap or hover a bar
                </span>
              )}
            </div>

            <div className="relative mt-2.5 w-full overflow-x-auto pb-0.5">
              <div className="min-w-[340px]">
                <div className="flex h-[132px] items-end gap-1.5">
                  <div className="flex h-full w-7 shrink-0 flex-col justify-between pb-0.5 text-right font-mono text-[10.5px] text-[#788780] tabular-nums">
                    <span>35</span>
                    <span>24</span>
                    <span>12</span>
                    <span>0</span>
                  </div>

                  <div className="relative flex h-full flex-1 items-end justify-between gap-1.5 pl-1">
                    {exposureSeries.map((bar, idx) => {
                      const hPct = Math.round((bar.value / 36) * 100);
                      const isActive = activeBarIdx === idx;
                      return (
                        <div
                          key={bar.label}
                          className="relative flex h-full flex-1 flex-col items-center justify-end"
                          onMouseEnter={() => setActiveBarIdx(idx)}
                          onMouseLeave={() => setActiveBarIdx(null)}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setActiveBarIdx((prev) => (prev === idx ? null : idx))
                            }
                            onFocus={() => setActiveBarIdx(idx)}
                            onBlur={() => setActiveBarIdx(null)}
                            aria-label={`${bar.label}: ${bar.value} exposure index (${bar.level})`}
                            style={{
                              height: `${hPct}%`,
                              backgroundColor: LEVEL_COLORS[bar.level],
                            }}
                            className={`w-full max-w-[24px] rounded-t-md transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] ${
                              activeBarIdx !== null && !isActive
                                ? 'opacity-45'
                                : 'opacity-100'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-1.5 flex justify-between gap-1.5 pl-8">
                  {exposureSeries.map((bar) => (
                    <span
                      key={bar.label}
                      className="flex-1 text-center font-mono text-[10px] text-[#788780]"
                    >
                      {bar.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Control Activity Heat Map */}
        <section className={CARD_CLASS}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                  Control Activity Heat Map
                </h3>
                {activeHeatCell && (
                  <span className="rounded-md bg-[#ECF7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0C6842] tabular-nums">
                    {activeHeatCell.month} · Slot {activeHeatCell.day}: {activeHeatCell.count} checks
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                Simulated {heatmapYear} control attestation frequency (3 check-in windows/month, Mon–Fri).
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveHeatCell(null);
                setHeatmapYear((prev) => (prev === 2026 ? 2025 : 2026));
              }}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5EAE7] bg-[#F7F9F8] px-2.5 py-1 text-[11.5px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] focus-visible:outline-2 focus-visible:outline-[#118253]"
            >
              {heatmapYear}
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>

          <p className="mt-1.5 text-[11px] text-[#788780] md:hidden">
            Scroll horizontally to view all 12 months →
          </p>

          <div className="mt-2.5 overflow-x-auto pb-0.5">
            <div className="min-w-[600px]">
              <div className="mb-1.5 grid grid-cols-12 pl-6 text-[11px] font-medium text-[#6C7B74]">
                {HEATMAP_MONTHS.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>

              <div className="flex gap-1.5">
                <div className="flex w-4 shrink-0 flex-col justify-between py-0.5 font-mono text-[10px] text-[#788780]">
                  <span>M</span>
                  <span>W</span>
                  <span>F</span>
                </div>

                <div className="grid flex-1 grid-rows-5 gap-1">
                  {heatmapMatrix.map((row, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-[repeat(36,minmax(0,1fr))] gap-1">
                      {row.map((level, cIdx) => {
                        const month = HEATMAP_MONTHS[Math.floor(cIdx / 3)];
                        const count = level === 0 ? 0 : level * 4 + ((cIdx + rIdx) % 3);
                        return (
                          <button
                            key={`${rIdx}-${cIdx}`}
                            type="button"
                            onMouseEnter={() =>
                              setActiveHeatCell({ month, day: cIdx + 1, count })
                            }
                            onMouseLeave={() => setActiveHeatCell(null)}
                            onClick={() =>
                              setActiveHeatCell({ month, day: cIdx + 1, count })
                            }
                            onFocus={() =>
                              setActiveHeatCell({ month, day: cIdx + 1, count })
                            }
                            onBlur={() => setActiveHeatCell(null)}
                            aria-label={`${month} slot ${cIdx + 1}: ${count} control checks`}
                            style={{ backgroundColor: HEAT_COLORS[level] }}
                            className="h-3 w-full rounded-[3px] transition-transform duration-100 hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#118253]"
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6C7B74]">
            <span>Tap or hover any cell to inspect attestation count</span>
            <div className="flex items-center gap-1.5">
              <span>Less</span>
              {HEAT_COLORS.map((color, i) => (
                <span
                  key={color}
                  style={{ backgroundColor: color }}
                  className="h-3 w-3 rounded-[3px]"
                  aria-label={`Intensity level ${i}`}
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Administration Quick Actions, Team Overview & Recent Activity */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-12">
        <section className={`min-w-0 xl:col-span-4 ${CARD_CLASS}`}>
          <div className="border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Quick Actions
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6C7B74]">
              Administration and reporting shortcuts.
            </p>
          </div>
          <div className="mt-3 space-y-2">
            {roleConfig.quickActions.map((action) => {
              const isPrimary = action.variant === 'primary';
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => {
                    if (action.targetView) onNavigate(action.targetView);
                  }}
                  className={`group flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 active:scale-[0.995] focus-visible:outline-2 focus-visible:outline-[#118253] ${
                    isPrimary
                      ? 'border-[#118253] bg-[#118253] text-white hover:bg-[#0C6842] hover:shadow-[0_4px_12px_-4px_rgba(17,130,83,0.4)]'
                      : 'border-[#E5EAE7] bg-[#FAFBFB] text-[#141F1A] hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:shadow-[0_4px_12px_-8px_rgba(17,130,83,0.22)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold">
                      {action.label}
                    </p>
                    <p
                      className={`mt-0.5 truncate text-[11.5px] ${
                        isPrimary ? 'text-[#D6F3E2]' : 'text-[#65756E]'
                      }`}
                    >
                      {action.description}
                    </p>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                      isPrimary ? 'text-white' : 'text-[#118253]'
                    }`}
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </section>

        <section className={`min-w-0 xl:col-span-4 ${CARD_CLASS}`}>
          <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              {roleConfig.primaryListTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('team-management')}
              className="rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-[#118253] hover:underline focus-visible:outline-2 focus-visible:outline-[#118253]"
            >
              Manage
            </button>
          </div>
          {(() => {
            const liveTeamItems =
              teamMembers && roleConfig.id === 'admin'
                ? teamMembers
                    .filter((m) => m.status === 'Active')
                    .slice(0, 4)
                    .map((m) => {
                      const count = memberAssignedCounts?.get(m.id) ?? m.assignedItems;
                      const tone =
                        m.role === 'Admin'
                          ? ('success' as const)
                          : m.role === 'Project Manager'
                          ? ('indigo' as const)
                          : m.role === 'Auditor'
                          ? ('info' as const)
                          : m.role === 'Business User'
                          ? ('warning' as const)
                          : ('neutral' as const);
                      return {
                        id: m.id,
                        code: m.initials,
                        title: m.name,
                        meta: `${m.department} · ${count} ${count === 1 ? 'item' : 'items'}`,
                        status: m.role,
                        tone,
                        targetView: 'team-management' as NavItemId,
                      };
                    })
                : roleConfig.primaryListItems;
            if (liveTeamItems.length === 0) {
              return <CardEmptyState message="No active governance owners to display." />;
            }
            return (
              <ul className="divide-y divide-[#EEF2F0]">
                {liveTeamItems.map((member) => (
                  <li key={member.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(member.targetView)}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-[#118253]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DCF2E5] text-[10.5px] font-bold text-[#0C6842]"
                          aria-hidden="true"
                        >
                          {member.code}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#141F1A]">
                            {member.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[#65756E]">
                            {member.meta}
                          </p>
                        </div>
                      </div>
                      <StatusBadge label={member.status} tone={member.tone} />
                    </button>
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>

        <section className={`min-w-0 md:col-span-2 xl:col-span-4 ${CARD_CLASS}`}>
          <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              {roleConfig.recentActivityTitle}
            </h2>
          </div>
          {roleConfig.recentActivity.length === 0 ? (
            <CardEmptyState message="No recent governance activity logged." />
          ) : (
            <ul className="divide-y divide-[#EEF2F0]">
              {roleConfig.recentActivity.map((act) => (
                <li key={act.id}>
                  {act.targetView ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(act.targetView!)}
                      className="-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-[#118253]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-medium leading-snug text-[#141F1A]">
                          {act.title}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-[#788780] tabular-nums">
                          {act.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#65756E]">{act.meta}</p>
                    </button>
                  ) : (
                    <div className="py-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-medium leading-snug text-[#141F1A]">
                          {act.title}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-[#788780] tabular-nums">
                          {act.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#65756E]">{act.meta}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Section 5: Organization Overview programs strip */}
      <section className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
          <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
            {roleConfig.secondaryListTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-[#118253] hover:underline focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            View all projects
          </button>
        </div>
        {roleConfig.secondaryListItems.length === 0 ? (
          <CardEmptyState message="No active compliance programs found." />
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {roleConfig.secondaryListItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.targetView)}
                className="card-interactive flex flex-col justify-between rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3 text-left hover:bg-[#F5FAF7] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                    {item.code}
                  </span>
                  <StatusBadge label={item.status} tone={item.tone} />
                </div>
                <p className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#141F1A]">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[11.5px] text-[#65756E]">{item.meta}</p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
