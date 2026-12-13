/**
 * shadcn/ui components (new-york style) in webecke.dev's sizes, as plain elements:
 * they render on the server with no JavaScript (account.webecke.dev) and in React apps
 * alike. Source: https://ui.shadcn.com (MIT).
 *
 * Sizes are for phones first: controls are 44px tall, field text is 16px.
 */
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

/** Joins class names; later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const focusRing = 'outline-none focus-visible:border-ring focus-visible:ring-ring/60 focus-visible:ring-[3px]';

// ---------- Container ----------

/** The page's content column: 640px for forms and lists, 1024px (`wide`) for tables and grids. */
export function Container({ className, wide, ...props }: ComponentProps<'div'> & { wide?: boolean }) {
  return <div data-slot="container" className={cn('mx-auto w-full px-4 sm:px-6', wide ? 'max-w-5xl' : 'max-w-2xl', className)} {...props} />;
}

// ---------- Button ----------

export const buttonVariants = cva(
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-all cursor-pointer select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-5 shrink-0 [&_svg]:shrink-0 ${focusRing}`,
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-card hover:bg-primary/90 active:bg-primary/80',
        destructive: 'bg-destructive text-white shadow-card hover:bg-destructive/90 focus-visible:ring-destructive/30',
        outline: 'border border-input bg-card text-foreground shadow-card hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-4 text-base has-[>svg]:px-3.5',
        sm: 'h-9 rounded-sm gap-1.5 px-3 text-sm has-[>svg]:px-2.5 [&_svg:not([class*=size-])]:size-4',
        lg: 'h-13 rounded-lg px-6 text-[17px] has-[>svg]:px-5',
        icon: 'size-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonVariants = VariantProps<typeof buttonVariants>;

/** A button. Like any <button>, it submits its form unless you give it type="button". */
export function Button({ className, variant, size, ...props }: ComponentProps<'button'> & ButtonVariants) {
  return <button data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

/** A link that looks like a button (shadcn's `asChild` pattern, without Radix). */
export function ButtonLink({ className, variant, size, ...props }: ComponentProps<'a'> & ButtonVariants) {
  return <a data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

// ---------- Card ----------

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      data-slot="card"
      className={cn('bg-card text-card-foreground flex flex-col gap-4 rounded-xl border py-4 shadow-card sm:gap-6 sm:py-6', className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn('grid auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-4 sm:px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto]', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<'h2'>) {
  return <h2 data-slot="card-title" className={cn('font-heading text-lg leading-tight font-semibold', className)} {...props} />;
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('text-muted-foreground text-sm', className)} {...props} />;
}

export function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-action" className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-4 sm:px-6', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('flex flex-wrap items-center gap-2 px-4 sm:px-6', className)} {...props} />;
}

// ---------- Badge ----------

export const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-semibold w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        accent: 'border-transparent bg-accent text-accent-foreground',
        highlight: 'border-transparent bg-highlight text-highlight-foreground',
        destructive: 'border-transparent bg-destructive text-white',
        outline: 'text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

// ---------- Form controls ----------

// text-base everywhere: iOS zooms into any field with text under 16px.
const fieldBase = `border-input bg-card h-11 w-full min-w-0 rounded-md border px-3 py-2 text-base shadow-card transition-[color,box-shadow] placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive ${focusRing}`;

export function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn(fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(fieldBase, 'h-auto min-h-24 resize-y', className)} {...props} />;
}

/** shadcn's NativeSelect: a styled <select>, which needs no JavaScript and uses the phone's own picker. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <select data-slot="native-select" className={cn(fieldBase, 'w-auto cursor-pointer pr-8', className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      data-slot="label"
      className={cn('flex items-center gap-2 text-sm leading-snug font-medium select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50', className)}
      {...props}
    />
  );
}

/** A native checkbox. Put it inside its <Label> so the whole line is the tap target. */
export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn('peer size-5 shrink-0 cursor-pointer rounded-[5px] border border-input accent-primary', focusRing, className)}
      {...props}
    />
  );
}

// ---------- Table ----------

/** Scrolls sideways on narrow screens instead of squeezing the columns. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table data-slot="table" className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('[&_tr]:border-b', className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" className={cn('hover:bg-muted/50 border-b transition-colors', className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return <th data-slot="table-head" className={cn('text-muted-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap', className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td data-slot="table-cell" className={cn('p-2 align-middle', className)} {...props} />;
}

// ---------- Alert ----------

const alertVariants = cva(
  'relative w-full rounded-lg border px-4 py-3 text-sm grid has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] grid-cols-[0_1fr] has-[>svg]:gap-x-3 gap-y-0.5 items-start [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground border-primary/20',
        destructive: 'text-destructive bg-card border-destructive/40 [&>svg]:text-current',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Alert({ className, variant, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" role={variant === 'destructive' ? 'alert' : 'status'} className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertDescription({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="alert-description" className={cn('col-start-2 text-sm [&_p]:leading-relaxed', className)} {...props} />;
}

// ---------- Avatar ----------

/** Pictures come from this site (`/…`) or over https, such as `user.picture`. */
export function safePictureUrl(src: string | null | undefined): string | null {
  return src && (src.startsWith('https://') || (src.startsWith('/') && !src.startsWith('//'))) ? src : null;
}

/** Someone's round picture (their webecke.dev goat), or their initials without one. */
export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?';
  const base = cn('relative flex size-9 shrink-0 overflow-hidden rounded-full', className);
  const url = safePictureUrl(src);
  if (url) {
    return (
      <span data-slot="avatar" className={base}>
        <img className="aspect-square size-full object-cover" src={url} alt="" width={192} height={192} />
      </span>
    );
  }
  return (
    <span data-slot="avatar" className={cn(base, 'bg-secondary text-secondary-foreground items-center justify-center text-sm font-semibold')}>
      {initials}
    </span>
  );
}
