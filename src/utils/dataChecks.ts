export const MAX_DEMO_CSV_BYTES = 5 * 1024 * 1024; // 5 MB client-side prototype cap

/**
 * Aligned with the 6 AP / access check concepts documented in
 * openGRC – Frontend Architecture v2.4.2 §6.6.
 *
 * IMPORTANT: These remain client-side demo previews (`isPlaceholderSpec: true`).
 * Exact production rules, CSV schemas, vendor/HRIS data joins, and approval-limit
 * thresholds are backend-owned and pending Ravi's confirmation.
 */
export type DataCheckId =
  | 'duplicate_payments'
  | 'missing_vendors'
  | 'same_person_entered_approved'
  | 'paid_before_approved'
  | 'split_purchases'
  | 'leavers_with_active_access';

export type DataCheckStatus = 'pass' | 'warning' | 'error' | 'skipped';

export type FlaggedSeverity = 'error' | 'warning';

export interface ParsedCsvData {
  headers: string[];
  rows: string[][];
  error?: string;
}

/**
 * Flexible client-side column mapping for previewing uploaded CSVs.
 * These fields are NOT a finalized production CSV contract.
 */
export interface DataCheckColumnMapping {
  recordId: string;
  vendor: string;
  invoiceNumber: string;
  amount: string;
  paymentDate: string;
  approvalDate: string;
  enteredBy: string;
  approvedBy: string;
  vendorListStatus: string;
  accessStatus: string;
  terminationDate: string;
}

export interface DataCheckFlaggedRow {
  flagKey: string;
  checkId: DataCheckId;
  checkLabel: string;
  rowNumber: number; // 1-based data row index (matches CSV row offset + 1 header)
  recordId: string;
  column: string;
  value: string;
  severity: FlaggedSeverity;
  reason: string;
  rawRow: Record<string, string>;
}

export interface DataCheckRuleSummary {
  id: DataCheckId;
  label: string;
  description: string;
  status: DataCheckStatus;
  checkedCount: number;
  flaggedCount: number;
  columnNote: string;
  isPlaceholderSpec: true;
}

export interface DataCheckRunResult {
  totalRows: number;
  rules: DataCheckRuleSummary[];
  flaggedRows: DataCheckFlaggedRow[];
  passedRulesCount: number;
  warningRulesCount: number;
  errorRulesCount: number;
  skippedRulesCount: number;
  ranAtIso: string;
}

export const SAMPLE_DEMO_CSV_FILENAME = 'demo-q4-ap-access-extract.csv';

/**
 * Clearly synthetic AP & access dataset for one-click prototype preview.
 * Illustrates all 6 check concepts from Frontend Architecture v2.4.2 §6.6:
 * - Duplicate Payments (same vendor + invoice #, and same vendor + amount within 7 days)
 * - Missing Vendors (demo vendor-list flag absent/missing)
 * - Same Person Entered and Approved (matching preparer/approver names)
 * - Paid Before Approved (payment date earlier than approval date)
 * - Split Purchases (same vendor + day, individually below demo limit, collectively above)
 * - Leavers with Active Access (departure date present while access remains active)
 */
