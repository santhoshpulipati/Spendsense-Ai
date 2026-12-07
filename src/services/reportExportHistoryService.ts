import type { Unsubscribe } from 'firebase/firestore';
import type {
  ReportExportFormat,
  ReportExportRecord,
  ReportExportRecordInput,
  ReportExportStatus,
  ReportPeriodType,
  ReportTypeFilter,
} from '../types/finance';
import {
  FIRESTORE_PATHS,
  createFirestoreDoc,
  deleteFirestoreDoc,
  extractIsoTimestamp,
  generateSafeDocId,
  subscribeOwnerCollection,
} from './firebaseService';

const VALID_REPORT_TYPES: ReportPeriodType[] = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'custom',
];

const VALID_FORMATS: ReportExportFormat[] = ['pdf', 'xlsx', 'csv', 'email'];
const VALID_TYPE_FILTERS: ReportTypeFilter[] = ['all', 'income', 'expense'];
const VALID_STATUSES: ReportExportStatus[] = ['completed', 'emailed', 'failed'];

function sanitizeBoundedNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(clamped * 100) / 100;
}

function sanitizeIsoDate(raw: string): string {
  if (/^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(raw)) {
    return raw;
  }
  return new Date().toISOString().slice(0, 10);
}

export function subscribeToReportExports(
  userId: string,
  onData: (items: ReportExportRecord[]) => void,
  onError: (err: Error) => void,
  maxCount = 25
): Unsubscribe {
  return subscribeOwnerCollection<ReportExportRecord>(
    FIRESTORE_PATHS.reportExports(userId),
    userId,
    maxCount,
    (id, data) => ({
      id,
      userId: String(data.userId),
      reportType: VALID_REPORT_TYPES.includes(data.reportType as ReportPeriodType)
        ? (data.reportType as ReportPeriodType)
        : 'monthly',
      format: VALID_FORMATS.includes(data.format as ReportExportFormat)
        ? (data.format as ReportExportFormat)
        : 'pdf',
      periodLabel: String(data.periodLabel ?? 'Financial Report'),
      startDate: sanitizeIsoDate(String(data.startDate ?? '')),
      endDate: sanitizeIsoDate(String(data.endDate ?? '')),
      typeFilter: VALID_TYPE_FILTERS.includes(data.typeFilter as ReportTypeFilter)
        ? (data.typeFilter as ReportTypeFilter)
        : 'all',
      categoryFilterSummary: String(data.categoryFilterSummary ?? 'All categories'),
      transactionCount: Number(data.transactionCount ?? 0),
      totalIncome: Number(data.totalIncome ?? 0),
      totalExpenses: Number(data.totalExpenses ?? 0),
      netBalance: Number(data.netBalance ?? 0),
      fileName: String(data.fileName ?? 'spendsense-report'),
      status: VALID_STATUSES.includes(data.status as ReportExportStatus)
        ? (data.status as ReportExportStatus)
        : 'completed',
      createdAt: extractIsoTimestamp(data.createdAt) ?? new Date().toISOString(),
    }),
    onData,
    onError,
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export async function createReportExportDoc(
  userId: string,
  input: ReportExportRecordInput
): Promise<string> {
  const docId = generateSafeDocId('repexp');

  const safeReportType: ReportPeriodType = VALID_REPORT_TYPES.includes(input.reportType)
    ? input.reportType
    : 'monthly';
  const safeFormat: ReportExportFormat = VALID_FORMATS.includes(input.format)
    ? input.format
    : 'pdf';
  const safeTypeFilter: ReportTypeFilter = VALID_TYPE_FILTERS.includes(input.typeFilter)
    ? input.typeFilter
    : 'all';
  const safeStatus: ReportExportStatus = VALID_STATUSES.includes(input.status)
    ? input.status
    : 'completed';

  const safePeriodLabel =
    input.periodLabel.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) || 'Financial Report';
  const safeCategorySummary =
    input.categoryFilterSummary.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) ||
    'All categories';
  const safeFileName =
    input.fileName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140) || 'spendsense-report';

  const payload = {
    userId,
    reportType: safeReportType,
    format: safeFormat,
    periodLabel: safePeriodLabel,
    startDate: sanitizeIsoDate(input.startDate),
    endDate: sanitizeIsoDate(input.endDate),
    typeFilter: safeTypeFilter,
    categoryFilterSummary: safeCategorySummary,
    transactionCount: Math.max(0, Math.min(100000, Math.floor(input.transactionCount || 0))),
    totalIncome: sanitizeBoundedNumber(input.totalIncome, 0, 1_000_000_000),
    totalExpenses: sanitizeBoundedNumber(input.totalExpenses, 0, 1_000_000_000),
    netBalance: sanitizeBoundedNumber(input.netBalance, -1_000_000_000, 1_000_000_000),
    fileName: safeFileName,
    status: safeStatus,
  };

  await createFirestoreDoc(FIRESTORE_PATHS.reportExportDoc(userId, docId), payload);
  return docId;
}

export async function deleteReportExportDoc(userId: string, exportId: string): Promise<void> {
  await deleteFirestoreDoc(FIRESTORE_PATHS.reportExportDoc(userId, exportId));
}
