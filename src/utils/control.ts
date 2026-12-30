import type {
  ControlEffectiveness,
  ControlFrequency,
  ControlItem,
  ControlType,
} from '../types/grc';
import { RISK_OWNERS } from './risk';

export const CONTROL_DOMAINS: readonly string[] = [
  'Business Continuity',
  'Change Management',
  'Cryptography',
  'Data Governance',
  'Identity & Access',
  'Legal & Compliance',
  'People Security',
  'Privacy & GDPR',
  'Vendor Governance',
] as const;

export const CONTROL_FRAMEWORKS: readonly string[] = [
  'SOC 2',
  'ISO 27001',
  'GDPR',
  'NIST CSF',
  'PCI-DSS',
] as const;

export const CONTROL_FREQUENCIES: readonly ControlFrequency[] = [
  'Continuous',
  'Monthly',
  'Quarterly',
  'Semi-Annual',
  'Annual',
] as const;

export const CONTROL_TYPES: readonly ControlType[] = [
  'Preventive',
  'Detective',
  'Corrective',
] as const;

export const CONTROL_EFFECTIVENESS_OPTIONS: readonly ControlEffectiveness[] = [
  'Effective',
  'Partially Effective',
  'Ineffective',
  'Pending Review',
] as const;

export const CONTROL_OWNERS: readonly string[] = RISK_OWNERS;

export function parseControlFrameworks(frameworks: string): string[] {
  return frameworks
    .split('·')
    .map((fw) => fw.trim())
    .filter(Boolean);
}

export function formatControlFrameworks(frameworks: string[]): string {
  return frameworks.map((fw) => fw.trim()).filter(Boolean).join(' · ');
}

export function filterControlsByScope(
  controls: ControlItem[],
  visibleControlCodes: 'all' | 'by-project' | string[],
  visibleProjectIds: 'all' | string[],
): ControlItem[] {
  if (visibleControlCodes === 'all') return controls;
  if (visibleControlCodes === 'by-project') {
    if (visibleProjectIds === 'all') return controls;
    const allowedProjects = new Set(visibleProjectIds);
    return controls.filter((c) =>
      c.projectIds.some((pid) => allowedProjects.has(pid)),
    );
  }
  const allowedCodes = new Set(visibleControlCodes);
  return controls.filter((c) => allowedCodes.has(c.code));
}
