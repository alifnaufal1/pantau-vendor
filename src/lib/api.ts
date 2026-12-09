import { getFreshIdToken } from './firebase';
import type {
  BootstrapData,
  Category,
  HistoryData,
  Project,
  Quote,
  QuoteStatus,
  Vendor,
} from '../types/procurement';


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

interface FileAttachmentPayload {
  fileName: string;
  contentBase64: string;
}

async function encodeFileAttachment(file: File): Promise<FileAttachmentPayload> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return {
    fileName: file.name,
    contentBase64: btoa(binary),
  };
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
    body: JSON.stringify({ action, payload: { ...payload, _clientVersion: 2 } }),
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
  verifyAndBootstrap: (forceRefresh = false) =>
    callGas<BootstrapData>('verifyAndBootstrap', forceRefresh ? { forceRefresh: true } : {}),

  getHistoryData: () => callGas<HistoryData>('getHistoryData'),

  addCategory: (name: string) =>
    callGas<{ category: Category }>('addCategory', { name }),

  deleteCategory: (id: string) =>
    callGas<{ id: string }>('deleteCategory', { id }),

  addProject: async (input: { name: string; comparisonSheetUrl: string; attachment?: File }) => {
    const { attachment, ...payload } = input;
    return callGas<{ project: Project }>('addProject', {
      ...payload,
      ...(attachment ? { attachment: await encodeFileAttachment(attachment) } : {}),
    });
  },

  updateProject: async (input: {
    id: string;
    name: string;
    comparisonSheetUrl: string;
    attachment?: File;
  }) => {
    const { attachment, ...payload } = input;
    return callGas<{ project: Pick<Project, 'id' | 'comparisonSheetUrl'> }>('updateProject', {
      ...payload,
      ...(attachment ? { attachment: await encodeFileAttachment(attachment) } : {}),
    });
  },

  addVendor: (input: {
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => callGas<{ vendor: Vendor }>('addVendor', input),

  updateVendor: (input: {
    id: string;
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => callGas<{ id: string }>('updateVendor', input),

  deleteVendor: (id: string) =>
    callGas<{ id: string }>('deleteVendor', { id }),

  addQuote: async (input: {
    vendorId: string;
    projectId: string;
    categoryId?: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
    attachment?: File;
  }) => {
    const { attachment, ...payload } = input;
    return callGas<{ quote: Quote }>('addQuote', {
      ...payload,
      ...(attachment ? { attachment: await encodeFileAttachment(attachment) } : {}),
    });
  },

  updateQuote: async (input: {
    id: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
    attachment?: File;
  }) => {
    const { attachment, ...payload } = input;
    return callGas<{
      quote: Pick<Quote, 'id' | 'amount' | 'status' | 'notes' | 'originalQuoteUrl'>;
    }>('updateQuote', {
      ...payload,
      ...(attachment ? { attachment: await encodeFileAttachment(attachment) } : {}),
    });
  },

  deleteQuote: (id: string) =>
    callGas<{ id: string }>('deleteQuote', { id }),

  approveQuote: (quoteId: string) =>
    callGas<{
      quoteId: string;
      projectId: string;
      categoryId: string;
      approvedAt: string;
      approvedBy: string;
    }>('approveQuote', { quoteId }),

  cancelApproval: (projectId: string, categoryId: string) =>
    callGas<{ projectId: string; categoryId: string }>('cancelApproval', { projectId, categoryId }),

  archivePackage: (projectId: string, categoryId: string) =>
    callGas<{
      projectId: string;
      categoryId: string;
      archivedAt: string;
      archivedBy: string;
    }>('archivePackage', { projectId, categoryId }),

  archiveVendorQuote: (quoteId: string) =>
    callGas<{ quote: Quote }>('archiveVendorQuote', { quoteId }),

  unarchiveVendorQuote: (quoteId: string) =>
    callGas<{ quote: Quote }>('unarchiveVendorQuote', { quoteId }),

  unarchivePackage: (projectId: string, categoryId: string) =>
    callGas<{ projectId: string; categoryId: string }>('unarchivePackage', { projectId, categoryId }),

  archiveProject: (projectId: string) =>
    callGas<{
      projectId: string;
      archivedAt: string | null;
      archivedBy: string | null;
    }>('archiveProject', { projectId }),

  unarchiveProject: (projectId: string) =>
    callGas<{
      projectId: string;
      archivedAt: string | null;
      archivedBy: string | null;
    }>('unarchiveProject', { projectId }),
};
