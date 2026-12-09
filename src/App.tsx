import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  FolderPlus,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';
import { SignInScreen, StatusGateScreen } from './components/AuthGateScreens';
import { ConfirmModal } from './components/ConfirmModal';
import { ProjectQuotesView } from './components/ProjectQuotesView';
import { ApiError, procurementApi } from './lib/api';
import { signInWithGoogle, signOutUser, subscribeToAuth } from './lib/firebase';
import type {
  ActiveTab,
  BootstrapData,
  ConfirmDialogState,
  DrawerState,
  HistoryData,
  ToastMessage,
} from './types/procurement';

const Drawers = lazy(() =>
  import('./components/Drawers').then((module) => ({ default: module.Drawers })),
);
const HistoryArchiveView = lazy(() =>
  import('./components/HistoryArchiveView').then((module) => ({ default: module.HistoryArchiveView })),
);
const VendorsTableView = lazy(() =>
  import('./components/VendorsTableView').then((module) => ({ default: module.VendorsTableView })),
);

type AuthGatePhase =
  | 'initializing'
  | 'signed_out'
  | 'verifying'
  | 'ready'
  | 'unregistered'
  | 'unconfigured';

function assertAttachmentUploaded(file?: File, url?: string) {
  if (file && !url) {
    throw new Error(
      'File belum tersimpan ke Drive. Pastikan Code.gs terbaru sudah dipasang, setupSpreadsheet sudah dijalankan untuk memberi izin Drive, lalu deploy versi baru Apps Script.',
    );
  }
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [gatePhase, setGatePhase] = useState<AuthGatePhase>('initializing');
  const [gateMessage, setGateMessage] = useState<string | undefined>(undefined);
  const [signInLoading, setSignInLoading] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  const [data, setData] = useState<BootstrapData | null>(null);
  const [historyData, setHistoryData] = useState<HistoryData | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const historyRequestVersion = useRef(0);
  const historyRequestInFlight = useRef(false);
  const mutationRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('projects');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [drawer, setDrawer] = useState<DrawerState>({ type: 'closed' });
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const invalidateHistoryRequest = useCallback(() => {
    historyRequestVersion.current += 1;
    historyRequestInFlight.current = false;
    setHistoryLoading(false);
  }, []);

  const applyBootstrap = useCallback((bootstrap: BootstrapData) => {
    invalidateHistoryRequest();
    setData(bootstrap);
    setHistoryData(null);
    setHistoryLoadError(null);
  }, [invalidateHistoryRequest]);

  const loadBootstrap = useCallback(async (isInitial = false, forceRefresh = false, quiet = false) => {
    if (isInitial) {
      setGatePhase('verifying');
    } else if (!quiet) {
      setRefreshing(true);
    }
    setGateMessage(undefined);

    try {
      const bootstrap = await procurementApi.verifyAndBootstrap(forceRefresh);
      applyBootstrap(bootstrap);
      setGatePhase('ready');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'APPS_SCRIPT_NOT_CONFIGURED') {
          setGateMessage(err.message);
          setGatePhase('unconfigured');
          return;
        }
        if (err.code === 'USER_NOT_REGISTERED') {
          setGateMessage(err.message);
          setGatePhase('unregistered');
          return;
        }
        if (err.code === 'UNAUTHORIZED') {
          await signOutUser();
          setGatePhase('signed_out');
          setSignInError(err.message);
          return;
        }
      }
      if (isInitial) {
        setGateMessage(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data ekspansi. Silakan coba lagi.',
        );
        setGatePhase('unconfigured');
      } else {
        pushToast(
          err instanceof Error ? err.message : 'Gagal memperbarui data.',
          'error',
        );
      }
    } finally {
      if (!quiet) setRefreshing(false);
    }
  }, [applyBootstrap, pushToast]);

  const applyBootstrapUpdate = useCallback(
    (update: (current: BootstrapData) => BootstrapData) => {
      setData((current) => (current ? update(current) : current));
    },
    [],
  );

  const refreshAfterMutation = useCallback(() => {
    if (mutationRefreshTimer.current !== null) {
      clearTimeout(mutationRefreshTimer.current);
    }
    mutationRefreshTimer.current = setTimeout(() => {
      mutationRefreshTimer.current = null;
      void loadBootstrap(false, false, true);
    }, 3000);
  }, [loadBootstrap]);

  const loadHistoryData = useCallback(async () => {
    if (historyRequestInFlight.current) return;
    historyRequestInFlight.current = true;
    const requestVersion = ++historyRequestVersion.current;
    setHistoryLoading(true);
    setHistoryLoadError(null);
    try {
      const history = await procurementApi.getHistoryData();
      if (requestVersion === historyRequestVersion.current) setHistoryData(history);
    } catch (error) {
      if (requestVersion === historyRequestVersion.current) {
        setHistoryLoadError(
          error instanceof Error ? error.message : 'Gagal memuat data arsip.',
        );
      }
    } finally {
      if (requestVersion === historyRequestVersion.current) {
        historyRequestInFlight.current = false;
        setHistoryLoading(false);
      }
    }
  }, []);

  const requestHistoryData = useCallback(() => {
    void loadHistoryData();
  }, [loadHistoryData]);

  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setFirebaseUser(user);
      invalidateHistoryRequest();
      setHistoryData(null);
      setHistoryLoadError(null);
      if (!user) {
        if (mutationRefreshTimer.current !== null) {
          clearTimeout(mutationRefreshTimer.current);
          mutationRefreshTimer.current = null;
        }
        setData(null);
        setGatePhase('signed_out');
      } else {
        void loadBootstrap(true);
      }
    });
    return unsubscribe;
  }, [invalidateHistoryRequest, loadBootstrap]);

  useEffect(() => {
    if (
      gatePhase === 'ready' &&
      activeTab === 'history' &&
      !historyData &&
      !historyLoading &&
      !historyLoadError
    ) {
      void loadHistoryData();
    }
  }, [activeTab, gatePhase, historyData, historyLoading, historyLoadError, loadHistoryData]);

  const handleGoogleSignIn = async () => {
    setSignInLoading(true);
    setSignInError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Proses masuk dibatalkan.'
          : 'Gagal terhubung ke layanan autentikasi Google. Silakan coba lagi.';
      setSignInError(message);
    } finally {
      setSignInLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (mutationRefreshTimer.current !== null) {
      clearTimeout(mutationRefreshTimer.current);
      mutationRefreshTimer.current = null;
    }
    await signOutUser();
    invalidateHistoryRequest();
    setData(null);
    setHistoryData(null);
    setHistoryLoadError(null);
    setDrawer({ type: 'closed' });
    setConfirmDialog(null);
    setGatePhase('signed_out');
  };

  const kpis = useMemo(() => {
    if (!data) {
      return {
        vendorCount: 0,
        categoryCount: 0,
        waitingPackageCount: 0,
        waitingVendorCount: 0,
        readyForReviewPackageCount: 0,
        submittedQuoteCount: 0,
        archivedProjectCount: 0,
      };
    }

    const archivedProjectIds = new Set(
      data.projects.filter((project) => Boolean(project.archivedAt)).map((project) => project.id),
    );
    const activeQuotes = data.quotes.filter(
      (q) => !q.archivedAt && !archivedProjectIds.has(q.projectId),
    );
    const waitingQuotes = activeQuotes.filter((q) => q.status === 'waiting');
    const waitingPackageCount = new Set(
      waitingQuotes.map((q) => `${q.projectId}:${q.categoryId}`),
    ).size;

    const packageQuotesMap = new Map<string, typeof activeQuotes>();
    activeQuotes.forEach((q) => {
      const key = `${q.projectId}:${q.categoryId}`;
      const list = packageQuotesMap.get(key) ?? [];
      list.push(q);
      packageQuotesMap.set(key, list);
    });

    let readyForReviewPackageCount = 0;
    let submittedQuoteCount = 0;
    packageQuotesMap.forEach((pkgQuotes) => {
      const hasApproved = pkgQuotes.some((q) => q.status === 'approved');
      const incoming = pkgQuotes.filter(
        (q) => q.status === 'submitted' || q.status === 'negotiating',
      );
      if (!hasApproved && incoming.length > 0) {
        readyForReviewPackageCount += 1;
        submittedQuoteCount += incoming.length;
      }
    });

    const archivedProjectCount =
      data.archivedProjectCount ??
      new Set([
        ...data.projects.filter((project) => Boolean(project.archivedAt)).map((project) => project.id),
        ...data.quotes.filter((q) => Boolean(q.archivedAt)).map((q) => q.projectId),
      ]).size;

    return {
      vendorCount: data.vendors.length,
      categoryCount: data.categories.length,
      waitingPackageCount,
      waitingVendorCount: waitingQuotes.length,
      readyForReviewPackageCount,
      submittedQuoteCount,
      archivedProjectCount,
    };
  }, [data]);

  if (gatePhase === 'initializing' || gatePhase === 'verifying') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fa] px-4">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#033367]/20 border-t-[#033367]" />
        <p className="mt-4 text-sm font-medium text-[#272422]/75">
          {gatePhase === 'verifying'
            ? 'Memverifikasi akses akun dan memuat data ekspansi...'
            : 'Menyiapkan aplikasi...'}
        </p>
      </div>
    );
  }

  if (gatePhase === 'signed_out' || !firebaseUser) {
    return (
      <SignInScreen
        onSignIn={handleGoogleSignIn}
        loading={signInLoading}
        errorMessage={signInError}
      />
    );
  }

  if (gatePhase === 'unregistered' || gatePhase === 'unconfigured') {
    return (
      <StatusGateScreen
        email={firebaseUser.email || ''}
        variant={gatePhase}
        message={gateMessage}
        onRetry={() => void loadBootstrap(true, true)}
        onSignOut={() => void handleSignOut()}
        retrying={refreshing}
      />
    );
  }

  if (!data) return null;

  const { userProfile, categories, projects, vendors, quotes } = data;
  const isApprover = userProfile.role === 'approver';
  const activeProjects = projects.filter((project) => !project.archivedAt);

  const handleAddCategory = async (name: string) => {
    const res = await procurementApi.addCategory(name);
    applyBootstrapUpdate((current) => ({
      ...current,
      categories: current.categories.some((category) => category.id === res.category.id)
        ? current.categories
        : [...current.categories, res.category],
    }));
    pushToast(`Kategori "${res.category.name}" berhasil ditambahkan.`);
    refreshAfterMutation();
  };

  const handleDeleteCategory = async (id: string) => {
    await procurementApi.deleteCategory(id);
    applyBootstrapUpdate((current) => ({
      ...current,
      categories: current.categories.filter((category) => category.id !== id),
    }));
    if (selectedCategoryId === id) setSelectedCategoryId('all');
    pushToast('Kategori berhasil dihapus.');
    refreshAfterMutation();
  };

  const handleSaveProject = async (input: {
    id?: string;
    name: string;
    comparisonSheetUrl: string;
    attachment?: File;
  }) => {
    if (input.id) {
      const res = await procurementApi.updateProject({
        id: input.id,
        name: input.name,
        comparisonSheetUrl: input.comparisonSheetUrl,
        attachment: input.attachment,
      });
      assertAttachmentUploaded(
        input.attachment,
        res.project.comparisonSheetUrl,
      );
      applyBootstrapUpdate((current) => ({
        ...current,
        projects: current.projects.map((project) =>
          project.id === input.id
            ? {
                ...project,
                name: input.name,
                comparisonSheetUrl: res.project.comparisonSheetUrl,
              }
            : project,
        ),
      }));
      pushToast(`Proyek "${input.name}" berhasil diperbarui.`);
    } else {
      const res = await procurementApi.addProject({
        name: input.name,
        comparisonSheetUrl: input.comparisonSheetUrl,
        attachment: input.attachment,
      });
      assertAttachmentUploaded(input.attachment, res.project.comparisonSheetUrl);
      applyBootstrapUpdate((current) => ({
        ...current,
        projects: [...current.projects, res.project],
      }));
      pushToast(`Proyek "${res.project.name}" berhasil ditambahkan.`);
    }
    refreshAfterMutation();
  };

  const handleSaveVendor = async (input: {
    id?: string;
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => {
    if (input.id) {
      await procurementApi.updateVendor({
        id: input.id,
        name: input.name,
        categoryId: input.categoryId,
        newCategoryName: input.newCategoryName,
        pic: input.pic,
        description: input.description,
        chatContact: input.chatContact,
      });
      applyBootstrapUpdate((current) => ({
        ...current,
        vendors: current.vendors.map((vendor) =>
          vendor.id === input.id
            ? {
                ...vendor,
                name: input.name,
                categoryId: input.categoryId || vendor.categoryId,
                pic: input.pic,
                description: input.description,
                chatContact: input.chatContact,
              }
            : vendor,
        ),
      }));
      pushToast(`Data vendor "${input.name}" berhasil diperbarui.`);
    } else {
      const res = await procurementApi.addVendor({
        name: input.name,
        categoryId: input.categoryId,
        newCategoryName: input.newCategoryName,
        pic: input.pic,
        description: input.description,
        chatContact: input.chatContact,
      });
      applyBootstrapUpdate((current) => ({
        ...current,
        vendors: [...current.vendors, res.vendor],
      }));
      pushToast(`Vendor "${res.vendor.name}" berhasil didaftarkan.`);
    }
    refreshAfterMutation();
  };

  const handleDeleteVendor = async (vendorId: string) => {
    await procurementApi.deleteVendor(vendorId);
    applyBootstrapUpdate((current) => ({
      ...current,
      vendors: current.vendors.filter((vendor) => vendor.id !== vendorId),
      quotes: current.quotes.filter((quote) => quote.vendorId !== vendorId),
      vendorHistorySummaries: current.vendorHistorySummaries?.filter(
        (summary) => summary.vendorId !== vendorId,
      ),
    }));
    pushToast('Vendor berhasil dihapus.');
    refreshAfterMutation();
  };

  const handleSaveQuote = async (input: {
    id?: string;
    vendorId: string;
    projectId: string;
    amount: number | null;
    status: Parameters<typeof procurementApi.addQuote>[0]['status'];
    notes: string;
    originalQuoteUrl: string;
    attachment?: File;
  }) => {
    if (input.id) {
      const res = await procurementApi.updateQuote({
        id: input.id,
        amount: input.amount,
        status: input.status,
        notes: input.notes,
        originalQuoteUrl: input.originalQuoteUrl,
        attachment: input.attachment,
      });
      assertAttachmentUploaded(
        input.attachment,
        res.quote.originalQuoteUrl,
      );
      applyBootstrapUpdate((current) => ({
        ...current,
        quotes: current.quotes.map((quote) =>
          quote.id === input.id ? { ...quote, ...res.quote } : quote,
        ),
      }));
      pushToast('Penawaran berhasil diperbarui.');
    } else {
      const res = await procurementApi.addQuote({
        vendorId: input.vendorId,
        projectId: input.projectId,
        amount: input.amount,
        status: input.status,
        notes: input.notes,
        originalQuoteUrl: input.originalQuoteUrl,
        attachment: input.attachment,
      });
      assertAttachmentUploaded(input.attachment, res.quote.originalQuoteUrl);
      applyBootstrapUpdate((current) => ({
        ...current,
        quotes: [...current.quotes, res.quote],
      }));
      pushToast('Penawaran vendor berhasil ditambahkan.');
    }
    refreshAfterMutation();
  };

  const handleDeleteQuote = async (quoteId: string) => {
    await procurementApi.deleteQuote(quoteId);
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.filter((quote) => quote.id !== quoteId),
    }));
    pushToast('Penawaran berhasil dihapus.');
    refreshAfterMutation();
  };

  const handleApproveQuote = async (quoteId: string) => {
    const res = await procurementApi.approveQuote(quoteId);
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.map((quote) => {
        if (quote.projectId !== res.projectId || quote.categoryId !== res.categoryId || quote.archivedAt) {
          return quote;
        }
        return quote.id === res.quoteId
          ? {
              ...quote,
              status: 'approved',
              approvedAt: res.approvedAt,
              approvedBy: res.approvedBy,
            }
          : { ...quote, status: 'rejected', approvedAt: null, approvedBy: null };
      }),
    }));
    pushToast('Penawaran telah disetujui (ACC).');
    refreshAfterMutation();
  };

  const handleCancelApproval = async (projectId: string, categoryId: string) => {
    await procurementApi.cancelApproval(projectId, categoryId);
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.map((quote) =>
        quote.projectId === projectId &&
        quote.categoryId === categoryId &&
        (quote.status === 'approved' || quote.status === 'rejected')
          ? { ...quote, status: 'submitted', approvedAt: null, approvedBy: null }
          : quote,
      ),
    }));
    pushToast('Persetujuan paket berhasil dibatalkan.', 'info');
    refreshAfterMutation();
  };

  const handleArchivePackage = async (projectId: string, categoryId: string) => {
    const res = await procurementApi.archivePackage(projectId, categoryId);
    const project = projects.find((item) => item.id === projectId);
    const archivedQuotes = quotes
      .filter((quote) => quote.projectId === projectId && quote.categoryId === categoryId)
      .map((quote) => ({
        ...quote,
        archivedAt: res.archivedAt,
        archivedBy: res.archivedBy,
      }));
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.filter(
        (quote) => quote.projectId !== projectId || quote.categoryId !== categoryId,
      ),
    }));
    setHistoryData((current) => {
      if (!current) return current;
      const historyQuotes = new Map(
        [
          ...current.quotes.filter(
            (quote) => quote.projectId !== projectId || quote.categoryId !== categoryId,
          ),
          ...archivedQuotes,
        ].map((quote) => [quote.id, quote]),
      );
      return {
        projects:
          current.projects.some((item) => item.id === projectId) || !project
            ? current.projects
            : [...current.projects, project],
        quotes: [...historyQuotes.values()],
      };
    });
    pushToast('Paket pekerjaan berhasil diarsipkan ke History.');
    refreshAfterMutation();
  };

  const handleUnarchivePackage = async (projectId: string, categoryId: string) => {
    await procurementApi.unarchivePackage(projectId, categoryId);
    pushToast('Paket dikembalikan ke daftar proyek aktif.', 'info');
    refreshAfterMutation();
  };

  const handleArchiveVendorQuote = async (quoteId: string) => {
    const res = await procurementApi.archiveVendorQuote(quoteId);
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.map((quote) =>
        quote.id === quoteId ? { ...quote, ...res.quote } : quote,
      ),
    }));
    pushToast('Vendor diarsipkan di Per Proyek dan tidak dimasukkan ke History.');
    refreshAfterMutation();
  };

  const handleUnarchiveVendorQuote = async (quoteId: string) => {
    const res = await procurementApi.unarchiveVendorQuote(quoteId);
    applyBootstrapUpdate((current) => ({
      ...current,
      quotes: current.quotes.map((quote) =>
        quote.id === quoteId ? { ...quote, ...res.quote } : quote,
      ),
    }));
    pushToast('Vendor dikembalikan ke daftar penawaran aktif.', 'info');
    refreshAfterMutation();
  };

  const handleArchiveProject = async (projectId: string) => {
    const res = await procurementApi.archiveProject(projectId);
    applyBootstrapUpdate((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId
          ? { ...project, archivedAt: res.archivedAt, archivedBy: res.archivedBy }
          : project,
      ),
    }));
    const archivedProject = projects.find((project) => project.id === projectId);
    if (archivedProject) {
    setHistoryData((current) => {
      if (!current) return current;
      const projectQuotes = new Map(
        [
          ...current.quotes.filter((quote) => quote.projectId === projectId),
          ...quotes.filter((quote) => quote.projectId === projectId),
        ].map((quote) => [quote.id, quote]),
      );
      return {
        projects: [
          ...current.projects.filter((project) => project.id !== projectId),
          { ...archivedProject, archivedAt: res.archivedAt, archivedBy: res.archivedBy },
        ],
        quotes: [
          ...current.quotes.filter((quote) => quote.projectId !== projectId),
          ...projectQuotes.values(),
        ],
      };
    });
    }
    pushToast('Proyek berhasil diarsipkan ke History.');
    refreshAfterMutation();
  };

  const handleUnarchiveProject = async (projectId: string) => {
    await procurementApi.unarchiveProject(projectId);
    const projectQuotes = historyData?.quotes.filter(
      (quote) => quote.projectId === projectId && !quote.archivedAt,
    ) ?? [];
    applyBootstrapUpdate((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === projectId ? { ...project, archivedAt: null, archivedBy: null } : project,
      ),
      quotes: [
        ...current.quotes.filter((quote) => quote.projectId !== projectId),
        ...(historyData
          ? projectQuotes
          : current.quotes.filter(
              (quote) => quote.projectId === projectId && !quote.archivedAt,
            )),
      ],
    }));
    setHistoryData((current) => {
      if (!current) return current;
      const quotes = current.quotes.filter(
        (quote) => quote.projectId !== projectId || Boolean(quote.archivedAt),
      );
      const projectStillHasHistory = quotes.some((quote) => quote.projectId === projectId);
      return {
        projects: current.projects
          .map((project) =>
            project.id === projectId
              ? { ...project, archivedAt: null, archivedBy: null }
              : project,
          )
          .filter((project) => project.id !== projectId || projectStillHasHistory),
        quotes,
      };
    });
    pushToast('Proyek dikembalikan ke daftar proyek aktif.', 'info');
    refreshAfterMutation();
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#272422]">
      <header className="sticky top-0 z-30 border-b border-[#e6e8ec] bg-white">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('projects');
            }}
            className="text-base font-bold tracking-tight text-[#033367] whitespace-nowrap shrink-0 sm:text-lg"
          >
            Pantau Vendor
          </a>
          
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden text-right sm:block">
              <div className="max-w-[160px] truncate text-xs font-bold text-[#0a172e]">
                {userProfile.name}
              </div>
              <div className="text-[11px] font-medium text-[#272422]/65">
                {isApprover ? 'Approver' : 'Requester'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDrawer({ type: 'quote' })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#033367] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0a172e] whitespace-nowrap shrink-0 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Penawaran</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Keluar akun"
              aria-label="Keluar akun"
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#d6dae2] bg-white text-[#272422]/75 transition-colors hover:bg-[#f7f8fa] hover:text-[#0a172e] shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0a172e] sm:text-2xl">
              Ekspansi Klinik WM Center
            </h1>
            <p className="mt-1 text-sm text-[#272422]/70">
              Pendataan vendor, perbandingan penawaran harga, dan persetujuan pengadaan cabang baru.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setDrawer({ type: 'vendor' })}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#0a172e] transition-colors hover:border-[#033367]/40 hover:bg-[#f7f8fa] whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4 text-[#033367]" />
              <span>+ Vendor</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawer({ type: 'project' })}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#0a172e] transition-colors hover:border-[#033367]/40 hover:bg-[#f7f8fa] whitespace-nowrap"
            >
              <FolderPlus className="h-4 w-4 text-[#033367]" />
              <span>+ Proyek</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawer({ type: 'category' })}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#0a172e] transition-colors hover:border-[#033367]/40 hover:bg-[#f7f8fa] whitespace-nowrap"
            >
              <Layers className="h-4 w-4 text-[#033367]" />
              <span>Kategori Vendor</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                if (mutationRefreshTimer.current !== null) {
                  clearTimeout(mutationRefreshTimer.current);
                  mutationRefreshTimer.current = null;
                }
                void loadBootstrap(false, true);
              }}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#272422]/80 transition-colors hover:bg-[#f7f8fa] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Memuat...' : 'Segarkan'}</span>
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#e6e8ec] bg-white sm:grid-cols-3 sm:divide-x sm:divide-[#e6e8ec] divide-y sm:divide-y-0">
          <div className="px-5 py-4">
            <div className="text-xs font-semibold tracking-wide text-[#272422]/60">
              Vendor Terdaftar
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#0a172e] tabular-nums">
              {kpis.vendorCount}
            </div>
            <div className="mt-1 text-xs text-[#272422]/60 tabular-nums">
              {kpis.categoryCount} kategori pekerjaan
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-semibold tracking-wide text-[#272422]/60">
              Menunggu Penawaran
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#0a172e] tabular-nums">
              {kpis.waitingPackageCount}
            </div>
            <div className="mt-1 text-xs text-[#272422]/60 tabular-nums">
              paket · {kpis.waitingVendorCount} vendor belum mengirim harga
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-semibold tracking-wide text-[#272422]/60">
              Siap Ditinjau (Approval)
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#ef8423] tabular-nums">
              {kpis.readyForReviewPackageCount}
            </div>
            <div className="mt-1 text-xs text-[#272422]/60 tabular-nums">
              paket · {kpis.submittedQuoteCount} penawaran siap dinilai
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="grid grid-cols-3 rounded-xl border border-[#e6e8ec] bg-white p-1 md:inline-flex">
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
                activeTab === 'projects'
                  ? 'bg-[#033367] text-white'
                  : 'text-[#272422]/75 hover:text-[#0a172e]'
              }`}
            >
              Per Proyek
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vendors')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
                activeTab === 'vendors'
                  ? 'bg-[#033367] text-white'
                  : 'text-[#272422]/75 hover:text-[#0a172e]'
              }`}
            >
              Semua Vendor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums sm:text-sm ${
                activeTab === 'history'
                  ? 'bg-[#033367] text-white'
                  : 'text-[#272422]/75 hover:text-[#0a172e]'
              }`}
            >
              History ({kpis.archivedProjectCount})
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedCategoryId === 'all'
                  ? 'border-[#033367] bg-[#033367]/8 text-[#033367]'
                  : 'border-[#d6dae2] bg-white text-[#272422]/75 hover:border-[#033367]/40 hover:text-[#0a172e]'
              }`}
            >
              Semua
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedCategoryId === cat.id
                    ? 'border-[#033367] bg-[#033367]/8 text-[#033367]'
                    : 'border-[#d6dae2] bg-white text-[#272422]/75 hover:border-[#033367]/40 hover:text-[#0a172e]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'projects' && (
          <ProjectQuotesView
            role={userProfile.role}
            projects={projects}
            categories={categories}
            vendors={vendors}
            quotes={quotes}
            historyQuotes={historyData?.quotes ?? null}
            historyLoading={historyLoading}
            historyLoadError={historyLoadError}
            archivedPackageProjectIds={data.archivedPackageProjectIds ?? []}
            selectedCategoryId={selectedCategoryId}
            onLoadHistoryData={requestHistoryData}
            onAddProject={() => setDrawer({ type: 'project' })}
            onEditProject={(project) => setDrawer({ type: 'project', project })}
            onAddQuoteForProject={(projectId) =>
              setDrawer({ type: 'quote', defaultProjectId: projectId })
            }
            onEditQuote={(quote) => setDrawer({ type: 'quote', quote })}
            onDeleteQuote={handleDeleteQuote}
            onApproveQuote={handleApproveQuote}
            onCancelApproval={handleCancelApproval}
            onArchivePackage={handleArchivePackage}
            onArchiveVendorQuote={handleArchiveVendorQuote}
            onUnarchiveVendorQuote={handleUnarchiveVendorQuote}
            onArchiveProject={handleArchiveProject}
            onUnarchiveProject={handleUnarchiveProject}
            onRequestConfirm={setConfirmDialog}
          />
        )}

        {activeTab === 'vendors' && (
          <Suspense fallback={<ViewLoading label="Memuat daftar vendor..." />}>
            <VendorsTableView
              vendors={vendors}
              categories={categories}
              projects={projects}
              quotes={quotes}
              vendorHistorySummaries={data.vendorHistorySummaries}
              selectedCategoryId={selectedCategoryId}
              onAddVendor={() => setDrawer({ type: 'vendor' })}
              onEditVendor={(vendor) => setDrawer({ type: 'vendor', vendor })}
              onDeleteVendor={handleDeleteVendor}
              onRequestConfirm={setConfirmDialog}
            />
          </Suspense>
        )}

        {activeTab === 'history' &&
          (historyLoading ? (
            <div className="rounded-xl border border-[#e6e8ec] bg-white px-6 py-10 text-center text-sm text-[#272422]/70">
              Memuat riwayat arsip...
            </div>
          ) : historyLoadError ? (
            <div className="rounded-xl border border-red-200 bg-white px-6 py-8 text-center">
              <p role="alert" className="text-sm text-red-700">{historyLoadError}</p>
              <button
                type="button"
                onClick={() => setHistoryLoadError(null)}
                className="mt-3 min-h-[40px] rounded-lg bg-[#033367] px-4 text-sm font-semibold text-white hover:bg-[#0a172e]"
              >
                Coba Lagi
              </button>
            </div>
          ) : historyData ? (
            <Suspense fallback={<ViewLoading label="Menyiapkan riwayat..." />}>
              <HistoryArchiveView
                role={userProfile.role}
                projects={historyData.projects}
                categories={categories}
                vendors={vendors}
                quotes={historyData.quotes}
                selectedCategoryId={selectedCategoryId}
                onUnarchivePackage={handleUnarchivePackage}
                onUnarchiveProject={handleUnarchiveProject}
                onRequestConfirm={setConfirmDialog}
              />
            </Suspense>
          ) : null)}
      </main>

      {drawer.type !== 'closed' && (
        <Suspense fallback={<DrawerLoading />}>
          <Drawers
            drawer={drawer}
            onClose={() => setDrawer({ type: 'closed' })}
            categories={categories}
            projects={activeProjects}
            vendors={vendors}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
            onSaveProject={handleSaveProject}
            onSaveVendor={handleSaveVendor}
            onSaveQuote={handleSaveQuote}
            onRequestConfirm={setConfirmDialog}
          />
        </Suspense>
      )}

      <ConfirmModal
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />

      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
                toast.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : toast.tone === 'info'
                    ? 'border-[#fde7c2] bg-[#fde7c2] text-[#0a172e]'
                    : 'border-[#033367]/20 bg-[#0a172e] text-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== toast.id))
                }
                aria-label="Tutup notifikasi"
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ViewLoading({ label }: { label: string }) {
  return (
    <div role="status" className="rounded-xl border border-[#e6e8ec] bg-white px-6 py-10 text-center text-sm text-[#272422]/70">
      {label}
    </div>
  );
}

function DrawerLoading() {
  return (
    <div
      role="status"
      className="fixed inset-0 z-[60] grid place-items-center bg-[#0a172e]/30 px-4"
    >
      <div className="rounded-xl bg-white px-5 py-4 text-sm font-medium text-[#272422] shadow-lg">
        Membuka formulir...
      </div>
    </div>
  );
}
