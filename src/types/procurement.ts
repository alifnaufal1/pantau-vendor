export type UserRole = 'requester' | 'approver';

export interface UserProfile {
  email: string;
  name: string;
  role: UserRole;
}

export interface Category {
  id: string;
  name: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  comparisonSheetUrl: string;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
  archivedBy: string | null;
}

export interface Vendor {
  id: string;
  name: string;
  categoryId: string;
  pic: string;
  description: string;
  chatContact: string;
  createdAt: string;
  createdBy: string;
}

export type QuoteStatus = 'waiting' | 'submitted' | 'negotiating' | 'approved' | 'rejected';

export interface Quote {
  id: string;
  projectId: string;
  vendorId: string;
  categoryId: string;
  amount: number | null;
  status: QuoteStatus;
  notes: string;
  originalQuoteUrl: string;
  approvedAt: string | null;
  approvedBy: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
  vendorArchivedAt: string | null;
  vendorArchivedBy: string | null;
  createdAt: string;
  createdBy: string;
}

export interface BootstrapData {
  userProfile: UserProfile;
  categories: Category[];
  projects: Project[];
  vendors: Vendor[];
  quotes: Quote[];
  archivedProjectCount?: number;
  archivedPackageProjectIds?: string[];
  vendorHistorySummaries?: VendorHistorySummary[];
}

export interface VendorHistorySummary {
  vendorId: string;
  approvedProjectIds: string[];
  archivedUnchosenCount: number;
}

export interface HistoryData {
  projects: Project[];
  quotes: Quote[];
}

export type ActiveTab = 'projects' | 'vendors' | 'history';

export type DrawerState =
  | { type: 'closed' }
  | { type: 'category' }
  | { type: 'project'; project?: Project }
  | { type: 'vendor'; vendor?: Vendor }
  | { type: 'quote'; quote?: Quote; defaultProjectId?: string };

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'danger' | 'accent';
  onConfirm: () => Promise<void>;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}
