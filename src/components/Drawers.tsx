import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import {
  formatRupiahCompact,
  formatRupiahFull,
  normalizeWhatsAppUrl,
  parseRupiahInput,
  sanitizeExternalUrl,
} from '../lib/formatters';
import type {
  Category,
  ConfirmDialogState,
  DrawerState,
  Project,
  Quote,
  QuoteStatus,
  Vendor,
} from '../types/procurement';
import { SearchableSelect } from './SearchableSelect';
import { SlideOverDrawer } from './SlideOverDrawer';

interface DrawersProps {
  drawer: DrawerState;
  onClose: () => void;
  categories: Category[];
  projects: Project[];
  vendors: Vendor[];
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onSaveProject: (input: {
    id?: string;
    name: string;
    comparisonSheetUrl: string;
    attachment?: File;
  }) => Promise<void>;
  onSaveVendor: (input: {
    id?: string;
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => Promise<void>;
  onSaveQuote: (input: {
    id?: string;
    vendorId: string;
    projectId: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
    attachment?: File;
  }) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}

type AttachmentMode = 'link' | 'upload';

const ATTACHMENT_ACCEPT = '.pdf,.csv,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png';
const MAX_ATTACHMENT_SIZE_BYTES = 3 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf', 'csv', 'xls', 'xlsx', 'doc', 'docx', 'jpg', 'jpeg', 'png',
]);

function getAttachmentError(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(extension)) {
    return 'Format file tidak didukung. Gunakan PDF, Office, CSV, JPG, atau PNG.';
  }
  if (file.size === 0) {
    return 'File kosong tidak dapat di-upload.';
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return 'Ukuran file maksimal 3 MB.';
  }
  return null;
}

function AttachmentSourceField({
  id,
  label,
  description,
  linkValue,
  onLinkChange,
  mode,
  onModeChange,
  file,
  onFileChange,
  linkPlaceholder,
}: {
  id: string;
  label: string;
  description: string;
  linkValue: string;
  onLinkChange: (value: string) => void;
  mode: AttachmentMode;
  onModeChange: (mode: AttachmentMode) => void;
  file: File | null;
  onFileChange: (file: File | null) => void;
  linkPlaceholder: string;
}) {
  return (
    <div>
      <div className="block text-sm font-semibold text-[#0a172e]">{label}</div>
      <p className="mt-0.5 text-xs text-[#272422]/65">{description}</p>
      <div
        className="mt-2 inline-flex rounded-lg border border-[#d6dae2] bg-[#f7f8fa] p-1"
        role="group"
        aria-label="Pilih cara melampirkan file"
      >
        <button
          type="button"
          aria-pressed={mode === 'link'}
          onClick={() => onModeChange('link')}
          className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
            mode === 'link' ? 'bg-[#033367] text-white shadow-sm' : 'text-[#272422]/75 hover:text-[#0a172e]'
          }`}
        >
          Pakai tautan
        </button>
        <button
          type="button"
          aria-pressed={mode === 'upload'}
          onClick={() => onModeChange('upload')}
          className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
            mode === 'upload' ? 'bg-[#033367] text-white shadow-sm' : 'text-[#272422]/75 hover:text-[#0a172e]'
          }`}
        >
          Upload file
        </button>
      </div>
      {mode === 'link' ? (
        <input
          id={`${id}-url`}
          type="url"
          value={linkValue}
          onChange={(event) => onLinkChange(event.target.value)}
          placeholder={linkPlaceholder}
          className="mt-2 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
        />
      ) : (
        <div className="mt-2">
          <label
            htmlFor={`${id}-file`}
            className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-dashed border-[#d6dae2] bg-white px-3.5 text-sm font-semibold text-[#033367] transition-colors hover:border-[#033367]/60 hover:bg-[#f7f8fa]"
          >
            {file ? 'Ganti file' : 'Pilih file dari perangkat'}
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept={ATTACHMENT_ACCEPT}
            className="sr-only"
            onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
          />
          <p className="mt-1.5 text-xs text-[#272422]/65">
            {file
              ? `${file.name} · ${(file.size / (1024 * 1024)).toFixed(2)} MB`
              : 'PDF, Office, CSV, JPG, atau PNG · Maksimal 3 MB'}
          </p>
        </div>
      )}
    </div>
  );
}

