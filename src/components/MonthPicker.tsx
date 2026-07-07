import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface MonthPickerProps {
  value: string; // YYYY-MM
  onChange: (month: string) => void;
  className?: string;
}

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// Início oficial dos rankings: abril/2026
const MIN_YEAR = 2026;
const MIN_MONTH = 4; // abril

function isValidKey(k: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(k);
}

function parseKey(k: string): { year: number; month: number } {
  if (!isValidKey(k)) {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  const [y, m] = k.split('-').map(Number);
  return { year: y, month: m };
}

function formatLabel(key: string): string {
  if (!isValidKey(key)) return 'Selecionar';
  const { year, month } = parseKey(key);
  return `${MONTHS_PT[month - 1]} de ${year}`;
}

function buildKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function isBeforeMin(year: number, month: number): boolean {
  if (year < MIN_YEAR) return true;
  if (year === MIN_YEAR && month < MIN_MONTH) return true;
  return false;
}

export default function MonthPicker({ value, onChange, className }: MonthPickerProps) {
  const initial = parseKey(value);
  const [viewYear, setViewYear] = useState(initial.year < MIN_YEAR ? MIN_YEAR : initial.year);
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => parseKey(value), [value]);

  const handleSelect = (month: number) => {
    if (isBeforeMin(viewYear, month)) return;
    onChange(buildKey(viewYear, month));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn('inline-flex items-center gap-2 font-normal', className)}
        >
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">{formatLabel(value)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 pointer-events-auto" align="end">
        {/* Year nav */}
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            onClick={() => setViewYear(y => Math.max(MIN_YEAR, y - 1))}
            disabled={viewYear <= MIN_YEAR}
            className="p-1 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Ano anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold">{viewYear}</span>
          <button
            type="button"
            onClick={() => setViewYear(y => y + 1)}
            className="p-1 rounded hover:bg-muted"
            aria-label="Próximo ano"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {/* Month grid */}
        <div className="grid grid-cols-3 gap-1">
          {MONTHS_SHORT.map((label, i) => {
            const monthNum = i + 1;
            const disabled = isBeforeMin(viewYear, monthNum);
            const isSelected = selected.year === viewYear && selected.month === monthNum;
            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                onClick={() => handleSelect(monthNum)}
                className={cn(
                  'h-9 rounded-md text-xs font-medium transition-colors',
                  disabled && 'opacity-30 cursor-not-allowed',
                  !disabled && !isSelected && 'hover:bg-muted text-card-foreground',
                  isSelected && 'bg-primary text-primary-foreground hover:bg-primary',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