export const SAMPLE_DEMO_CSV_TEXT = [
  'record_id,vendor,invoice_number,amount,payment_date,approval_date,entered_by,approved_by,vendor_list_status,access_status,termination_date',
  'PAY-1001,Acme Cloud Hosting,INV-2026-104,4500.00,2026-12-02,2026-12-01,Nadia Okafor,Elena Vance,Listed,Active,',
  'PAY-1002,Acme Cloud Hosting,INV-2026-104,4500.00,2026-12-03,2026-12-01,Nadia Okafor,Elena Vance,Listed,Active,',
  'PAY-1003,Acme Cloud Hosting,INV-2026-119,4500.00,2026-12-06,2026-12-05,Thomas Alvarez,Elena Vance,Listed,Active,',
  'PAY-1004,ShadowTech Advisory,INV-2026-207,3200.00,2026-12-04,2026-12-03,David Park,Hannah Lindqvist,Missing,Active,',
  'PAY-1005,Helios Security Labs,INV-2026-311,2850.00,2026-12-07,2026-12-06,Marcus Chen,Marcus Chen,Listed,Active,',
  'PAY-1006,Meridian Legal LLP,INV-2026-402,5100.00,2026-12-05,2026-12-09,Priya Nair,Hannah Lindqvist,Listed,Active,',
  'PAY-1007,Northstar Office Supply,INV-2026-501,6200.00,2026-12-11,2026-12-10,Sofia Morales,David Park,Listed,Active,',
  'PAY-1008,Northstar Office Supply,INV-2026-502,5800.00,2026-12-11,2026-12-10,Sofia Morales,David Park,Listed,Active,',
  'PAY-1009,Vanguard Analytics,INV-2026-615,1900.00,2026-12-14,2026-12-12,Jordan Patel,Elena Vance,Listed,Active,2026-11-30',
  'PAY-1010,Beacon Data Systems,INV-2026-708,3400.00,2026-12-15,2026-12-14,Thomas Alvarez,Elena Vance,Listed,Active,',
  'PAY-1011,Harbor Payroll Services,INV-2026-812,2750.00,2026-12-18,2026-12-16,Priya Nair,David Park,Listed,Revoked,2026-11-15',
  'PAY-1012,Summit Compliance Group,INV-2026-903,4100.00,2026-12-20,2026-12-18,Nadia Okafor,Hannah Lindqvist,Listed,Active,',
].join('\n');

export const TEMPLATE_DEMO_CSV_TEXT = [
  'record_id,vendor,invoice_number,amount,payment_date,approval_date,entered_by,approved_by,vendor_list_status,access_status,termination_date',
  'PAY-001,Example Vendor Inc,INV-001,1500.00,2026-12-15,2026-12-14,Alex Example,Jordan Reviewer,Listed,Active,',
].join('\n');

export function createEmptyColumnMapping(): DataCheckColumnMapping {
  return {
    recordId: '',
    vendor: '',
    invoiceNumber: '',
    amount: '',
    paymentDate: '',
    approvalDate: '',
    enteredBy: '',
    approvedBy: '',
    vendorListStatus: '',
    accessStatus: '',
    terminationDate: '',
  };
}

/**
 * RFC-4180-compatible client-side CSV parser supporting quoted fields,
 * escaped double quotes (`""`), commas inside quotes, and CRLF/LF newlines.
 */
export function parseCsvText(rawText: string): ParsedCsvData {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) {
    return {
      headers: [],
      rows: [],
      error: 'The selected CSV file is empty.',
    };
  }

  const parsedRows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      parsedRows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      parsedRows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return {
      headers: [],
      rows: [],
      error: 'Malformed CSV: unclosed double quote detected.',
    };
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    parsedRows.push(row);
  }

  const nonEmptyRows = parsedRows.filter((r) => r.some((v) => v.length > 0));
  if (nonEmptyRows.length === 0) {
    return {
      headers: [],
      rows: [],
      error: 'The selected CSV file contains no readable rows.',
    };
  }

  const headers = nonEmptyRows[0].map((h, idx) => h || `column_${idx + 1}`);
  if (headers.length < 2) {
    return {
      headers,
      rows: [],
      error:
        'Expected at least 2 comma-separated columns. Confirm the file uses comma delimiters.',
    };
  }

  const dataRows = nonEmptyRows.slice(1).map((r) => {
    const normalized = new Array<string>(headers.length);
    for (let i = 0; i < headers.length; i++) {
      normalized[i] = r[i] ?? '';
    }
    return normalized;
  });

  if (dataRows.length === 0) {
    return {
      headers,
      rows: [],
      error: 'The CSV file has column headers but no data rows to check.',
    };
  }

  return { headers, rows: dataRows };
}

export function inferColumnMapping(headers: string[]): DataCheckColumnMapping {
  const find = (patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const match = headers.find((h) => pat.test(h.toLowerCase()));
      if (match) return match;
    }
    return '';
  };

  return {
    recordId: find([/record.?id/, /payment.?id/, /^id$/, /entry.?id/, /ref/, /code/]),
    vendor: find([/^vendor$/, /vendor.?name/, /supplier/, /payee/]),
    invoiceNumber: find([/invoice.?no/, /invoice.?num/, /invoice.?id/, /invoice/, /inv.?num/]),
    amount: find([/amount/, /total/, /value/, /price/, /payment.?amt/]),
    paymentDate: find([/payment.?date/, /paid.?date/, /order.?date/, /txn.?date/, /^date$/]),
    approvalDate: find([/approval.?date/, /approved.?date/, /approved.?on/]),
    enteredBy: find([/entered.?by/, /created.?by/, /preparer/, /initiator/, /submitted.?by/]),
    approvedBy: find([/approved.?by/, /approver/, /authorized.?by/]),
    vendorListStatus: find([/vendor.?list/, /vendor.?status/, /vendor.?master/, /in.?master/]),
    accessStatus: find([/access.?status/, /account.?status/, /user.?status/]),
    terminationDate: find([/termination.?date/, /leave.?date/, /departure.?date/, /end.?date/, /leaver/]),
  };
}