export function Drawers({
  drawer,
  onClose,
  categories,
  projects,
  vendors,
  onAddCategory,
  onDeleteCategory,
  onSaveProject,
  onSaveVendor,
  onSaveQuote,
  onRequestConfirm,
}: DrawersProps) {
  return (
    <>
      <CategoryDrawerForm
        open={drawer.type === 'category'}
        onClose={onClose}
        categories={categories}
        vendors={vendors}
        onAddCategory={onAddCategory}
        onDeleteCategory={onDeleteCategory}
        onRequestConfirm={onRequestConfirm}
      />

      <ProjectDrawerForm
        open={drawer.type === 'project'}
        project={drawer.type === 'project' ? drawer.project : undefined}
        existingProjects={projects}
        onClose={onClose}
        onSaveProject={onSaveProject}
      />

      <VendorDrawerForm
        open={drawer.type === 'vendor'}
        vendor={drawer.type === 'vendor' ? drawer.vendor : undefined}
        categories={categories}
        onClose={onClose}
        onSaveVendor={onSaveVendor}
      />

      <QuoteDrawerForm
        open={drawer.type === 'quote'}
        quote={drawer.type === 'quote' ? drawer.quote : undefined}
        defaultProjectId={drawer.type === 'quote' ? drawer.defaultProjectId : undefined}
        vendors={vendors}
        projects={projects}
        categories={categories}
        onClose={onClose}
        onSaveQuote={onSaveQuote}
      />
    </>
  );
}

