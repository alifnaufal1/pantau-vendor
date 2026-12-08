export function normalizeText(raw: unknown): string {
  return raw === null || raw === undefined ? '' : String(raw).trim();
}

export function parseRupiahInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  const withoutPrefix = cleaned.replace(/^rp\.?\s*/i, '').trim();

  // Support Indonesian compact suffixes: "1,72 m", "640 jt", "250 rb"
  const suffixMatch = withoutPrefix.match(/^([\d.,]+)\s*(m|miliar|milyar|jt|juta|rb|ribu)$/i);
  if (suffixMatch) {
    const numericPart = suffixMatch[1].replace(/\./g, '').replace(',', '.');
    const base = Number(numericPart);
    if (!Number.isFinite(base) || base < 0) return null;
    const unit = suffixMatch[2].toLowerCase();
    if (unit === 'm' || unit === 'miliar' || unit === 'milyar') {
      return Math.round(base * 1_000_000_000);
    }
    if (unit === 'jt' || unit === 'juta') {
      return Math.round(base * 1_000_000);
    }
    if (unit === 'rb' || unit === 'ribu') {
      return Math.round(base * 1_000);
    }
  }

  // Standard integer / dotted Indonesian number format: "1.720.000.000" or "1720000000"
  const digitsOnly = withoutPrefix.replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const value = Number(digitsOnly);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

export function formatRupiahFull(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 'Belum ada nominal';
  }
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

export function formatRupiahCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '—';
  }
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    const val = (amount / 1_000_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 2,
    });
    return `Rp ${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (amount / 1_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 2,
    });
    return `Rp ${val} jt`;
  }
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

export function sanitizeExternalUrl(raw: unknown): string | null {
  const trimmed = normalizeText(raw);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeWhatsAppUrl(raw: unknown): string | null {
  const trimmed = normalizeText(raw);
  if (!trimmed) return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return sanitizeExternalUrl(trimmed);
  }

  if (trimmed.toLowerCase().startsWith('wa.me/')) {
    return sanitizeExternalUrl(`https://${trimmed}`);
  }

  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;

  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`;
  }
  return `https://wa.me/${normalized}`;
}

export function formatShortDateId(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