function parseDateToUtcMs(value: string): number | null {
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const ms = Date.UTC(y, m - 1, d);
    const dt = new Date(ms);
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return ms;
    }
    return null;
  }
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const ms = Date.UTC(y, m - 1, d);
    const dt = new Date(ms);
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return ms;
    }
    return null;
  }
  return null;
}

function parseAmountValue(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Generates simulated client-side demo previews for the 6 AP / access check
 * concepts documented in openGRC – Frontend Architecture v2.4.2 §6.6.
 *
 * NOT production validation logic: real execution, vendor/HRIS joins,
 * approval limits, date/currency normalization, and CSV column contracts
 * are backend-owned in Django 5.2 and pending Ravi's confirmation.
 */
export function runPrototypeDataChecks(
  data: ParsedCsvData,
  mapping: DataCheckColumnMapping,
  demoApprovalLimit: number,
): DataCheckRunResult {
  const headerIdx = new Map<string, number>();
  data.headers.forEach((h, i) => headerIdx.set(h, i));

  const getCell = (row: string[], header: string): string => {
    if (!header) return '';
    const idx = headerIdx.get(header);
    return idx === undefined ? '' : (row[idx] ?? '').trim();
  };

  const toRowObject = (row: string[]): Record<string, string> => {
    const obj: Record<string, string> = {};
    data.headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  };

  const flaggedRows: DataCheckFlaggedRow[] = [];
  const rules: DataCheckRuleSummary[] = [];

  const getRecordId = (row: string[], rowNum: number) =>
    (mapping.recordId ? getCell(row, mapping.recordId) : '') || `ROW-${rowNum}`;

  // 1. Duplicate Payments (same vendor + invoice #, or same vendor + amount within 7 days)
  let dupPayCount = 0;
  const canCheckDupByInvoice = Boolean(mapping.vendor && mapping.invoiceNumber);
  const canCheckDupByAmountDate = Boolean(
    mapping.vendor && mapping.amount && mapping.paymentDate,
  );
  if (canCheckDupByInvoice || canCheckDupByAmountDate) {
    const seenInv = new Map<string, number>();
    const seenAmtDate = new Map<string, { rowNum: number; dateMs: number; dateLabel: string }[]>();
    const flaggedDupRows = new Set<number>();

    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const vendor = getCell(row, mapping.vendor);
      if (!vendor) return;
      const vendorNorm = vendor.toLowerCase();
      const rawRow = toRowObject(row);
      const recId = getRecordId(row, rowNum);

      if (canCheckDupByInvoice) {
        const inv = getCell(row, mapping.invoiceNumber);
        if (inv) {
          const key = `${vendorNorm}::${inv.toLowerCase()}`;
          const prevRow = seenInv.get(key);
          if (prevRow !== undefined) {
            dupPayCount++;
            flaggedDupRows.add(rowNum);
            flaggedRows.push({
              flagKey: `duplicate_payments-inv-${rowNum}`,
              checkId: 'duplicate_payments',
              checkLabel: 'Duplicate Payments',
              rowNumber: rowNum,
              recordId: recId,
              column: `${mapping.vendor} + ${mapping.invoiceNumber}`,
              value: `${vendor} / ${inv}`,
              severity: 'error',
              reason: `Demo match: same vendor and invoice number "${inv}" as row ${prevRow}.`,
              rawRow,
            });
          } else {
            seenInv.set(key, rowNum);
          }
        }
      }

      if (canCheckDupByAmountDate && !flaggedDupRows.has(rowNum)) {
        const amt = parseAmountValue(getCell(row, mapping.amount));
        const dateStr = getCell(row, mapping.paymentDate);
        const dateMs = parseDateToUtcMs(dateStr);
        if (amt !== null && dateMs !== null) {
          const key = `${vendorNorm}::${amt.toFixed(2)}`;
          const priorEntries = seenAmtDate.get(key) ?? [];
          const match = priorEntries.find(
            (entry) => Math.abs(dateMs - entry.dateMs) <= SEVEN_DAYS_MS,
          );
          if (match) {
            dupPayCount++;
            flaggedRows.push({
              flagKey: `duplicate_payments-amt-${rowNum}`,
              checkId: 'duplicate_payments',
              checkLabel: 'Duplicate Payments',
              rowNumber: rowNum,
              recordId: recId,
              column: `${mapping.vendor} + ${mapping.amount}`,
              value: `${vendor} / ${amt.toFixed(2)}`,
              severity: 'warning',
              reason: `Demo match: same vendor and amount (${amt.toLocaleString('en-US')}) within 7 days of row ${match.rowNum} (${match.dateLabel}).`,
              rawRow,
            });
          }
          priorEntries.push({ rowNum, dateMs, dateLabel: dateStr });
          seenAmtDate.set(key, priorEntries);
        }
      }
    });
  }
  const dupCols = [
    canCheckDupByInvoice ? `${mapping.vendor}, ${mapping.invoiceNumber}` : '',
    canCheckDupByAmountDate
      ? `${mapping.vendor}, ${mapping.amount}, ${mapping.paymentDate}`
      : '',
  ].filter(Boolean);
  rules.push({
    id: 'duplicate_payments',
    label: 'Duplicate Payments',
    description:
      'Same vendor and invoice number, or same vendor and amount within 7 days.',
    status: dupCols.length === 0 ? 'skipped' : dupPayCount > 0 ? 'error' : 'pass',
    checkedCount: dupCols.length > 0 ? data.rows.length : 0,
    flaggedCount: dupPayCount,
    columnNote:
      dupCols.length > 0
        ? 'Demo preview · v2.4.2 §6.6'
        : 'Map Vendor + Invoice # (or Amount + Date).',
    isPlaceholderSpec: true,
  });

  // 2. Missing Vendors (payments to vendors missing from vendor list)
  let missingVendorCount = 0;
  if (mapping.vendor && mapping.vendorListStatus) {
    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const vendor = getCell(row, mapping.vendor) || '(blank vendor)';
      const status = getCell(row, mapping.vendorListStatus);
      const norm = status.toLowerCase();
      if (!status || norm === 'missing' || norm === 'no' || norm === 'unlisted' || norm === 'not found' || norm === 'false') {
        missingVendorCount++;
        flaggedRows.push({
          flagKey: `missing_vendors-${rowNum}`,
          checkId: 'missing_vendors',
          checkLabel: 'Missing Vendors',
          rowNumber: rowNum,
          recordId: getRecordId(row, rowNum),
          column: mapping.vendorListStatus,
          value: status || '(blank)',
          severity: 'error',
          reason: `Demo preview: "${vendor}" is marked "${status || 'blank'}" in the illustrative vendor list status column.`,
          rawRow: toRowObject(row),
        });
      }
    });
  }
  rules.push({
    id: 'missing_vendors',
    label: 'Missing Vendors',
    description: 'Payments to vendors missing from the approved vendor list.',
    status:
      !mapping.vendor || !mapping.vendorListStatus
        ? 'skipped'
        : missingVendorCount > 0
          ? 'error'
          : 'pass',
    checkedCount: mapping.vendor && mapping.vendorListStatus ? data.rows.length : 0,
    flaggedCount: missingVendorCount,
    columnNote:
      mapping.vendor && mapping.vendorListStatus
        ? `Demo column: ${mapping.vendorListStatus}`
        : 'Map Vendor + Vendor List Status.',
    isPlaceholderSpec: true,
  });

  // 3. Same Person Entered and Approved
  let sodCount = 0;
  if (mapping.enteredBy && mapping.approvedBy) {
    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const entered = getCell(row, mapping.enteredBy);
      const approved = getCell(row, mapping.approvedBy);
      if (entered && approved && entered.toLowerCase() === approved.toLowerCase()) {
        sodCount++;
        flaggedRows.push({
          flagKey: `same_person_entered_approved-${rowNum}`,
          checkId: 'same_person_entered_approved',
          checkLabel: 'Same Person Entered and Approved',
          rowNumber: rowNum,
          recordId: getRecordId(row, rowNum),
          column: `${mapping.enteredBy} / ${mapping.approvedBy}`,
          value: entered,
          severity: 'error',
          reason: `Demo preview: "${entered}" appears as both preparer and approver.`,
          rawRow: toRowObject(row),
        });
      }
    });
  }
  rules.push({
    id: 'same_person_entered_approved',
    label: 'Same Person Entered and Approved',
    description: 'Flags invoices where the same person entered and approved the record.',
    status:
      !mapping.enteredBy || !mapping.approvedBy
        ? 'skipped'
        : sodCount > 0
          ? 'error'
          : 'pass',
    checkedCount: mapping.enteredBy && mapping.approvedBy ? data.rows.length : 0,
    flaggedCount: sodCount,
    columnNote:
      mapping.enteredBy && mapping.approvedBy
        ? `${mapping.enteredBy} vs ${mapping.approvedBy}`
        : 'Map Entered By + Approved By.',
    isPlaceholderSpec: true,
  });

  // 4. Paid Before Approved
  let paidBeforeCount = 0;
  if (mapping.paymentDate && mapping.approvalDate) {
    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const paidStr = getCell(row, mapping.paymentDate);
      const appStr = getCell(row, mapping.approvalDate);
      const paidMs = parseDateToUtcMs(paidStr);
      const appMs = parseDateToUtcMs(appStr);
      if (paidMs !== null && appMs !== null && paidMs < appMs) {
        paidBeforeCount++;
        flaggedRows.push({
          flagKey: `paid_before_approved-${rowNum}`,
          checkId: 'paid_before_approved',
          checkLabel: 'Paid Before Approved',
          rowNumber: rowNum,
          recordId: getRecordId(row, rowNum),
          column: `${mapping.paymentDate} vs ${mapping.approvalDate}`,
          value: `${paidStr} < ${appStr}`,
          severity: 'error',
          reason: `Demo preview: payment date (${paidStr}) precedes approval date (${appStr}).`,
          rawRow: toRowObject(row),
        });
      }
    });
  }
  rules.push({
    id: 'paid_before_approved',
    label: 'Paid Before Approved',
    description: 'Flags payments recorded with a payment date earlier than the approval date.',
    status:
      !mapping.paymentDate || !mapping.approvalDate
        ? 'skipped'
        : paidBeforeCount > 0
          ? 'error'
          : 'pass',
    checkedCount: mapping.paymentDate && mapping.approvalDate ? data.rows.length : 0,
    flaggedCount: paidBeforeCount,
    columnNote:
      mapping.paymentDate && mapping.approvalDate
        ? `${mapping.paymentDate} vs ${mapping.approvalDate}`
        : 'Map Payment Date + Approval Date.',
    isPlaceholderSpec: true,
  });

  // 5. Split Purchases (multiple orders to one vendor on same day, each below demo limit, collectively exceeding it)
  const limit =
    Number.isFinite(demoApprovalLimit) && demoApprovalLimit > 0
      ? demoApprovalLimit
      : 10000;
  let splitCount = 0;
  if (mapping.vendor && mapping.amount && mapping.paymentDate) {
    const groups = new Map<
      string,
      { rowNum: number; row: string[]; amt: number; vendor: string; dateStr: string }[]
    >();
    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const vendor = getCell(row, mapping.vendor);
      const dateStr = getCell(row, mapping.paymentDate);
      const amt = parseAmountValue(getCell(row, mapping.amount));
      if (!vendor || !dateStr || amt === null || amt <= 0) return;
      const key = `${vendor.toLowerCase()}::${dateStr}`;
      const list = groups.get(key) ?? [];
      list.push({ rowNum, row, amt, vendor, dateStr });
      groups.set(key, list);
    });

    groups.forEach((entries) => {
      if (entries.length < 2) return;
      const belowLimit = entries.every((e) => e.amt < limit);
      const total = entries.reduce((sum, e) => sum + e.amt, 0);
      if (belowLimit && total > limit) {
        entries.forEach((entry) => {
          splitCount++;
          flaggedRows.push({
            flagKey: `split_purchases-${entry.rowNum}`,
            checkId: 'split_purchases',
            checkLabel: 'Split Purchases',
            rowNumber: entry.rowNum,
            recordId: getRecordId(entry.row, entry.rowNum),
            column: `${mapping.vendor} + ${mapping.amount}`,
            value: `${entry.amt.toLocaleString('en-US')} (sum ${total.toLocaleString('en-US')})`,
            severity: 'warning',
            reason: `Demo preview: ${entries.length} orders to ${entry.vendor} on ${entry.dateStr} are each below demo limit ${limit.toLocaleString('en-US')} but total ${total.toLocaleString('en-US')}.`,
            rawRow: toRowObject(entry.row),
          });
        });
      }
    });
  }
  rules.push({
    id: 'split_purchases',
    label: 'Split Purchases',
    description:
      'Multiple orders to one vendor on the same day, individually below the approval limit but collectively exceeding it.',
    status:
      !mapping.vendor || !mapping.amount || !mapping.paymentDate
        ? 'skipped'
        : splitCount > 0
          ? 'warning'
          : 'pass',
    checkedCount:
      mapping.vendor && mapping.amount && mapping.paymentDate ? data.rows.length : 0,
    flaggedCount: splitCount,
    columnNote:
      mapping.vendor && mapping.amount && mapping.paymentDate
        ? `Demo limit: ${limit.toLocaleString('en-US')} (unconfirmed)`
        : 'Map Vendor + Amount + Date.',
    isPlaceholderSpec: true,
  });

  // 6. Leavers with Active Access
  let leaverCount = 0;
  if (mapping.accessStatus && mapping.terminationDate) {
    data.rows.forEach((row, i) => {
      const rowNum = i + 2;
      const access = getCell(row, mapping.accessStatus);
      const termDate = getCell(row, mapping.terminationDate);
      const accessNorm = access.toLowerCase();
      if (termDate && (accessNorm === 'active' || accessNorm === 'enabled' || accessNorm === 'open')) {
        leaverCount++;
        flaggedRows.push({
          flagKey: `leavers_with_active_access-${rowNum}`,
          checkId: 'leavers_with_active_access',
          checkLabel: 'Leavers with Active Access',
          rowNumber: rowNum,
          recordId: getRecordId(row, rowNum),
          column: `${mapping.accessStatus} / ${mapping.terminationDate}`,
          value: `${access} (left ${termDate})`,
          severity: 'error',
          reason: `Demo preview: departure date (${termDate}) is populated while access status shows "${access}".`,
          rawRow: toRowObject(row),
        });
      }
    });
  }
  rules.push({
    id: 'leavers_with_active_access',
    label: 'Leavers with Active Access',
    description: 'Flags accounts with active access recorded after a user departure date.',
    status:
      !mapping.accessStatus || !mapping.terminationDate
        ? 'skipped'
        : leaverCount > 0
          ? 'error'
          : 'pass',
    checkedCount:
      mapping.accessStatus && mapping.terminationDate ? data.rows.length : 0,
    flaggedCount: leaverCount,
    columnNote:
      mapping.accessStatus && mapping.terminationDate
        ? `${mapping.accessStatus} + ${mapping.terminationDate}`
        : 'Map Access Status + Departure Date.',
    isPlaceholderSpec: true,
  });

  return {
    totalRows: data.rows.length,
    rules,
    flaggedRows,
    passedRulesCount: rules.filter((r) => r.status === 'pass').length,
    warningRulesCount: rules.filter((r) => r.status === 'warning').length,
    errorRulesCount: rules.filter((r) => r.status === 'error').length,
    skippedRulesCount: rules.filter((r) => r.status === 'skipped').length,
    ranAtIso: new Date().toISOString(),
  };
}

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula prefixes
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadTextFile(
  content: string,
  fileName: string,
  mimeType = 'text/csv;charset=utf-8;',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 100);
}

export function downloadFlaggedRowsCsv(
  rows: DataCheckFlaggedRow[],
  fileName = 'opengrc-data-check-findings.csv',
): void {
  const headers = [
    'Row #',
    'Record ID',
    'Check',
    'Severity',
    'Column',
    'Value',
    'Finding Explanation',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  rows.forEach((r) => {
    lines.push(
      [
        r.rowNumber,
        r.recordId,
        r.checkLabel,
        r.severity,
        r.column,
        r.value,
        r.reason,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  });
  downloadTextFile(lines.join('\n'), fileName);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
