import { useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { normalizeText, normalizeWhatsAppUrl } from '../lib/formatters';
import type {
  Category,
  ConfirmDialogState,
  Project,
  Quote,
  Vendor,
  VendorHistorySummary,
} from '../types/procurement';

interface VendorsTableViewProps {
  vendors: Vendor[];
  categories: Category[];
  projects: Project[];
  quotes: Quote[];
  vendorHistorySummaries?: VendorHistorySummary[];
  selectedCategoryId: string;
  onAddVendor: () => void;
  onEditVendor: (vendor: Vendor) => void;
  onDeleteVendor: (vendorId: string) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

export function VendorsTableView({
  vendors,
  categories,
  projects,
  quotes,
  vendorHistorySummaries = [],
  selectedCategoryId,
  onAddVendor,
  onEditVendor,
  onDeleteVendor,
  onRequestConfirm,
}: VendorsTableViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const archivedProjectIds = useMemo(
    () => new Set(projects.filter((project) => Boolean(project.archivedAt)).map((project) => project.id)),
    [projects],
  );

  const quotesByVendor = useMemo(() => {
    const map = new Map<string, Quote[]>();
    quotes.forEach((quote) => {
      const vendorQuotes = map.get(quote.vendorId) ?? [];
      vendorQuotes.push(quote);
      map.set(quote.vendorId, vendorQuotes);
    });
    return map;
  }, [quotes]);

  const vendorHistoryMap = useMemo(
    () => new Map(vendorHistorySummaries.map((summary) => [summary.vendorId, summary])),
    [vendorHistorySummaries],
  );

  const enrichedVendors = useMemo(() => {
    return vendors.map((vendor) => {
      const vendorName = normalizeText(vendor.name);
      const vendorPic = normalizeText(vendor.pic);
      const vendorDescription = normalizeText(vendor.description);
      const vendorQuotes = quotesByVendor.get(vendor.id) ?? [];
      const historySummary = vendorHistoryMap.get(vendor.id);
      const activeVendorQuotes = vendorQuotes.filter(
        (q) => !q.archivedAt && !archivedProjectIds.has(q.projectId),
      );
      const approvedProjectIds = new Set(
        historySummary?.approvedProjectIds ??
          vendorQuotes.filter((q) => q.status === 'approved').map((q) => q.projectId),
      );
      const approvedProjects = Array.from(
        new Set(
          Array.from(approvedProjectIds)
            .map((projectId) => projectMap.get(projectId))
            .filter((name): name is string => Boolean(name)),
        ),
      );
      const ongoingQuoteCount = activeVendorQuotes.filter(
        (q) => q.status !== 'approved' && q.status !== 'rejected',
      ).length;
      const archivedUnchosenCount =
        historySummary?.archivedUnchosenCount ??
        vendorQuotes.filter(
          (q) =>
            (Boolean(q.archivedAt) || archivedProjectIds.has(q.projectId)) &&
            q.status !== 'approved',
        ).length;

      return {
        vendor,
        vendorName,
        vendorPic,
        vendorDescription,
        categoryName: categoryMap.get(vendor.categoryId) ?? 'Tanpa Kategori',
        approvedProjects,
        ongoingQuoteCount,
        archivedUnchosenCount,
        activeQuoteTotal: activeVendorQuotes.length,
      };
    });
  }, [vendors, quotesByVendor, categoryMap, projectMap, archivedProjectIds, vendorHistoryMap]);

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedVendors.filter((item) => {
      if (selectedCategoryId !== 'all' && item.vendor.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const inName = item.vendorName.toLowerCase().includes(q);
      const inCat = normalizeText(item.categoryName).toLowerCase().includes(q);
      const inPic = item.vendorPic.toLowerCase().includes(q);
      const inDesc = item.vendorDescription.toLowerCase().includes(q);
      const inProjects = item.approvedProjects.some((p) => normalizeText(p).toLowerCase().includes(q));
      return inName || inCat || inPic || inDesc || inProjects;
    });
  }, [enrichedVendors, selectedCategoryId, searchQuery]);

  if (vendors.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#d6dae2] bg-white px-6 py-14 text-center">
        <h3 className="text-base font-bold text-[#0a172e]">Belum Ada Vendor Terdaftar</h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#272422]/70">
          Daftarkan vendor ekspansi beserta kategori pekerjaan dan kontak PIC agar dapat diajukan pada penawaran proyek.
        </p>
        <button
          type="button"
          onClick={onAddVendor}
          className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#033367] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Vendor Pertama</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#272422]/45" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama vendor, kategori, PIC, atau proyek..."
          className="min-h-[44px] w-full rounded-xl border border-[#d6dae2] bg-white pl-10 pr-4 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
        />
      </div>

      <p className="text-xs text-[#272422]/70 tabular-nums">
        Menampilkan {filteredVendors.length} dari {vendors.length} vendor terdaftar. Kolom proyek terpilih diperbarui otomatis dari penawaran yang telah disetujui.
      </p>

      {filteredVendors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6dae2] bg-white px-6 py-10 text-center text-sm text-[#272422]/65">
          Tidak ada vendor yang sesuai dengan pencarian Anda.
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-[#e6e8ec] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e6e8ec] bg-[#f7f8fa] text-xs font-semibold text-[#272422]/70">
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Kontak &amp; Chat</th>
                    <th className="px-4 py-3">Proyek Terpilih &amp; Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e8ec]">
                  {filteredVendors.map((item) => {
                    const waUrl = normalizeWhatsAppUrl(item.vendor.chatContact);
                    return (
                      <tr key={item.vendor.id} className="transition-colors hover:bg-[#f7f8fa]/70">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-bold text-[#0a172e]">{item.vendorName || 'Vendor Tanpa Nama'}</div>
                          {item.vendorDescription && (
                            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#272422]/70">
                              {item.vendorDescription}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top font-medium text-[#272422]">
                          {item.categoryName}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="space-y-1">
                            <div className="text-sm text-[#272422]">
                              {item.vendorPic || <span className="text-[#272422]/45">—</span>}
                            </div>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>Chat WhatsApp</span>
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="space-y-1.5">
                            {item.approvedProjects.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {item.approvedProjects.map((projectName) => (
                                  <span
                                    key={projectName}
                                    className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800"
                                  >
                                    {projectName}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs italic text-[#272422]/55">
                                Belum pernah terpilih
                              </span>
                            )}
                            <div className="flex flex-wrap gap-x-2 text-xs text-[#272422]/65 tabular-nums">
                              {item.ongoingQuoteCount > 0 && (
                                <span>{item.ongoingQuoteCount} penawaran berjalan</span>
                              )}
                              {item.archivedUnchosenCount > 0 && (
                                <span>{item.archivedUnchosenCount} riwayat arsip</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditVendor(item.vendor)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-2.5 text-xs font-semibold text-[#0a172e] transition-colors hover:bg-[#f7f8fa]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestConfirm({
                                  title: `Hapus Vendor ${item.vendor.name}?`,
                                  description:
                                    item.activeQuoteTotal > 0
                                      ? `Vendor ini memiliki ${item.activeQuoteTotal} penawaran aktif. Menghapus vendor akan turut menghapus penawaran aktifnya.`
                                      : 'Data vendor ini akan dihapus permanen dari daftar.',
                                  confirmLabel: 'Hapus Vendor',
                                  tone: 'danger',
                                  onConfirm: () => onDeleteVendor(item.vendor.id),
                                })
                              }
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#e6e8ec] bg-white px-2.5 text-xs font-semibold text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {filteredVendors.map((item) => {
              const waUrl = normalizeWhatsAppUrl(item.vendor.chatContact);
              return (
                <div
                  key={item.vendor.id}
                  className="rounded-xl border border-[#e6e8ec] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[#0a172e]">{item.vendorName || 'Vendor Tanpa Nama'}</div>
                      <div className="mt-0.5 text-xs text-[#272422]/65">
                        {item.categoryName}
                        {item.vendorPic ? ` · PIC: ${item.vendorPic}` : ''}
                      </div>
                    </div>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Chat</span>
                      </a>
                    )}
                  </div>

                  {item.vendorDescription && (
                    <p className="text-xs leading-relaxed text-[#272422]/75">
                      {item.vendorDescription}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {item.approvedProjects.length > 0 ? (
                      item.approvedProjects.map((projectName) => (
                        <span
                          key={projectName}
                          className="rounded-md bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800"
                        >
                          {projectName}
                        </span>
                      ))
                    ) : (
                      <span className="italic text-[#272422]/55">Belum pernah terpilih</span>
                    )}
                    {item.ongoingQuoteCount > 0 && (
                      <span className="text-[#272422]/65 tabular-nums">
                        · {item.ongoingQuoteCount} penawaran berjalan
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-[#e6e8ec] pt-3">
                    <button
                      type="button"
                      onClick={() => onEditVendor(item.vendor)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#d6dae2] bg-white px-3 text-xs font-semibold text-[#0a172e]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestConfirm({
                          title: `Hapus Vendor ${item.vendor.name}?`,
                          description:
                            item.activeQuoteTotal > 0
                              ? `Vendor ini memiliki ${item.activeQuoteTotal} penawaran aktif. Menghapus vendor akan turut menghapus penawaran aktifnya.`
                              : 'Data vendor ini akan dihapus permanen dari daftar.',
                          confirmLabel: 'Hapus Vendor',
                          tone: 'danger',
                          onConfirm: () => onDeleteVendor(item.vendor.id),
                        })
                      }
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 px-3 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