function CategoryDrawerForm({
  open,
  onClose,
  categories,
  vendors,
  onAddCategory,
  onDeleteCategory,
  onRequestConfirm,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  vendors: Vendor[];
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setError(null);
    }
  }, [open]);

  const vendorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v) => {
      counts.set(v.categoryId, (counts.get(v.categoryId) ?? 0) + 1);
    });
    return counts;
  }, [vendors]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Nama kategori vendor wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAddCategory(trimmed);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kategori.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title="Kategori Vendor"
      subtitle="Kelola kelompok bidang pekerjaan vendor untuk pengadaan klinik."
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="category-name" className="block text-sm font-semibold text-[#0a172e]">
          Nama Kategori Baru
        </label>
        <div className="flex gap-2">
          <input
            id="category-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Fasad, Signage, MEP"
            className="min-h-[44px] flex-1 rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-[#033367] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e] disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Menyimpan...' : 'Tambah'}
          </button>
        </div>
        {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      </form>

      <div className="mt-7 border-t border-[#e6e8ec] pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0a172e]">Daftar Kategori</h3>
          <span className="text-xs text-[#272422]/60 tabular-nums">{categories.length} kategori</span>
        </div>

        {categories.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#d6dae2] p-5 text-center text-sm text-[#272422]/65">
            Belum ada kategori vendor. Tambahkan kategori pertama di atas.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#e6e8ec] rounded-xl border border-[#e6e8ec]">
            {categories.map((cat) => {
              const count = vendorCounts.get(cat.id) ?? 0;
              return (
                <li
                  key={cat.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#0a172e]">
                      {cat.name}
                    </div>
                    <div className="text-xs text-[#272422]/60 tabular-nums">
                      {count} vendor terdaftar
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={count > 0}
                    title={
                      count > 0
                        ? 'Kategori tidak dapat dihapus karena masih digunakan vendor'
                        : `Hapus kategori ${cat.name}`
                    }
                    onClick={() =>
                      onRequestConfirm({
                        title: 'Hapus Kategori Vendor?',
                        description: `Kategori "${cat.name}" akan dihapus permanen dari daftar.`,
                        confirmLabel: 'Hapus Kategori',
                        tone: 'danger',
                        onConfirm: () => onDeleteCategory(cat.id),
                      })
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e6e8ec] px-3 text-xs font-semibold text-[#272422]/75 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SlideOverDrawer>
  );
}

function ProjectDrawerForm({
  open,
  project,
  existingProjects,
  onClose,
  onSaveProject,
}: {
  open: boolean;
  project?: Project;
  existingProjects: Project[];
  onClose: () => void;
  onSaveProject: (input: {
    id?: string;
    name: string;
    comparisonSheetUrl: string;
    attachment?: File;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [attachmentMode, setAttachmentMode] = useState<AttachmentMode>('link');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(project?.name ?? '');
      setSheetUrl(project?.comparisonSheetUrl ?? '');
      setAttachmentMode('link');
      setAttachmentFile(null);
      setError(null);
    }
  }, [open, project]);

  const duplicateWarning = useMemo(() => {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) return false;
    return existingProjects.some(
      (p) => p.id !== project?.id && p.name.trim().toLowerCase() === trimmed,
    );
  }, [existingProjects, name, project?.id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama proyek wajib diisi.');
      return;
    }

    let finalUrl = '';
    if (attachmentMode === 'link') {
      const trimmedUrl = sheetUrl.trim();
      if (trimmedUrl) {
        const sanitized = sanitizeExternalUrl(trimmedUrl);
        if (!sanitized) {
          setError('Tautan Google Sheets harus berupa URL valid (https://...).');
          return;
        }
        finalUrl = sanitized;
      }
    } else {
      if (!attachmentFile) {
        setError('Pilih file yang akan di-upload.');
        return;
      }
      const attachmentError = getAttachmentError(attachmentFile);
      if (attachmentError) {
        setError(attachmentError);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveProject({
        id: project?.id,
        name: trimmedName,
        comparisonSheetUrl: finalUrl,
        attachment: attachmentMode === 'upload' ? attachmentFile ?? undefined : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan proyek.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={project ? 'Edit Proyek Ekspansi' : 'Tambah Proyek Ekspansi'}
      subtitle="Daftarkan cabang klinik baru beserta tautan atau dokumen perbandingan penawaran."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="project-name" className="block text-sm font-semibold text-[#0a172e]">
            Nama Proyek <span className="text-[#ef8423]">*</span>
          </label>
          <input
            id="project-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: WMC Bintaro, WMC Pluit"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
          {duplicateWarning && (
            <p className="mt-1.5 rounded-lg bg-[#fde7c2]/70 px-3 py-2 text-xs font-medium text-[#0a172e]">
              Nama proyek serupa sudah terdaftar. Pastikan tidak terjadi duplikasi cabang.
            </p>
          )}
        </div>

        <AttachmentSourceField
          id="project-sheet"
          label="File Perbandingan Penawaran"
          description="Opsional. Tempel tautan Google Sheets atau upload dokumen ke folder Google Drive tim."
          linkValue={sheetUrl}
          onLinkChange={setSheetUrl}
          mode={attachmentMode}
          onModeChange={setAttachmentMode}
          file={attachmentFile}
          onFileChange={setAttachmentFile}
          linkPlaceholder="https://docs.google.com/spreadsheets/d/..."
        />

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#e6e8ec] pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#d6dae2] bg-white px-5 text-sm font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#033367] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e] disabled:opacity-60"
          >
            {saving
              ? attachmentMode === 'upload' ? 'Mengunggah & menyimpan...' : 'Menyimpan...'
              : project ? 'Simpan Perubahan' : 'Simpan Proyek'}
          </button>
        </div>
      </form>
    </SlideOverDrawer>
  );
}

function VendorDrawerForm({
  open,
  vendor,
  categories,
  onClose,
  onSaveVendor,
}: {
  open: boolean;
  vendor?: Vendor;
  categories: Category[];
  onClose: () => void;
  onSaveVendor: (input: {
    id?: string;
    name: string;
    categoryId: string;
    newCategoryName?: string;
    pic: string;
    description: string;
    chatContact: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState<string | undefined>(undefined);
  const [pic, setPic] = useState('');
  const [description, setDescription] = useState('');
  const [chatContact, setChatContact] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(vendor?.name ?? '');
      setCategoryId(vendor?.categoryId ?? '');
      setNewCategoryName(undefined);
      setPic(vendor?.pic ?? '');
      setDescription(vendor?.description ?? '');
      setChatContact(vendor?.chatContact ?? '');
      setError(null);
    }
  }, [open, vendor]);

  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: c.id, label: c.name })),
    [categories],
  );

  const previewWaUrl = useMemo(() => normalizeWhatsAppUrl(chatContact), [chatContact]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama vendor wajib diisi.');
      return;
    }
    if (!categoryId && !newCategoryName) {
      setError('Kategori vendor wajib dipilih atau dibuat baru.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveVendor({
        id: vendor?.id,
        name: trimmedName,
        categoryId,
        newCategoryName,
        pic: pic.trim(),
        description: description.trim(),
        chatContact: chatContact.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data vendor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={vendor ? 'Edit Data Vendor' : 'Tambah Vendor Baru'}
      subtitle="Catat informasi rekanan beserta kategori pekerjaan dan kontak WhatsApp PIC."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="vendor-name" className="block text-sm font-semibold text-[#0a172e]">
            Nama Vendor <span className="text-[#ef8423]">*</span>
          </label>
          <input
            id="vendor-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: CV Kawan Kita Glass"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
        </div>

        <div>
          <label htmlFor="vendor-category" className="block text-sm font-semibold text-[#0a172e]">
            Kategori Vendor <span className="text-[#ef8423]">*</span>
          </label>
          <p className="mt-0.5 mb-1.5 text-xs text-[#272422]/65">
            Pilih kategori yang tersedia atau ketik nama baru untuk langsung membuatnya.
          </p>
          <SearchableSelect
            id="vendor-category"
            options={categoryOptions}
            value={categoryId}
            customCreateValue={newCategoryName}
            onChange={(val, custom) => {
              setCategoryId(val);
              setNewCategoryName(custom);
            }}
            placeholder="Pilih atau ketik kategori..."
            searchPlaceholder="Cari atau ketik kategori baru..."
            allowCreate
          />
        </div>

        <div>
          <label htmlFor="vendor-pic" className="block text-sm font-semibold text-[#0a172e]">
            Kontak / PIC
          </label>
          <input
            id="vendor-pic"
            type="text"
            value={pic}
            onChange={(e) => setPic(e.target.value)}
            placeholder="Opsional, mis. Pak Franky"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
        </div>

        <div>
          <label htmlFor="vendor-description" className="block text-sm font-semibold text-[#0a172e]">
            Deskripsi
          </label>
          <p className="mt-0.5 text-xs text-[#272422]/65">
            Spesialisasi pekerjaan, riwayat kualitas, atau catatan evaluasi vendor.
          </p>
          <textarea
            id="vendor-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Spesialis pintu aluminium dan kaca tempered, pengerjaan rapi dan tepat waktu."
            className="mt-1.5 w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 py-2.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
        </div>

        <div>
          <label htmlFor="vendor-chat" className="block text-sm font-semibold text-[#0a172e]">
            Chat Vendor (WhatsApp)
          </label>
          <p className="mt-0.5 text-xs text-[#272422]/65">
            Nomor WhatsApp (0812...) atau tautan chat langsung untuk tombol hubungi vendor.
          </p>
          <input
            id="vendor-chat"
            type="text"
            value={chatContact}
            onChange={(e) => setChatContact(e.target.value)}
            placeholder="0812-3456-7890 atau https://wa.me/..."
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
          {previewWaUrl && (
            <a
              href={previewWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#033367] hover:underline"
            >
              <span>Pratinjau tautan WhatsApp</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#e6e8ec] pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#d6dae2] bg-white px-5 text-sm font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#033367] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e] disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : vendor ? 'Simpan Perubahan' : 'Simpan Vendor'}
          </button>
        </div>
      </form>
    </SlideOverDrawer>
  );
}

function QuoteDrawerForm({
  open,
  quote,
  defaultProjectId,
  vendors,
  projects,
  categories,
  onClose,
  onSaveQuote,
}: {
  open: boolean;
  quote?: Quote;
  defaultProjectId?: string;
  vendors: Vendor[];
  projects: Project[];
  categories: Category[];
  onClose: () => void;
  onSaveQuote: (input: {
    id?: string;
    vendorId: string;
    projectId: string;
    amount: number | null;
    status: QuoteStatus;
    notes: string;
    originalQuoteUrl: string;
    attachment?: File;
  }) => Promise<void>;
}) {
  const [vendorId, setVendorId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [originalQuoteUrl, setOriginalQuoteUrl] = useState('');
  const [attachmentMode, setAttachmentMode] = useState<AttachmentMode>('link');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [status, setStatus] = useState<QuoteStatus>('submitted');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  useEffect(() => {
    if (open) {
      setVendorId(quote?.vendorId ?? '');
      setProjectId(quote?.projectId ?? defaultProjectId ?? '');
      setAmountInput(quote?.amount !== null && quote?.amount !== undefined ? String(quote.amount) : '');
      setNotes(quote?.notes ?? '');
      setOriginalQuoteUrl(quote?.originalQuoteUrl ?? '');
      setAttachmentMode('link');
      setAttachmentFile(null);
      setStatus(quote?.status === 'approved' || quote?.status === 'rejected' ? 'submitted' : quote?.status ?? 'submitted');
      setError(null);
    }
  }, [open, quote, defaultProjectId]);

  const vendorOptions = useMemo(
    () =>
      vendors.map((v) => ({
        value: v.id,
        label: v.name,
        sublabel: categoryMap.get(v.categoryId) || 'Tanpa kategori',
      })),
    [vendors, categoryMap],
  );

  const projectOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.name,
      })),
    [projects],
  );

  const parsedAmount = useMemo(() => parseRupiahInput(amountInput), [amountInput]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!vendorId) {
      setError('Vendor wajib dipilih.');
      return;
    }
    if (!projectId) {
      setError('Proyek wajib dipilih.');
      return;
    }

    if (amountInput.trim() && parsedAmount === null) {
      setError('Format nilai penawaran tidak dikenali. Gunakan angka Rupiah (mis. 1720000000 atau 1,72 M).');
      return;
    }

    let finalQuoteUrl = '';
    if (attachmentMode === 'link') {
      if (originalQuoteUrl.trim()) {
        const sanitized = sanitizeExternalUrl(originalQuoteUrl.trim());
        if (!sanitized) {
          setError('Link dokumen penawaran asli harus berupa URL valid (https://...).');
          return;
        }
        finalQuoteUrl = sanitized;
      }
    } else {
      if (!attachmentFile) {
        setError('Pilih file yang akan di-upload.');
        return;
      }
      const attachmentError = getAttachmentError(attachmentFile);
      if (attachmentError) {
        setError(attachmentError);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveQuote({
        id: quote?.id,
        vendorId,
        projectId,
        amount: parsedAmount,
        status,
        notes: notes.trim(),
        originalQuoteUrl: finalQuoteUrl,
        attachment: attachmentMode === 'upload' ? attachmentFile ?? undefined : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan penawaran.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={quote ? 'Edit Penawaran Vendor' : 'Tambah Penawaran Vendor'}
      subtitle="Masukkan nominal penawaran harga dalam Rupiah beserta status kelengkapan dokumennya."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="quote-vendor" className="block text-sm font-semibold text-[#0a172e]">
            Vendor <span className="text-[#ef8423]">*</span>
          </label>
          <div className="mt-1.5">
            <SearchableSelect
              id="quote-vendor"
              options={vendorOptions}
              value={vendorId}
              disabled={Boolean(quote)}
              onChange={(val) => setVendorId(val)}
              placeholder="Pilih vendor..."
              searchPlaceholder="Cari nama vendor atau kategori..."
              emptyText="Vendor tidak ditemukan. Tambahkan vendor terlebih dahulu."
            />
          </div>
        </div>

        <div>
          <label htmlFor="quote-project" className="block text-sm font-semibold text-[#0a172e]">
            Proyek <span className="text-[#ef8423]">*</span>
          </label>
          <div className="mt-1.5">
            <SearchableSelect
              id="quote-project"
              options={projectOptions}
              value={projectId}
              disabled={Boolean(quote)}
              onChange={(val) => setProjectId(val)}
              placeholder="Pilih proyek ekspansi..."
              searchPlaceholder="Cari nama proyek..."
              emptyText="Proyek belum tersedia. Tambahkan proyek terlebih dahulu."
            />
          </div>
        </div>

        <div>
          <label htmlFor="quote-amount" className="block text-sm font-semibold text-[#0a172e]">
            Nilai Penawaran (Rupiah)
          </label>
          <p className="mt-0.5 text-xs text-[#272422]/65">
            Contoh: 1720000000, 640 jt, atau 1,72 M. Boleh dikosongkan jika masih menunggu harga.
          </p>
          <input
            id="quote-amount"
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="Contoh: 17.600.000 atau 1,72 M"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] tabular-nums placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
          {parsedAmount !== null && (
            <div className="mt-1.5 flex items-center justify-between rounded-lg bg-[#f7f8fa] px-3 py-2 text-xs text-[#0a172e] tabular-nums">
              <span>Nominal terformat:</span>
              <span className="font-bold">
                {formatRupiahFull(parsedAmount)} ({formatRupiahCompact(parsedAmount)})
              </span>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="quote-status" className="block text-sm font-semibold text-[#0a172e]">
            Status Penawaran
          </label>
          <select
            id="quote-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as QuoteStatus)}
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm font-medium text-[#0a172e] focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          >
            <option value="submitted">Penawaran Sudah Masuk</option>
            <option value="waiting">Menunggu Penawaran Vendor</option>
            <option value="negotiating">Sedang Negosiasi</option>
          </select>
        </div>

        <div>
          <label htmlFor="quote-notes" className="block text-sm font-semibold text-[#0a172e]">
            Catatan
          </label>
          <input
            id="quote-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opsional, mis. Sudah termasuk instalasi & garansi 1 tahun"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d6dae2] bg-white px-3.5 text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:border-[#033367] focus:outline-none focus:ring-2 focus:ring-[#033367]/15"
          />
        </div>

        <AttachmentSourceField
          id="quote-doc"
          label="Dokumen Penawaran Asli"
          description="Opsional. Tempel tautan atau upload dokumen ke folder Google Drive tim agar Approver dapat meninjaunya."
          linkValue={originalQuoteUrl}
          onLinkChange={setOriginalQuoteUrl}
          mode={attachmentMode}
          onModeChange={setAttachmentMode}
          file={attachmentFile}
          onFileChange={setAttachmentFile}
          linkPlaceholder="https://drive.google.com/..."
        />

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#e6e8ec] pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#d6dae2] bg-white px-5 text-sm font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#033367] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0a172e] disabled:opacity-60"
          >
            {saving
              ? attachmentMode === 'upload' ? 'Mengunggah & menyimpan...' : 'Menyimpan...'
              : quote ? 'Simpan Perubahan' : 'Simpan Penawaran'}
          </button>
        </div>
      </form>
    </SlideOverDrawer>
  );
}
