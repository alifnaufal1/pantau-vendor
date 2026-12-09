import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatRupiahCompact,
  formatRupiahFull,
  formatShortDateId,
  normalizeWhatsAppUrl,
  sanitizeExternalUrl,
} from '../lib/formatters';
import type {
  Category,
  ConfirmDialogState,
  Project,
  Quote,
  UserRole,
  Vendor,
} from '../types/procurement';

interface ProjectQuotesViewProps {
  role: UserRole;
  projects: Project[];
  categories: Category[];
  vendors: Vendor[];
  quotes: Quote[];
  historyQuotes: Quote[] | null;
  historyLoading: boolean;
  historyLoadError: string | null;
  archivedPackageProjectIds: string[];
  selectedCategoryId: string;
  onAddProject: () => void;
  onEditProject: (project: Project) => void;
  onAddQuoteForProject: (projectId: string) => void;
  onEditQuote: (quote: Quote) => void;
  onDeleteQuote: (quoteId: string) => Promise<void>;
  onApproveQuote: (quoteId: string) => Promise<void>;
  onCancelApproval: (projectId: string, categoryId: string) => Promise<void>;
  onArchivePackage: (projectId: string, categoryId: string) => Promise<void>;
  onArchiveVendorQuote: (quoteId: string) => Promise<void>;
  onUnarchiveVendorQuote: (quoteId: string) => Promise<void>;
  onArchiveProject: (projectId: string) => Promise<void>;
  onUnarchiveProject: (projectId: string) => Promise<void>;
  onLoadHistoryData: () => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

export function ProjectQuotesView({
  role,
  projects,
  categories,
  vendors,
  quotes,
  historyQuotes,
  historyLoading,
  historyLoadError,
  archivedPackageProjectIds,
  selectedCategoryId,
  onAddProject,
  onEditProject,
  onAddQuoteForProject,
  onEditQuote,
  onDeleteQuote,
  onApproveQuote,
  onCancelApproval,
  onArchivePackage,
  onArchiveVendorQuote,
  onUnarchiveVendorQuote,
  onArchiveProject,
  onUnarchiveProject,
  onLoadHistoryData,
  onRequestConfirm,
}: ProjectQuotesViewProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [filterProjectSearch, setFilterProjectSearch] = useState('');
  const [hiddenProjectIds, setHiddenProjectIds] = useState<Set<string>>(new Set());
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(new Set());

  const isApprover = role === 'approver';

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const vendorMap = useMemo(() => {
    const map = new Map<string, Vendor>();
    vendors.forEach((v) => map.set(v.id, v));
    return map;
  }, [vendors]);

  const activeQuotes = useMemo(() => quotes.filter((q) => !q.archivedAt), [quotes]);

  const activeQuotesByProject = useMemo(() => {
    const map = new Map<string, Quote[]>();
    activeQuotes.forEach((quote) => {
      const projectQuotes = map.get(quote.projectId) ?? [];
      projectQuotes.push(quote);
      map.set(quote.projectId, projectQuotes);
    });
    return map;
  }, [activeQuotes]);

  const historyQuotesByProject = useMemo(() => {
    const map = new Map<string, Quote[]>();
    historyQuotes?.forEach((quote) => {
      const projectQuotes = map.get(quote.projectId) ?? [];
      projectQuotes.push(quote);
      map.set(quote.projectId, projectQuotes);
    });
    return map;
  }, [historyQuotes]);

  const projectSummaries = useMemo(() => {
    return projects.map((project) => {
      const projectQuotes = project.archivedAt
        ? historyQuotesByProject.get(project.id) ?? []
        : [
            ...(activeQuotesByProject.get(project.id) ?? []),
            ...(historyQuotesByProject.get(project.id) ?? []),
          ];
      const packageMap = new Map<string, Quote[]>();

      projectQuotes.forEach((q) => {
        if (selectedCategoryId !== 'all' && q.categoryId !== selectedCategoryId) {
          return;
        }
        const existing = packageMap.get(q.categoryId) ?? [];
        existing.push(q);
        packageMap.set(q.categoryId, existing);
      });

      const packages = Array.from(packageMap.entries()).map(([categoryId, pkgQuotes]) => {
        const sortedQuotes = [...pkgQuotes].sort((a, b) => {
          if (a.status === 'approved' && b.status !== 'approved') return -1;
          if (b.status === 'approved' && a.status !== 'approved') return 1;
          if (a.amount !== null && b.amount !== null) return a.amount - b.amount;
          if (a.amount !== null) return -1;
          if (b.amount !== null) return 1;
          return a.createdAt.localeCompare(b.createdAt);
        });

        const numericAmounts = sortedQuotes
          .filter(
            (q) =>
              q.amount !== null &&
              q.amount > 0 &&
              q.status !== 'rejected' &&
              !q.vendorArchivedAt,
          )
          .map((q) => q.amount as number);
        const lowestAmount = numericAmounts.length > 1 ? Math.min(...numericAmounts) : null;
        const approvedQuote = sortedQuotes.find((q) => q.status === 'approved') ?? null;

        return {
          categoryId,
          categoryName: categoryMap.get(categoryId)?.name ?? 'Kategori Lainnya',
          quotes: sortedQuotes,
          lowestAmount,
          approvedQuote,
          archivedAt: sortedQuotes.find((quote) => quote.archivedAt)?.archivedAt ?? null,
        };
      });

      packages.sort((a, b) => a.categoryName.localeCompare(b.categoryName, 'id'));

      const totalPackages = new Set(projectQuotes.map((q) => q.categoryId)).size;
      const approvedPackages = new Set(
        projectQuotes.filter((q) => q.status === 'approved').map((q) => q.categoryId),
      ).size;

      return {
        project,
        packages,
        totalPackages,
        approvedPackages,
      };
    });
  }, [projects, activeQuotesByProject, historyQuotesByProject, selectedCategoryId, categoryMap]);

  useEffect(() => {
    const hasExpandedProjectWithHistory = projects.some(
      (project) =>
        expandedProjectIds.has(project.id) &&
        (Boolean(project.archivedAt) || archivedPackageProjectIds.includes(project.id)),
    );
    if (
      hasExpandedProjectWithHistory &&
      !historyQuotes &&
      !historyLoading &&
      !historyLoadError
    ) {
      onLoadHistoryData();
    }
  }, [
    expandedProjectIds,
    historyLoadError,
    historyLoading,
    historyQuotes,
    onLoadHistoryData,
    projects,
    archivedPackageProjectIds,
  ]);

  const searchableFilterProjects = useMemo(() => {
    const q = filterProjectSearch.trim().toLowerCase();
    if (!q) return projectSummaries;
    return projectSummaries.filter((item) => item.project.name.toLowerCase().includes(q));
  }, [projectSummaries, filterProjectSearch]);

  const visibleProjects = useMemo(() => {
    return projectSummaries.filter((item) => {
      if (hiddenProjectIds.has(item.project.id)) return false;
      if (
        selectedCategoryId !== 'all' &&
        item.packages.length === 0 &&
        !item.project.archivedAt &&
        (historyQuotes || !archivedPackageProjectIds.includes(item.project.id))
      ) {
        return false;
      }
      return true;
    });
  }, [
    projectSummaries,
    hiddenProjectIds,
    selectedCategoryId,
    historyQuotes,
    archivedPackageProjectIds,
  ]);

  const searchedProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return visibleProjects;
    return visibleProjects.filter((item) => item.project.name.toLowerCase().includes(q));
  }, [visibleProjects, projectSearch]);

  const toggleProjectExpanded = (projectId: string) => {
    setExpandedProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const toggleProjectVisibility = (projectId: string) => {
    setHiddenProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  if (projects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#d6dae2] bg-white px-6 py-14 text-center">
        <h3 className="text-base font-bold text-[#0a172e]">Belum Ada Proyek Ekspansi</h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#272422]/70">
          Tambahkan proyek cabang klinik pertama untuk mulai mencatat penawaran vendor berdasarkan kategori pekerjaan.
        </p>
        <button
          type="button"
          onClick={onAddProject}
          className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#033367] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Proyek Pertama</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#e6e8ec] bg-white">
        <button
          type="button"
          onClick={() => setFilterOpen((prev) => !prev)}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-[#f7f8fa]"
        >
          <div className="flex items-center gap-2 font-semibold text-[#0a172e]">
            {filterOpen ? (
              <ChevronDown className="h-4 w-4 text-[#033367]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#033367]" />
            )}
            <span>Pilih Proyek yang Ditampilkan</span>
            <span className="font-normal text-[#272422]/60 tabular-nums">
              · {projects.filter((project) => !hiddenProjectIds.has(project.id)).length} dari {projects.length} proyek tampil
            </span>
          </div>
        </button>

        {filterOpen && (
          <div className="border-t border-[#e6e8ec] px-4 py-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#272422]/45" />
                <input
                  type="text"
                  value={filterProjectSearch}
                  onChange={(e) => setFilterProjectSearch(e.target.value)}
                  placeholder="Cari nama proyek..."
                  className="min-h-[40px] w-full rounded-lg border border-[#d6dae2] bg-white pl-9 pr-3 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHiddenProjectIds(new Set())}
                  className="min-h-[40px] rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#0a172e] hover:bg-[#f7f8fa] whitespace-nowrap"
                >
                  Tampilkan Semua
                </button>
                <button
                  type="button"
                  onClick={() => setHiddenProjectIds(new Set(projects.map((p) => p.id)))}
                  className="min-h-[40px] rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#272422]/75 hover:bg-[#f7f8fa] whitespace-nowrap"
                >
                  Sembunyikan Semua
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {searchableFilterProjects.map(({ project, totalPackages }) => {
                const checked = !hiddenProjectIds.has(project.id);
                return (
                  <label
                    key={project.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#e6e8ec] px-3 py-2 text-sm hover:bg-[#f7f8fa]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProjectVisibility(project.id)}
                      className="h-4 w-4 rounded border-[#d6dae2] accent-[#033367]"
                    />
                    <span className="truncate font-medium text-[#0a172e]">{project.name}</span>
                    <span className="ml-auto text-xs text-[#272422]/55 tabular-nums whitespace-nowrap">
                      {totalPackages} paket
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-[#272422]/70">
        Proyek arsip tetap ditampilkan dalam mode hanya lihat dan dapat dikembalikan ke daftar aktif.
        {isApprover
          ? ' Approver dapat menyetujui penawaran dengan ACC.'
          : ' Persetujuan penawaran dilakukan oleh Approver.'}
        {' '}Semua pengguna dapat mengarsipkan proyek, paket, atau vendor.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#272422]/45" />
          <input
            type="search"
            value={projectSearch}
            onChange={(event) => setProjectSearch(event.target.value)}
            placeholder="Cari nama proyek..."
            aria-label="Cari proyek"
            className="min-h-[44px] w-full rounded-xl border border-[#d6dae2] bg-white pl-10 pr-4 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
        </div>
        <p className="shrink-0 text-xs text-[#272422]/65 tabular-nums">
          {searchedProjects.length} dari {visibleProjects.length} proyek
        </p>
      </div>

      {searchedProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6dae2] bg-white px-6 py-10 text-center text-sm text-[#272422]/65">
          <p>
            {projectSearch.trim()
              ? 'Tidak ada proyek yang cocok dengan pencarian.'
              : 'Tidak ada proyek yang cocok dengan filter saat ini.'}
          </p>
          {projectSearch.trim() && (
            <button
              type="button"
              onClick={() => setProjectSearch('')}
              className="mt-2 font-semibold text-[#033367] hover:underline"
            >
              Hapus pencarian
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {searchedProjects.map(({ project, packages, totalPackages, approvedPackages }) => {
            const safeSheetUrl = sanitizeExternalUrl(project.comparisonSheetUrl);
            const progressPercent =
              totalPackages > 0 ? Math.round((approvedPackages / totalPackages) * 100) : 0;
            const isExpanded = expandedProjectIds.has(project.id);

            return (
              <section
                key={project.id}
                className="overflow-hidden rounded-xl border border-[#e6e8ec] bg-white"
              >
                <div
                  className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    isExpanded ? 'border-b border-[#e6e8ec]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="min-w-0">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Tutup' : 'Buka'} proyek ${project.name}`}
                          onClick={() => toggleProjectExpanded(project.id)}
                          className="inline-flex min-w-0 items-center gap-2 text-left"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[#033367]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#033367]" />
                          )}
                          <span className="truncate text-lg font-bold tracking-tight text-[#0a172e]">
                            {project.name}
                          </span>
                        </button>
                      </h3>
                      <span className="text-xs text-[#272422]/65 tabular-nums">
                        {totalPackages} paket · {approvedPackages} disetujui
                      </span>
                      {project.archivedAt && (
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          Sudah diarsip · hanya lihat · {formatShortDateId(project.archivedAt)}
                        </span>
                      )}
                    </div>
                    {totalPackages > 0 && (
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-[#e6e8ec]">
                          <div
                            className="h-full rounded-full bg-[#033367] transition-all duration-300"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#272422]/60 tabular-nums">
                          {progressPercent}% selesai
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
                    {safeSheetUrl && (
                      <a
                        href={safeSheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Buka sheet perbandingan"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#033367]/25 bg-white px-2 text-xs font-semibold text-[#033367] transition-colors hover:bg-[#033367]/5 whitespace-nowrap sm:px-3"
                      >
                        <span className="sm:hidden">Sheet</span>
                        <span className="hidden sm:inline">Sheet Perbandingan</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {project.archivedAt ? (
                      !isApprover && (
                        <button
                          type="button"
                          aria-label={`Kembalikan proyek ${project.name}`}
                          onClick={() =>
                            onRequestConfirm({
                              title: 'Kembalikan Proyek ke Aktif?',
                              description: `Proyek "${project.name}" akan dikembalikan ke daftar proyek aktif.`,
                              confirmLabel: 'Kembalikan Proyek',
                              tone: 'accent',
                              onConfirm: () => onUnarchiveProject(project.id),
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-2 text-xs font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] whitespace-nowrap sm:px-3"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Kembalikan</span>
                        </button>
                      )
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label={`Edit proyek ${project.name}`}
                          title="Edit proyek"
                          onClick={() => onEditProject(project)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-2 text-xs font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] whitespace-nowrap sm:px-3"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Edit Proyek</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Tambah penawaran untuk ${project.name}`}
                          onClick={() => onAddQuoteForProject(project.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#033367] px-2 text-xs font-semibold text-white transition-colors hover:bg-[#0a172e] whitespace-nowrap sm:px-3"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Penawaran</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Arsipkan proyek ${project.name}`}
                          title="Arsipkan proyek"
                          onClick={() =>
                            onRequestConfirm({
                              title: 'Arsipkan Proyek?',
                              description: `Proyek "${project.name}" beserta penawarannya akan dipindahkan ke History. Data tidak dihapus.`,
                              confirmLabel: 'Arsipkan Proyek',
                              tone: 'accent',
                              onConfirm: () => onArchiveProject(project.id),
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-2 text-xs font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] whitespace-nowrap sm:px-3"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span className="sm:hidden">Arsip</span>
                          <span className="hidden sm:inline">Arsipkan</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 p-3 sm:p-4">
                    {!project.archivedAt &&
                      !historyQuotes &&
                      packages.length > 0 &&
                      historyLoadError && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
                          <p role="alert" className="text-sm text-red-700">{historyLoadError}</p>
                          <button
                            type="button"
                            onClick={onLoadHistoryData}
                            className="min-h-[36px] rounded-lg bg-[#033367] px-3 text-xs font-semibold text-white"
                          >
                            Coba Lagi
                          </button>
                        </div>
                      )}
                    {project.archivedAt && !historyQuotes ? (
                      <div className="rounded-lg border border-dashed border-[#d6dae2] px-5 py-8 text-center">
                        {historyLoadError ? (
                          <>
                            <p role="alert" className="text-sm text-red-700">{historyLoadError}</p>
                            <button
                              type="button"
                              onClick={onLoadHistoryData}
                              className="mt-3 min-h-[38px] rounded-lg bg-[#033367] px-3 text-xs font-semibold text-white"
                            >
                              Coba Lagi
                            </button>
                          </>
                        ) : (
                          <p role="status" className="text-sm text-[#272422]/65">
                            {historyLoading ? 'Memuat detail arsip...' : 'Menyiapkan detail arsip...'}
                          </p>
                        )}
                      </div>
                    ) : packages.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#d6dae2] px-5 py-8 text-center">
                        {!historyQuotes ? (
                          historyLoadError ? (
                            <>
                              <p role="alert" className="text-sm text-red-700">{historyLoadError}</p>
                              <button
                                type="button"
                                onClick={onLoadHistoryData}
                                className="mt-3 min-h-[38px] rounded-lg bg-[#033367] px-3 text-xs font-semibold text-white"
                              >
                                Coba Lagi
                              </button>
                            </>
                          ) : (
                            <p role="status" className="text-sm text-[#272422]/65">
                              Memuat riwayat penawaran...
                            </p>
                          )
                        ) : (
                          <p className="text-sm text-[#272422]/65">
                            Belum ada penawaran masuk pada proyek ini.
                          </p>
                        )}
                      </div>
                    ) : (
                      packages.map((pkg) => (
                      <div
                        key={`${project.id}-${pkg.categoryId}`}
                        className="overflow-hidden rounded-xl border border-[#e6e8ec] bg-white"
                      >
                        <div className="flex flex-col gap-2 border-b border-[#e6e8ec] bg-[#f7f8fa] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h4 className="text-sm font-bold text-[#0a172e]">
                              {pkg.categoryName}
                            </h4>
                            <span className="text-xs text-[#272422]/60 tabular-nums">
                              · {pkg.quotes.length} vendor
                            </span>
                            {pkg.approvedQuote && (
                              <span className="text-xs font-semibold text-[#145c39]">
                                · Terpilih: {vendorMap.get(pkg.approvedQuote.vendorId)?.name ?? 'Vendor'}
                              </span>
                            )}
                            {pkg.archivedAt && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                Paket diarsip · hanya lihat · {formatShortDateId(pkg.archivedAt)}
                              </span>
                            )}
                          </div>

                          {!project.archivedAt && !pkg.archivedAt && pkg.approvedQuote && (
                            <div className="flex flex-wrap items-center gap-2">
                              {isApprover && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRequestConfirm({
                                      title: 'Batalkan Persetujuan?',
                                      description: `Status ACC pada kategori "${pkg.categoryName}" di proyek "${project.name}" akan dibatalkan sehingga seluruh penawaran dapat ditinjau ulang.`,
                                      confirmLabel: 'Batalkan ACC',
                                      tone: 'accent',
                                      onConfirm: () => onCancelApproval(project.id, pkg.categoryId),
                                    })
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-2.5 text-xs font-semibold text-[#272422] hover:bg-[#f7f8fa] whitespace-nowrap"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Batalkan ACC</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestConfirm({
                                    title: 'Arsipkan Paket ke History?',
                                    description: `Paket "${pkg.categoryName}" untuk proyek "${project.name}" akan dipindahkan ke History.`,
                                    confirmLabel: 'Arsipkan Sekarang',
                                    tone: 'primary',
                                    onConfirm: () => onArchivePackage(project.id, pkg.categoryId),
                                  })
                                }
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#033367] px-3 text-xs font-semibold text-white hover:bg-[#0a172e] whitespace-nowrap"
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>Arsipkan</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="divide-y divide-[#e6e8ec]">
                          {pkg.quotes.map((quote) => {
                            const vendor = vendorMap.get(quote.vendorId);
                            const waUrl = normalizeWhatsAppUrl(vendor?.chatContact);
                            const quoteDocUrl = sanitizeExternalUrl(quote.originalQuoteUrl);
                            const isLowest =
                              pkg.lowestAmount !== null &&
                              quote.amount !== null &&
                              quote.amount === pkg.lowestAmount &&
                              quote.status !== 'rejected' &&
                              !quote.vendorArchivedAt;
                            const isRejected = quote.status === 'rejected';
                            const isApproved = quote.status === 'approved';

                            return (
                              <div
                                key={quote.id}
                                className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                                  isApproved ? 'bg-[#eaf6ef]' : isRejected ? 'bg-[#f7f8fa]/50 opacity-75' : 'hover:bg-[#f7f8fa]/70'
                                }`}
                              >
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                    <span
                                      className={`text-sm font-bold ${
                                        isRejected ? 'line-through text-[#272422]/60' : 'text-[#0a172e]'
                                      }`}
                                    >
                                      {vendor?.name ?? 'Vendor tidak ditemukan'}
                                    </span>

                                    <QuoteStatusLabel status={quote.status} />

                                    {quote.archivedAt && (
                                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                        Diarsip
                                      </span>
                                    )}
                                    {quote.vendorArchivedAt && (
                                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                        Vendor diarsip · hanya lihat · {formatShortDateId(quote.vendorArchivedAt)}
                                      </span>
                                    )}

                                    {isLowest && (
                                      <span className="rounded-md border border-[#033367]/30 bg-[#033367]/5 px-2 py-0.5 text-[11px] font-semibold text-[#033367] whitespace-nowrap">
                                        Terendah
                                      </span>
                                    )}

                                    {isApproved && quote.approvedAt && (
                                      <span className="text-xs text-[#272422]/65 tabular-nums">
                                        Disetujui {formatShortDateId(quote.approvedAt)}
                                      </span>
                                    )}
                                  </div>

                                  {quote.notes && (
                                    <p className="text-xs leading-relaxed text-[#033367]/90">
                                      {quote.notes}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#272422]/70">
                                    {vendor?.pic && <span>PIC: {vendor.pic}</span>}
                                    {quoteDocUrl && (
                                      <a
                                        href={quoteDocUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold text-[#033367] hover:underline"
                                      >
                                        <span>Buka Penawaran Asli</span>
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    )}
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        <span>Chat Vendor</span>
                                      </a>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                                  <div className="text-left sm:text-right">
                                    <div
                                      title={formatRupiahFull(quote.amount)}
                                      className={`text-sm font-bold tabular-nums ${
                                        isRejected ? 'text-[#272422]/50' : 'text-[#0a172e]'
                                      }`}
                                    >
                                      {quote.amount !== null ? formatRupiahFull(quote.amount) : 'Menunggu nominal'}
                                    </div>
                                    {quote.amount !== null && quote.amount >= 1_000_000 && (
                                      <div className="text-[11px] text-[#272422]/55 tabular-nums">
                                        {formatRupiahCompact(quote.amount)}
                                      </div>
                                    )}
                                  </div>

                                  {!project.archivedAt && !pkg.archivedAt && !quote.archivedAt && (
                                    <div className="flex items-center gap-1.5">
                                      {quote.vendorArchivedAt ? (
                                        <button
                                          type="button"
                                          aria-label={`Kembalikan vendor ${vendor?.name ?? ''}`}
                                          title="Kembalikan vendor ke penawaran aktif"
                                          onClick={() =>
                                            onRequestConfirm({
                                              title: 'Kembalikan Vendor?',
                                              description: `Penawaran dari "${vendor?.name ?? 'vendor ini'}" akan dikembalikan ke daftar penawaran aktif proyek.`,
                                              confirmLabel: 'Kembalikan Vendor',
                                              tone: 'accent',
                                              onConfirm: () => onUnarchiveVendorQuote(quote.id),
                                            })
                                          }
                                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#d6dae2] bg-white px-2.5 text-xs font-semibold text-[#272422] hover:bg-[#f7f8fa] whitespace-nowrap"
                                        >
                                          <RotateCcw className="h-3.5 w-3.5" />
                                          <span>Kembalikan</span>
                                        </button>
                                      ) : (
                                        <>
                                          {isApprover && !isApproved && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onRequestConfirm({
                                                  title: `ACC Penawaran ${vendor?.name ?? 'Vendor'}?`,
                                                  description: `Vendor ini akan ditetapkan sebagai pemenang kategori "${pkg.categoryName}" pada proyek "${project.name}". Penawar lain pada paket ini otomatis ditandai Gugur.`,
                                                  confirmLabel: 'Setujui (ACC)',
                                                  tone: 'primary',
                                                  onConfirm: () => onApproveQuote(quote.id),
                                                })
                                              }
                                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#145c39]/20 bg-[#d9f0e3] px-3 text-xs font-bold text-[#145c39] transition-colors hover:bg-[#c5e8d4] whitespace-nowrap"
                                            >
                                              <Check className="h-3.5 w-3.5" />
                                              <span>ACC</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => onEditQuote(quote)}
                                            title="Edit penawaran"
                                            aria-label="Edit penawaran"
                                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e6e8ec] text-[#272422]/70 transition-colors hover:bg-[#f7f8fa] hover:text-[#0a172e]"
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onRequestConfirm({
                                                title: 'Hapus Penawaran?',
                                                description: `Penawaran dari "${vendor?.name ?? 'vendor ini'}" pada proyek "${project.name}" akan dihapus permanen.`,
                                                confirmLabel: 'Hapus Penawaran',
                                                tone: 'danger',
                                                onConfirm: () => onDeleteQuote(quote.id),
                                              })
                                            }
                                            title="Hapus penawaran"
                                            aria-label="Hapus penawaran"
                                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e6e8ec] text-[#272422]/70 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            aria-label={`Arsipkan vendor ${vendor?.name ?? ''}`}
                                            title="Arsip vendor dari proyek"
                                            onClick={() =>
                                              onRequestConfirm({
                                                title: 'Arsipkan Vendor dari Proyek?',
                                                description: `Penawaran dari "${vendor?.name ?? 'vendor ini'}" tetap terlihat di proyek sebagai hanya lihat, tidak masuk History, dan dapat dikembalikan.`,
                                                confirmLabel: 'Arsipkan Vendor',
                                                tone: 'accent',
                                                onConfirm: () => onArchiveVendorQuote(quote.id),
                                              })
                                            }
                                            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#e6e8ec] px-2.5 text-xs font-semibold text-[#272422]/70 transition-colors hover:bg-[#f7f8fa] hover:text-[#0a172e]"
                                          >
                                            <Archive className="h-3.5 w-3.5" />
                                            <span>Arsip</span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function QuoteStatusLabel({ status }: { status: Quote['status'] }) {
  if (status === 'approved') {
    return (
      <span className="rounded-md bg-[#d9f0e3] px-2 py-0.5 text-[11px] font-bold text-[#145c39] whitespace-nowrap">
        ACC
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 whitespace-nowrap">
        Gugur
      </span>
    );
  }
  if (status === 'negotiating') {
    return (
      <span className="rounded-md bg-[#fde7c2] px-2 py-0.5 text-[11px] font-bold text-[#0a172e] whitespace-nowrap">
        Negosiasi
      </span>
    );
  }
  if (status === 'waiting') {
    return (
      <span className="rounded-md bg-[#f7f8fa] border border-[#d6dae2] px-2 py-0.5 text-[11px] font-semibold text-[#272422]/75 whitespace-nowrap">
        Menunggu Harga
      </span>
    );
  }
  return (
    <span className="rounded-md bg-[#fde7c2]/70 px-2 py-0.5 text-[11px] font-bold text-[#0a172e] whitespace-nowrap">
      Penawaran Masuk
    </span>
  );
}
