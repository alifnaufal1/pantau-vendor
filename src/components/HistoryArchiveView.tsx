import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  formatRupiahCompact,
  formatRupiahFull,
  formatShortDateId,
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

interface HistoryArchiveViewProps {
  role: UserRole;
  projects: Project[];
  categories: Category[];
  vendors: Vendor[];
  quotes: Quote[];
  selectedCategoryId: string;
  onUnarchivePackage: (projectId: string, categoryId: string) => Promise<void>;
  onUnarchiveProject: (projectId: string) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

export function HistoryArchiveView({
  role,
  projects,
  categories,
  vendors,
  quotes,
  selectedCategoryId,
  onUnarchivePackage,
  onUnarchiveProject,
  onRequestConfirm,
}: HistoryArchiveViewProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [hiddenProjectIds, setHiddenProjectIds] = useState<Set<string>>(new Set());

  const isApprover = role === 'approver';

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const vendorMap = useMemo(() => {
    const map = new Map<string, Vendor>();
    vendors.forEach((v) => map.set(v.id, v));
    return map;
  }, [vendors]);

  const quotesByProject = useMemo(() => {
    const map = new Map<string, Quote[]>();
    quotes.forEach((quote) => {
      const projectQuotes = map.get(quote.projectId) ?? [];
      projectQuotes.push(quote);
      map.set(quote.projectId, projectQuotes);
    });
    return map;
  }, [quotes]);

  const archivedProjects = useMemo(() => {
    return projects
      .map((project) => {
        const isProjectArchived = Boolean(project.archivedAt);
        const projectQuotes = quotesByProject.get(project.id) ?? [];
        const projQuotes = isProjectArchived
          ? projectQuotes
          : projectQuotes.filter((quote) => Boolean(quote.archivedAt));
        if (!isProjectArchived && projQuotes.length === 0) return null;

        const packageMap = new Map<string, Quote[]>();
        projQuotes.forEach((q) => {
          if (selectedCategoryId !== 'all' && q.categoryId !== selectedCategoryId) {
            return;
          }
          const existing = packageMap.get(q.categoryId) ?? [];
          existing.push(q);
          packageMap.set(q.categoryId, existing);
        });

        const packages = Array.from(packageMap.entries()).map(([categoryId, pkgQuotes]) => {
          const sorted = [...pkgQuotes].sort((a, b) => {
            if (a.status === 'approved' && b.status !== 'approved') return -1;
            if (b.status === 'approved' && a.status !== 'approved') return 1;
            if (a.amount !== null && b.amount !== null) return a.amount - b.amount;
            return 0;
          });
          const approvedQuote = sorted.find((q) => q.status === 'approved') ?? null;
          const archivedAt = sorted.find((q) => q.archivedAt)?.archivedAt ?? null;

          return {
            categoryId,
            categoryName: categoryMap.get(categoryId) ?? 'Kategori Lainnya',
            quotes: sorted,
            approvedQuote,
            archivedAt,
          };
        });

        packages.sort((a, b) => a.categoryName.localeCompare(b.categoryName, 'id'));

        const totalApprovedValue = projQuotes
          .filter((q) => q.status === 'approved' && q.amount !== null)
          .reduce((sum, q) => sum + (q.amount ?? 0), 0);

        const totalPackageCount = new Set(projQuotes.map((q) => q.categoryId)).size;
        const selectedVendorCount = projQuotes.filter((q) => q.status === 'approved').length;

        return {
          project,
          isProjectArchived,
          packages,
          totalPackageCount,
          selectedVendorCount,
          totalApprovedValue,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [projects, quotesByProject, selectedCategoryId, categoryMap]);

  const searchableArchived = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return archivedProjects;
    return archivedProjects.filter((item) => item.project.name.toLowerCase().includes(q));
  }, [archivedProjects, projectSearch]);

  const visibleArchived = useMemo(() => {
    return archivedProjects.filter((item) => {
      if (hiddenProjectIds.has(item.project.id)) return false;
      if (selectedCategoryId !== 'all' && item.packages.length === 0) return false;
      return true;
    });
  }, [archivedProjects, hiddenProjectIds, selectedCategoryId]);

  const toggleProjectVisibility = (projectId: string) => {
    setHiddenProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  if (archivedProjects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#d6dae2] bg-white px-6 py-14 text-center">
        <h3 className="text-base font-bold text-[#0a172e]">Belum Ada Riwayat Arsip</h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#272422]/70">
          Proyek dan paket yang diarsipkan pengguna akan tersimpan di sini sebagai dokumentasi historis. Arsip vendor individual tetap berada di Per Proyek.
        </p>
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
            <span>Pilih Proyek Arsip yang Ditampilkan</span>
            <span className="font-normal text-[#272422]/60 tabular-nums">
              · {archivedProjects.filter((item) => !hiddenProjectIds.has(item.project.id)).length} dari {archivedProjects.length} proyek tampil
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
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Cari proyek arsip..."
                  className="min-h-[40px] w-full rounded-lg border border-[#d6dae2] bg-white pl-9 pr-3 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHiddenProjectIds(new Set())}
                  className="min-h-[40px] rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#0a172e] hover:bg-[#f7f8fa] whitespace-nowrap"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setHiddenProjectIds(new Set(archivedProjects.map((a) => a.project.id)))}
                  className="min-h-[40px] rounded-lg border border-[#d6dae2] bg-white px-3.5 text-xs font-semibold text-[#272422]/75 hover:bg-[#f7f8fa] whitespace-nowrap"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {searchableArchived.map(({ project, totalPackageCount }) => {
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
                      {totalPackageCount} paket
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-[#272422]/70">
        Proyek dan paket yang diarsipkan dapat dikembalikan sesuai izin pengguna. Arsip vendor individual tidak ditampilkan di History.
      </p>

      {visibleArchived.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6dae2] bg-white px-6 py-10 text-center text-sm text-[#272422]/65">
          Tidak ada proyek arsip yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-8">
          {visibleArchived.map((item) => {
            const safeSheetUrl = sanitizeExternalUrl(item.project.comparisonSheetUrl);

            return (
              <section key={item.project.id} className="space-y-3">
                <div className="flex flex-col gap-3 border-b border-[#0a172e]/15 pb-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="text-lg font-bold tracking-tight text-[#0a172e]">
                      {item.project.name}
                    </h3>
                    <span className="text-xs text-[#272422]/65 tabular-nums">
                      {item.isProjectArchived
                        ? 'Proyek diarsipkan'
                        : `${item.totalPackageCount} paket diarsipkan`} · {item.selectedVendorCount} vendor terpilih ·{' '}
                      <strong className="font-semibold text-[#0a172e]">
                        {formatRupiahCompact(item.totalApprovedValue)}
                      </strong>
                    </span>
                    {item.project.archivedAt && (
                      <span className="text-xs text-[#272422]/60 tabular-nums">
                        · Diarsipkan {formatShortDateId(item.project.archivedAt)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {safeSheetUrl && (
                      <a
                        href={safeSheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] self-start items-center gap-1.5 rounded-lg border border-[#033367]/25 bg-white px-3 text-xs font-semibold text-[#033367] transition-colors hover:bg-[#033367]/5 whitespace-nowrap"
                      >
                        <span>Sheet Perbandingan</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {item.isProjectArchived && !isApprover && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: 'Kembalikan Proyek ke Aktif?',
                            description: `Proyek "${item.project.name}" akan dikembalikan ke daftar proyek aktif.`,
                            confirmLabel: 'Kembalikan Proyek',
                            tone: 'accent',
                            onConfirm: () => onUnarchiveProject(item.project.id),
                          })
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3 text-xs font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Kembalikan Proyek</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  {item.packages.map((pkg) => (
                    <div
                      key={`${item.project.id}-${pkg.categoryId}`}
                      className="overflow-hidden rounded-xl border border-[#e6e8ec] bg-white"
                    >
                      <div className="flex flex-col gap-2 border-b border-[#e6e8ec] bg-[#f7f8fa] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h4 className="text-sm font-bold text-[#0a172e]">
                            {pkg.categoryName}
                          </h4>
                          {pkg.approvedQuote && (
                            <span className="text-xs font-semibold text-[#145c39]">
                              · Terpilih: {vendorMap.get(pkg.approvedQuote.vendorId)?.name ?? 'Vendor'}
                            </span>
                          )}
                          {pkg.archivedAt && (
                            <span className="text-xs text-[#272422]/60 tabular-nums">
                              · Diarsipkan {formatShortDateId(pkg.archivedAt)}
                            </span>
                          )}
                        </div>

                        {isApprover && pkg.archivedAt && (
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Kembalikan ke Proyek Aktif?',
                                description: `Paket "${pkg.categoryName}" pada proyek "${item.project.name}" akan dikembalikan ke daftar proyek aktif.`,
                                confirmLabel: 'Kembalikan ke Aktif',
                                tone: 'accent',
                                onConfirm: () =>
                                  onUnarchivePackage(item.project.id, pkg.categoryId),
                              })
                            }
                            className="inline-flex min-h-[34px] self-start items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3 text-xs font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Kembalikan ke Aktif</span>
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-[#e6e8ec]">
                        {pkg.quotes.map((quote) => {
                          const vendor = vendorMap.get(quote.vendorId);
                          const isApproved = quote.status === 'approved';
                          const quoteDocUrl = sanitizeExternalUrl(quote.originalQuoteUrl);

                          return (
                            <div
                              key={quote.id}
                              className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                                isApproved ? 'bg-[#eaf6ef]' : 'opacity-75'
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                  <span
                                    className={`text-sm font-bold ${
                                      isApproved
                                        ? 'text-[#0a172e]'
                                        : 'line-through text-[#272422]/65'
                                    }`}
                                  >
                                    {vendor?.name ?? 'Vendor tidak ditemukan'}
                                  </span>
                                  {isApproved ? (
                                    <span className="rounded-md bg-[#d9f0e3] px-2 py-0.5 text-[11px] font-bold text-[#145c39] whitespace-nowrap">
                                      ACC
                                    </span>
                                  ) : (
                                    <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 whitespace-nowrap">
                                      Gugur
                                    </span>
                                  )}
                                  {isApproved && quote.approvedAt && (
                                    <span className="text-xs text-[#272422]/60 tabular-nums">
                                      disetujui {formatShortDateId(quote.approvedAt)}
                                    </span>
                                  )}
                                  {quoteDocUrl && (
                                    <a
                                      href={quoteDocUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#033367] hover:underline"
                                    >
                                      <span>Buka Penawaran Asli</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                                {quote.notes && (
                                  <p className="text-xs text-[#272422]/70">{quote.notes}</p>
                                )}
                              </div>

                              <div
                                title={formatRupiahFull(quote.amount)}
                                className={`text-sm font-bold tabular-nums sm:text-right ${
                                  isApproved ? 'text-[#0a172e]' : 'text-[#272422]/60'
                                }`}
                              >
                                {quote.amount !== null
                                  ? formatRupiahFull(quote.amount)
                                  : 'Nominal tidak dicatat'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
