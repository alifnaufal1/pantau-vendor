import { getFreshIdToken } from './firebase';
import type { BootstrapData, Category, Project, Quote, QuoteStatus, Vendor } from '../types/procurement';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

interface GasEnvelope<T> {
  ok: boolean;
  code?: string;
  message?: string;
  data?: T;
}

async function callGas<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const token = await getFreshIdToken();
  if (!token) {
    throw new ApiError('Sesi Google Anda belum aktif. Silakan masuk kembali.', 'UNAUTHORIZED', 401);
  }

  const res = await fetch('/api/gas', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, payload }),
  });

  const json = (await res.json().catch(() => ({}))) as GasEnvelope<T>;

  if (!res.ok || !json.ok) {
    throw new ApiError(
      json.message || 'Terjadi kendala saat memproses data.',
      json.code || 'REQUEST_FAILED',
      res.status,
    );
  }

  return json.data as T;
}

export const procurementApi = {
  verifyAndBootstrap: () => callGas<BootstrapData>('verifyAndBootstrap'),

  addCategory: (name: string) =>
    callGas<{ category: Category; bootstrap: BootstrapData }>('addCategory', { name }),

  deleteCategory: (id: string) =>
    callGas<{ bootstrap: BootstrapData }>('deleteCategory', { id }),

  addProject: (input: { name: string; comparisonSheetUrl: string }) =>
    callGas<{ project: Project; bootstrap: BootstrapData }>('addProject', input),

  updateProject: (input: { id: string; name: string; comparisonSheetUrl: string }) =>
    callGas<{ bootstrap: BootstrapData }>('updateProject', input),

  addVendor: (input: {
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => callGas<{ vendor: Vendor; bootstrap: BootstrapData }>('addVendor', input),

  updateVendor: (input: {
    id: string;
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => callGas<{ bootstrap: BootstrapData }>('updateVendor', input),

  deleteVendor: (id: string) =>
    callGas<{ bootstrap: BootstrapData }>('deleteVendor', { id }),

  addQuote: (input: {
    vendorId: string;
    projectId: string;
    categoryId?: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
  }) => callGas<{ quote: Quote; bootstrap: BootstrapData }>('addQuote', input),

  updateQuote: (input: {
    id: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
  }) => callGas<{ bootstrap: BootstrapData }>('updateQuote', input),

  deleteQuote: (id: string) =>
    callGas<{ bootstrap: BootstrapData }>('deleteQuote', { id }),

  approveQuote: (quoteId: string) =>
    callGas<{ bootstrap: BootstrapData }>('approveQuote', { quoteId }),

  cancelApproval: (projectId: string, categoryId: string) =>
    callGas<{ bootstrap: BootstrapData }>('cancelApproval', { projectId, categoryId }),

  archivePackage: (projectId: string, categoryId: string) =>
    callGas<{ bootstrap: BootstrapData }>('archivePackage', { projectId, categoryId }),

  unarchivePackage: (projectId: string, categoryId: string) =>
    callGas<{ bootstrap: BootstrapData }>('unarchivePackage', { projectId, categoryId }),
};
