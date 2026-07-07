import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

interface TechAvatarProps {
  /** ID do técnico/usuário. Se omitido e não houver `name`, usa o usuário logado. */
  techId?: string;
  /** Nome usado para iniciais quando não há avatar. */
  name?: string;
  /** URL/base64 direto. Quando passado, ignora lookup. */
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap: Record<NonNullable<TechAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

/**
 * Avatar unificado: mostra a foto do técnico (base64/URL) ou as iniciais como fallback.
 * Resolve a imagem em ordem: prop `src` → profile do DataContext → user logado.
 */
export default function TechAvatar({ techId, name, src, size = 'md', className }: TechAvatarProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const { user } = useAuth();
  const { getProfile } = useData();

  let resolvedSrc = src;
  let resolvedName = name;

  if (!resolvedSrc && techId) {
    const p = getProfile(techId);
    if (p) {
      resolvedSrc = p.avatar;
      resolvedName = resolvedName || p.name;
    }
  }
  if (!resolvedSrc && !techId && user) {
    resolvedSrc = user.avatar;
    resolvedName = resolvedName || user.name;
  }

  const initials = (resolvedName || '?').split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const baseClassName = cn(
    'flex items-center justify-center rounded-full overflow-hidden gradient-primary text-primary-foreground font-bold shrink-0',
    sizeMap[size],
    className,
  );

  const handleOpenPreview = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setPreviewOpen(true);
  };

  const handlePreviewKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    setPreviewOpen(true);
  };

  if (resolvedSrc) {
    const label = `Foto de ${resolvedName || 'usuario'}`;
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          aria-label={`Ampliar ${label}`}
          title="Ampliar foto"
          onClick={handleOpenPreview}
          onKeyDown={handlePreviewKeyDown}
          className={cn(
            baseClassName,
            'cursor-zoom-in transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          )}
        >
          <img src={resolvedSrc} alt={label} className="h-full w-full object-cover" />
        </div>

        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="w-auto max-w-[92vw] border-border bg-card p-6 sm:max-w-[28rem] sm:p-8">
            <DialogTitle className="sr-only">{label}</DialogTitle>
            <DialogDescription className="sr-only">Imagem de perfil ampliada.</DialogDescription>
            <div className="mx-auto aspect-square w-[72vw] max-w-[22rem] overflow-hidden rounded-full border border-border bg-muted shadow-xl">
              <img src={resolvedSrc} alt={label} className="h-full w-full object-cover" />
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <div className={baseClassName}>
      <span>{initials}</span>
    </div>
  );
}
