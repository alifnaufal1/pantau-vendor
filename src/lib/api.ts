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

  addProject: async (input: { name: string; comparisonSheetUrl: string; attachment?: File }) => {
    const { attachment, ...payload } = input;
    return callGas<{ project: Project; bootstrap: BootstrapData }>('addProject', {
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
    return callGas<{ bootstrap: BootstrapData }>('updateProject', {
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
    return callGas<{ quote: Quote; bootstrap: BootstrapData }>('addQuote', {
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
    return callGas<{ bootstrap: BootstrapData }>('updateQuote', {
      ...payload,
      ...(attachment ? { attachment: await encodeFileAttachment(attachment) } : {}),
    });
  },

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

  archiveProject: (projectId: string) =>
    callGas<{ bootstrap: BootstrapData }>('archiveProject', { projectId }),

  unarchiveProject: (projectId: string) =>
    callGas<{ bootstrap: BootstrapData }>('unarchiveProject', { projectId }),
};
