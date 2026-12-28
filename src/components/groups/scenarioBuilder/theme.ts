// Class tokens for the scenario builder. Same palette as the case library and
// the simulator console (see tailwind.config.js).

export const inputCls =
  'or-focus w-full rounded-md bg-surface border border-line px-3 py-2 text-sm text-ink ' +
  'placeholder-ink-3 transition-colors hover:border-line-strong focus:outline-none ' +
  'focus:border-accent focus:ring-2 focus:ring-accent/40';

export const inputInvalidCls = 'border-danger hover:border-danger';

export const btnPrimary =
  'or-focus inline-flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold ' +
  'text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-40';

export const btnSecondary =
  'or-focus inline-flex items-center justify-center gap-1.5 rounded-md border border-line-strong px-3.5 py-2 ' +
  'text-sm font-medium text-ink-2 transition-colors hover:bg-sunken hover:text-ink ' +
  'disabled:cursor-not-allowed disabled:opacity-40';

export const btnGhost =
  'or-focus inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 ' +
  'transition-colors hover:bg-sunken hover:text-ink disabled:opacity-40';

export const btnDanger =
  'or-focus inline-flex items-center justify-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold ' +
  'text-white transition-colors hover:bg-danger-dark';

export const iconBtn =
  'or-focus inline-flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors ' +
  'hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent';

export const cardCls = 'rounded-lg border border-line bg-surface';

export const eyebrowCls = 'text-[11px] uppercase tracking-wide text-ink-3';

export const LINE = '#D3DEE2';
export const ACCENT = '#0A6C7D';
export const DANGER = '#BE1E2D';
export const WARN = '#8A5800';
