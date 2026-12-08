import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { normalizeText } from '../lib/formatters';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  id?: string;
  options: SelectOption[];
  value: string;
  customCreateValue?: string;
  onChange: (value: string, customNewLabel?: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCreate?: boolean;
  disabled?: boolean;
}

export function SearchableSelect({
  id,
  options,
  value,
  customCreateValue,
  onChange,
  placeholder,
  searchPlaceholder = 'Ketik untuk mencari...',
  emptyText = 'Data tidak ditemukan.',
  allowCreate = false,
  disabled = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        normalizeText(opt.label).toLowerCase().includes(q) ||
        (normalizeText(opt.sublabel).toLowerCase().includes(q)),
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(
    () =>
      trimmedQuery.length > 0 &&
      options.some((opt) => normalizeText(opt.label).toLowerCase() === trimmedQuery.toLowerCase()),
    [options, trimmedQuery],
  );

  const displayLabel = selectedOption
    ? selectedOption.label
    : customCreateValue
      ? `${customCreateValue} (kategori baru)`
      : '';

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#033367] disabled:cursor-not-allowed disabled:bg-[#f7f8fa] ${
          open ? 'border-[#033367] ring-2 ring-[#033367]/15' : 'border-[#d6dae2] hover:border-[#033367]/50'
        }`}
      >
        <span className={displayLabel ? 'truncate font-medium text-[#0a172e]' : 'truncate text-[#272422]/50'}>
          {displayLabel || placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#272422]/50 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-[#d6dae2] bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-[#e6e8ec] px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-[#272422]/50" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm text-[#0a172e] placeholder:text-[#272422]/45 focus:outline-none"
            />
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value, undefined);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-[#033367] text-white'
                      : 'text-[#272422] hover:bg-[#f7f8fa]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{opt.label}</div>
                    {opt.sublabel && (
                      <div
                        className={`truncate text-xs ${
                          isSelected ? 'text-white/75' : 'text-[#272422]/60'
                        }`}
                      >
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}

            {allowCreate && trimmedQuery && !hasExactMatch && (
              <button
                type="button"
                onClick={() => {
                  onChange('', trimmedQuery);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 border-t border-[#e6e8ec] bg-[#fde7c2]/55 px-3.5 py-2.5 text-left text-sm font-semibold text-[#0a172e] transition-colors hover:bg-[#fde7c2]"
              >
                <Plus className="h-4 w-4 shrink-0 text-[#ef8423]" />
                <span className="truncate">Buat kategori baru &ldquo;{trimmedQuery}&rdquo;</span>
              </button>
            )}

            {filteredOptions.length === 0 && (!allowCreate || !trimmedQuery) && (
              <div className="px-3.5 py-4 text-center text-sm text-[#272422]/60">
                {emptyText}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
