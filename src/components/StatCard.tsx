import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  variant?: 'default' | 'primary' | 'accent' | 'warning' | 'destructive';
}

const variants = {
  default: 'bg-card',
  primary: 'bg-primary/10 border-primary/20',
  accent: 'bg-accent/10 border-accent/20',
  warning: 'bg-warning/10 border-warning/20',
  destructive: 'bg-destructive/10 border-destructive/20',
};

const iconVariants = {
  default: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/20 text-primary',
  accent: 'bg-accent/20 text-accent',
  warning: 'bg-warning/20 text-warning',
  destructive: 'bg-destructive/20 text-destructive',
};

export default function StatCard({ title, value, subtitle, icon: Icon, variant = 'default' }: StatCardProps) {
  return (
    <div className={cn('h-full flex flex-col rounded-xl border p-5 transition-all duration-300 hover:shadow-lg', variants[variant])}>
      <div className="flex items-start justify-between gap-3 flex-1">
        <div className="flex flex-col flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider line-clamp-2 min-h-[2.5rem]">{title}</p>
          <p className="mt-2 text-2xl font-display font-bold text-foreground">{value}</p>
          {subtitle && <p className="mt-auto pt-1 text-xs text-muted-foreground line-clamp-2">{subtitle}</p>}
        </div>
        <div className={cn('rounded-lg p-2.5 shrink-0', iconVariants[variant])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
