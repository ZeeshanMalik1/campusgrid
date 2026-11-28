'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, CheckCircle2, AlertTriangle, Info, Undo2, ChevronRight, Loader2, ShieldAlert } from 'lucide-react';

export const cls = (...x) => x.filter(Boolean).join(' ');
export const initials = (name = '') => name.split(' ').filter((w) => /^[A-Za-z]/.test(w)).slice(-2).map((w) => w[0]).join('').toUpperCase() || '?';

/* ------------------------------------------------------------------ surfaces */
export function Card({ children, className = '', as: As = 'div', ...rest }) {
  return <As className={cls('card', className)} {...rest}>{children}</As>;
}

export function CardHeader({ title, hint, icon: Icon, action, tone = 'spruce', className = '' }) {
  const toneBg = {
    spruce: 'bg-spruce-tint text-spruce-ink', busy: 'bg-busy-tint text-busy-ink', free: 'bg-free-tint text-free-ink',
    hold: 'bg-hold-tint text-hold-ink', info: 'bg-info-tint text-info-ink', neutral: 'bg-paper-sunken text-ink-soft',
  }[tone];
  return (
    <div className={cls('card-hd', className)}>
      {Icon && <span className={cls('grid h-8 w-8 shrink-0 place-items-center rounded-lg', toneBg)}><Icon size={15} /></span>}
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-display text-[15px] font-bold leading-tight">{title}</h3>
        {hint && <p className="mt-0.5 truncate text-xs text-ink-soft">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

/** Block heading; keeps the older <SectionTitle title hint right /> usage working. */
export function SectionTitle({ title, hint, right, icon, tone }) {
  if (icon) return <CardHeader title={title} hint={hint} icon={icon} tone={tone} action={right} />;
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="truncate font-display text-lg font-bold text-ink">{title}</h2>
        {hint && <p className="text-sm text-ink-soft">{hint}</p>}
      </div>
      {right}
    </div>
  );
}

/* --------------------------------------------------------------------- chips */
const TONES = { spruce: 'tone-spruce', busy: 'tone-busy', free: 'tone-free', hold: 'tone-hold', info: 'tone-info', ink: 'tone-neutral', neutral: 'tone-neutral' };
export const Chip = ({ tone = 'ink', icon: Icon, children, className = '', dot = false }) => (
  <span className={cls('chip', TONES[tone] || TONES.ink, className)}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
    {Icon && <Icon size={12} />}
    {children}
  </span>
);

/* --------------------------------------------------------------------- stats */
export function Stat({ label, value, sub, tone = 'spruce', icon: Icon, delta, onClick }) {
  const ring = {
    spruce: 'text-spruce-ink bg-spruce-tint', busy: 'text-busy-ink bg-busy-tint', free: 'text-free-ink bg-free-tint',
    hold: 'text-hold-ink bg-hold-tint', info: 'text-info-ink bg-info-tint',
  }[tone];
  return (
    <Card className={cls('p-3.5 sm:p-4 transition-shadow', onClick && 'cursor-pointer hover:shadow-pop')} onClick={onClick}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-faint">{label}</p>
          <p className="tnum mt-1 font-display text-[22px] sm:text-[26px] font-bold leading-none">{value}</p>
          {sub && <p className="mt-1.5 truncate text-xs text-ink-soft">{sub}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          {Icon && <span className={cls('grid h-9 w-9 place-items-center rounded-lg', ring)}><Icon size={17} /></span>}
          {delta != null && <span className={cls('chip', delta >= 0 ? 'tone-free' : 'tone-busy')}>{delta >= 0 ? '+' : ''}{delta}%</span>}
        </div>
      </div>
    </Card>
  );
}

export function Bar({ value, tone = 'spruce', height = 6, label, className = '' }) {
  const bg = { spruce: 'bg-spruce', busy: 'bg-busy', hold: 'bg-hold', free: 'bg-free', info: 'bg-info' }[tone] || 'bg-spruce';
  const track = tone === 'busy' ? 'bg-busy-tint' : tone === 'hold' ? 'bg-hold-tint' : tone === 'free' ? 'bg-free-tint' : 'bg-paper-line';
  return (
    <div className={className}>
      <div className={cls('w-full overflow-hidden rounded-full', track)} style={{ height }}>
        <div className={cls('rounded-full transition-[width] duration-500', bg)} style={{ width: `${Math.min(100, Math.max(value > 0 ? 3 : 0, value * 100))}%`, height }} />
      </div>
      {label && <p className="mt-1 text-[11px] text-ink-soft">{label}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------- buttons */
export function Button({ variant = 'primary', size, icon: Icon, children, className = '', loading, ...rest }) {
  const v = { primary: 'btn-primary', ghost: 'btn-ghost', subtle: 'btn-subtle', danger: 'btn-danger' }[variant] || 'btn-primary';
  return (
    <button className={cls(v, size === 'sm' && 'btn-sm', className)} disabled={rest.disabled || loading} {...rest}>
      {loading ? <Loader2 size={15} className="animate-spin" /> : Icon ? <Icon size={size === 'sm' ? 13 : 15} /> : null}
      {children}
    </button>
  );
}
export const IconButton = ({ icon: Icon, label, className = '', ...rest }) => (
  <button aria-label={label} title={label} className={cls('btn-icon', className)} {...rest}><Icon size={16} /></button>
);

export function Segmented({ value, onChange, options, className = '' }) {
  return (
    <div className={cls('seg', className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cls('seg-item', value === o.value && 'seg-item-active')}>
          {o.icon && <o.icon size={13} className="mr-1.5 inline align-[-2px]" />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({ value, onChange, options, className = '', size, ...rest }) {
  return (
    <select className={cls(size === 'sm' ? 'field-sm' : 'field', className)} value={value} onChange={onChange} {...rest}>
      {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-ink-soft">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cls('relative h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-spruce' : 'bg-paper-strong')}>
        <span className={cls('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </button>
      {label}
    </label>
  );
}

/* ---------------------------------------------------------------- overlays */
export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={cls('animate-slide-up max-h-[88vh] w-full overflow-hidden rounded-2xl border border-paper-line bg-paper-raised shadow-pop', wide ? 'max-w-4xl' : 'max-w-lg')}>
        <div className="flex items-start justify-between gap-4 border-b border-paper-line px-5 py-4">
          <div>
            <h3 className="font-display text-base font-bold">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="max-h-[70vh] overflow-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-paper-line bg-paper-sunken px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, subtitle, children, actions }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="animate-fade-in fixed inset-0 z-40 flex justify-end bg-ink/45 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="animate-slide-right flex h-full w-full max-w-md flex-col border-l border-paper-line bg-paper-raised shadow-pop">
        <div className="flex items-start justify-between gap-3 border-b border-paper-line px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-bold leading-tight">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-sm text-ink-soft">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="flex-1 space-y-4 overflow-auto p-4">{children}</div>
        {actions && <div className="flex flex-wrap gap-2 border-t border-paper-line bg-paper-sunken px-4 py-3">{actions}</div>}
      </aside>
    </div>
  );
}

/* ----------------------------------------------------------------- feedback */
export function Empty({ icon: Icon, title, hint, action, tone = 'neutral' }) {
  const ring = { neutral: 'bg-paper-sunken text-ink-faint', free: 'bg-free-tint text-free-ink', hold: 'bg-hold-tint text-hold-ink', busy: 'bg-busy-tint text-busy-ink' }[tone];
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-paper-strong bg-paper-sunken/60 px-6 py-10 text-center">
      {Icon && <span className={cls('grid h-10 w-10 place-items-center rounded-full', ring)}><Icon size={18} /></span>}
      <p className="font-semibold text-ink">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-soft">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'info', icon, title, children, action, className = '' }) {
  const map = {
    info: ['tone-info', Info], spruce: ['tone-spruce', CheckCircle2], free: ['tone-free', CheckCircle2],
    hold: ['tone-hold', AlertTriangle], busy: ['tone-busy', ShieldAlert], neutral: ['tone-neutral', Info],
  };
  const [toneCls, Default] = map[tone] || map.info;
  const Icon = icon || Default;
  return (
    <div className={cls('flex items-start gap-3 rounded-xl px-3.5 py-3', toneCls, className)}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cls('text-[13px] opacity-90', title && 'mt-0.5')}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }) { return <div className={cls('animate-pulse rounded-md bg-paper-sunken', className)} />; }

export function Toasts({ toasts, onClose, onUndo, canUndo }) {
  const icon = { success: CheckCircle2, error: ShieldAlert, info: Info, warning: AlertTriangle };
  const tone = { success: 'tone-free', error: 'tone-busy', info: 'tone-neutral', warning: 'tone-hold' };
  return (
    <div className="no-print pointer-events-none fixed bottom-3 left-3 right-3 z-[60] flex flex-col items-end gap-2 sm:bottom-5 sm:left-auto sm:right-5 sm:w-[340px]">
      {canUndo && (
        <button onClick={onUndo} className="btn-ghost toast btn-sm pointer-events-auto shadow-pop">
          <Undo2 size={13} /> Undo last change
        </button>
      )}
      {toasts.map((t) => {
        const Icon = icon[t.tone] || Info;
        return (
          <button key={t.id} onClick={() => onClose(t.id)}
            className="toast pointer-events-auto flex w-full items-start gap-2.5 rounded-xl border border-paper-line bg-paper-raised px-3.5 py-2.5 text-left shadow-pop">
            <span className={cls('chip !h-6 !w-6 !justify-center !px-0', tone[t.tone] || tone.info)}><Icon size={13} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink">{t.text}</span>
              {t.detail && <span className="mt-0.5 block text-xs text-ink-soft">{t.detail}</span>}
            </span>
            <X size={14} className="mt-0.5 text-ink-faint" />
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ helpers */
export function Avatar({ name, size = 32, tone = 'spruce', className = '' }) {
  const bg = { spruce: 'bg-spruce-tint text-spruce-ink', busy: 'bg-busy-tint text-busy-ink', hold: 'bg-hold-tint text-hold-ink', info: 'bg-info-tint text-info-ink', free: 'bg-free-tint text-free-ink' }[tone];
  return (
    <span className={cls('grid shrink-0 place-items-center rounded-full font-bold', bg, className)} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials(name)}
    </span>
  );
}

export function KeyValue({ items, columns = 2 }) {
  return (
    <dl className={cls('grid gap-3', columns === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
      {items.map(([k, v]) => (
        <div key={k} className="rounded-lg border border-paper-line bg-paper-sunken px-3 py-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">{k}</dt>
          <dd className="mt-0.5 truncate text-sm font-semibold capitalize">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function NavRow({ title, meta, right, tone = 'spruce', onClick }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg border border-paper-line bg-paper-raised px-3 py-2.5 text-left transition-colors hover:border-paper-strong hover:bg-paper-sunken">
      <span className={cls('h-8 w-1 shrink-0 rounded-full', { spruce: 'bg-spruce', busy: 'bg-busy', hold: 'bg-hold', free: 'bg-free', info: 'bg-info' }[tone])} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{title}</span>
        {meta && <span className="mt-0.5 block truncate text-xs text-ink-soft">{meta}</span>}
      </span>
      {right ?? <ChevronRight size={15} className="shrink-0 text-ink-faint" />}
    </button>
  );
}

/* ==========================================================================
   POPUP / MODAL / DRAWER SYSTEM
   Provides center-modal, right-drawer, and overlay alternatives to toasts.
   ========================================================================== */

export function PopupOverlay({ className = '', onClick, children }) {
  return (
    <>
    <div
      className={cls(
        'fixed inset-0 z-50 bg-black/40 backdrop-blur-sm cursor-pointer transition-opacity',
        className
      )}
      onClick={onClick}
    >
      {children}
    </div>
    </>
    
  );
}

export function PopupModal({
  open = false,
  onOpenChange,
  title,
  children,
  size = 'md',
  ...rest
}) {
  const [isOpen, setIsOpen] = React.useState(open);

  React.useEffect(() => {
    setIsOpen(open);
  }, [open]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
  };

  return (
    <div {...rest} className={cls('fixed inset-0 z-50 flex items-center justify-center', isOpen && 'overflow-y-auto')}>
      <PopupOverlay onClick={() => setIsOpen(false)} className="bg-black/50">
        <div className={cls('bg-paper rounded-2xl shadow-2xl border border-paper-line max-w-full mx-4 sm:mx-6 sm:rounded-3xl', sizeClasses[size])}>
          {title && (
            <div className="border-b border-paper-line px-6 py-3">
              <h3 className="font-display text-xl font-bold text-ink">
                {title}
                <button onClick={() => setIsOpen(false)} className="ml-auto text-ink-faint hover:text-ink">
                  <X size={14} />
                </button>
              </h3>
            </div>
          )}
          <div className="p-6">{children}</div>
        </div>
      </PopupOverlay>
    </div>
  );
}

export function PopupDrawer({
  open = false,
  onOpenChange,
  title,
  side = 'right',
  children,
  ...rest
}) {
  const [isOpen, setIsOpen] = React.useState(open);

  React.useEffect(() => {
    setIsOpen(open);
  }, [open]);

  if (!isOpen) return null;

  const sideClasses = {
    right: 'right-0 sm:right-0 w-full sm:w-[280px] max-h-screen border-l border-paper-line',
    left: 'left-0 sm:left-0 w-full sm:w-[280px] max-h-screen border-r border-paper-line',
  };

  const transformClass = side === 'right' ? 'transform translate-x-full sm:translate-x-0' : 'transform translate-x-full sm:translate-x-0';

  return (
    <div {...rest} className={cls('fixed inset-0 z-50 flex items-center justify-center overflow-hidden', isOpen && 'pointer-events-auto')}>
      <PopupOverlay onClick={() => setIsOpen(false)} className="bg-black/30">
        <div className={cls('flex h-screen ' + sideClasses[side] + ' ' + transformClass, 'bg-paper max-h-screen')}>
          {title && (
            <div className="border-b border-paper-line px-4 py-3">
              <h3 className="font-display text-xl font-bold text-ink">
                {title}
                <button onClick={() => setIsOpen(false)} className="ml-4 hover:text-ink">
                  <X size={14} />
                </button>
              </h3>
            </div>
          )}
          <div className="flex-1 p-4 overflow-y-auto">{children}</div>
        </div>
      </PopupOverlay>
    </div>
  );
}

export function FloatingActionButton({
  icon,
  title,
  onClick,
  children,
  tone = 'spruce',
}) {
  const Icon = typeof icon === 'function' ? icon : null;
  return (
    <button
      onClick={onClick}
      className={cls(
        'fixed -bottom-4 -right-4 sm:-bottom-6 sm:-right-6',
        'flex items-center justify-center rounded-full bg-spruce text-white p-3 sm:p-4 shadow-2xl transition-all duration-300 hover:bg-spruce-dark'
      )}
    >
      {Icon && <Icon size={20} />}
      <span className="sr-only">{title}</span>
    </button>
  );
}

export const useTnum = () => useMemo(() => ({ fontVariantNumeric: 'tabular-nums' }), []);
