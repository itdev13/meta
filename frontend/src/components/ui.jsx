import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { initials, timeAgo } from '../lib/format';

export function Button({ variant = 'secondary', size, icon, loading, children, className = '', ...rest }) {
  return (
    // `disabled` after the spread: a loading button stays disabled even when the caller passes disabled={false}.
    <button type="button" {...rest} className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${className}`} disabled={loading || rest.disabled} aria-busy={loading || undefined}>
      {loading ? <span className="spinner" style={{ width: 14, height: 14 }} /> : icon ? <Icon name={icon} size={size === 'sm' ? 14 : 16} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, title, ...rest }) {
  return (
    <button className="icon-btn" title={title} aria-label={title} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}

export function Pill({ tone = 'neutral', dot, live, children, title }) {
  return (
    <span className={`pill ${tone} ${live ? 'live' : ''}`} title={title}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

export function Toggle({ on, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!on}
      aria-label={label}
      className={`toggle ${on ? 'on' : ''}`}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
    />
  );
}

/**
 * Arrow-key navigation for a row of tabs (roving tabindex): ←/→ and Home/End move to the
 * neighbouring tab and select it. `values` are the tab values in DOM order.
 */
export function tabKeyNav(e, values, current, onChange, selector = '[role="tab"]') {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  let next;
  if (step) next = (Math.max(0, values.indexOf(current)) + step + values.length) % values.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = values.length - 1;
  else return;
  e.preventDefault();
  onChange(values[next]);
  e.currentTarget.querySelectorAll(selector)[next]?.focus();
}

export function Segmented({ value, onChange, options }) {
  const values = options.map((o) => o.value);
  const tabStop = values.includes(value) ? value : values[0];
  return (
    <div className="segmented" role="tablist" onKeyDown={(e) => tabKeyNav(e, values, value, onChange)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          tabIndex={o.value === tabStop ? 0 : -1}
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <Icon name={o.icon} size={14} />}
          {o.label}
          {o.count != null && <span className="n">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Label + control + hint. A single child control is tied to the label (click the label to focus
 * it, screen readers read it). `error` replaces the hint with a red message.
 */
export function Field({ label, hint, error, children }) {
  const autoId = useId();
  const single = isValidElement(children);
  const id = single ? children.props.id || autoId : undefined;
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      {single && !children.props.id ? cloneElement(children, { id, 'aria-invalid': error ? true : undefined }) : children}
      {error ? (
        <div className="hint err" role="alert">
          {error}
        </div>
      ) : (
        hint && <div className="hint">{hint}</div>
      )}
    </div>
  );
}

export function Avatar({ name, src, size }) {
  return <div className={`avatar ${size === 'lg' ? 'lg' : ''}`}>{src ? <img src={src} alt="" /> : initials(name)}</div>;
}

export function Spinner({ large }) {
  return <span className={`spinner ${large ? 'lg' : ''}`} />;
}

export function Skeleton({ h = 16, w = '100%', r }) {
  return <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} />;
}

export function Empty({ icon = 'inbox', title, children, action }) {
  return (
    <div className="empty">
      <div className="ic">
        <Icon name={icon} size={22} />
      </div>
      <h4>{title}</h4>
      {children && <div style={{ maxWidth: 380, margin: '0 auto' }}>{children}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

// ── Page-level building blocks (sub-account pages; `lc-` styles) ──

/**
 * Page header: eyebrow · title · one-line description on the left; actions (and an optional
 * meta line under them, e.g. "Updated 2m ago · Refresh") right-aligned.
 */
export function PageHeader({ eyebrow, title, description, actions, meta }) {
  return (
    <header className="lc-head">
      <div className="lc-head-text">
        {eyebrow && <div className="lc-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {(actions || meta) && (
        <div className="lc-head-side">
          {actions && <div className="lc-head-actions">{actions}</div>}
          {meta && <div className="lc-head-meta">{meta}</div>}
        </div>
      )}
    </header>
  );
}

/** "● Updated 2m ago  ⟳" — freshness line with an inline refresh. */
export function SyncMeta({ at, loading, onRefresh, label = 'Updated' }) {
  return (
    <span className={`lc-sync ${loading ? 'is-loading' : ''}`}>
      <span className="lc-sync-dot" aria-hidden="true" />
      <span title={at ? new Date(at).toLocaleString() : undefined}>{loading ? 'Updating…' : at ? `${label} ${timeAgo(at)}` : 'Not loaded yet'}</span>
      {onRefresh && (
        <button type="button" className="lc-sync-btn" onClick={onRefresh} disabled={loading} aria-label="Refresh" title="Refresh">
          <Icon name="refresh" size={13} className={loading ? 'lc-spin' : undefined} />
          <span>Refresh</span>
        </button>
      )}
    </span>
  );
}

/** KPI tile with an icon chip (same language as the agency console). tone: brand | teal | info | violet | amber | calm | alert */
export function KpiTile({ label, value, unit, icon, hint, tone = 'brand', meter, aside, onClick, title }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`ag-kpi lc-kpi ${tone} ${onClick ? 'clickable' : ''}`} onClick={onClick || undefined} title={title}>
      <div className="ag-kpi-top">
        <span className="ag-kpi-ic">
          <Icon name={icon} size={15} />
        </span>
        <span className="ag-kpi-k">{label}</span>
        {onClick && <Icon name="chevron" size={14} className="ag-kpi-go" />}
      </div>
      <div className="lc-kpi-row">
        <div className="ag-kpi-v tnum">
          {value}
          {unit && <small>{unit}</small>}
        </div>
        {aside}
      </div>
      {meter != null && (
        <div className="ag-kpi-meter" aria-hidden="true">
          <span style={{ width: `${Math.round(Math.min(1, Math.max(0, meter)) * 100)}%` }} />
        </div>
      )}
      {hint && <div className="ag-kpi-h">{hint}</div>}
    </Tag>
  );
}

export function KpiGrid({ children, cols }) {
  return <div className={`lc-kpis ${cols ? `cols-${cols}` : ''}`}>{children}</div>;
}

export function KpiSkeleton({ count = 4 }) {
  const sk = (style) => <span className="boot-sk" style={style} />;
  return (
    <div className={`lc-kpis cols-${count}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ag-kpi sk">
          <div className="ag-kpi-top">
            {sk({ width: 30, height: 30, borderRadius: 9 })}
            {sk({ width: '46%', height: 11 })}
          </div>
          {sk({ width: 64, height: 26, marginTop: 14, borderRadius: 7 })}
          {sk({ width: '72%', height: 10, marginTop: 12 })}
        </div>
      ))}
    </div>
  );
}

/** Refined empty state: stacked-tile art, title, copy and an optional action. */
export function EmptyState({ icon = 'inbox', title, children, action, tone = 'brand', flat }) {
  return (
    <div className={`lc-empty ${flat ? 'flat' : ''} tone-${tone}`}>
      <div className="ag-empty-art" aria-hidden="true">
        <span className="ag-empty-tile back" />
        <span className="ag-empty-tile mid" />
        <span className="ag-empty-tile front">
          <Icon name={icon} size={22} />
        </span>
      </div>
      <h4>{title}</h4>
      {children && <p>{children}</p>}
      {action && <div className="lc-empty-action">{action}</div>}
    </div>
  );
}

/** Section card with an icon-chip header. */
export function SectionCard({ title, sub, icon, actions, children, flush, className = '', tone = 'brand' }) {
  return (
    <section className={`card lc-card ${flush ? 'flush' : ''} ${className}`}>
      {(title || actions) && (
        <header className="lc-card-head">
          {icon && (
            <span className={`lc-card-ic tone-${tone}`}>
              <Icon name={icon} size={15} />
            </span>
          )}
          <div className="lc-card-title">
            {title && <h3>{title}</h3>}
            {sub && <p>{sub}</p>}
          </div>
          {actions && <div className="lc-card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Banner({ tone = 'info', icon = 'info', title, children, action }) {
  return (
    <div className={`banner ${tone}`}>
      <div className="ic">
        <Icon name={icon} size={17} />
      </div>
      <div className="grow">
        {title && <div className="t">{title}</div>}
        {children && <div className="d">{children}</div>}
      </div>
      {action}
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
// Open dialogs, bottom → top. Only the top one reacts to Escape / traps Tab, so a Confirm opened
// from a modal closes by itself instead of taking the modal down with it.
const layers = [];
let pageLock = null; // body styles to restore once the last dialog closes

/**
 * Dialog behaviour for Modal / Drawer: Escape closes (top layer only), Tab stays inside, focus
 * moves in on open and back to the opener on close, and the page behind stops scrolling.
 */
function useDialog(onClose) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const node = ref.current;
    const layer = {};
    const opener = document.activeElement;
    layers.push(layer);

    if (!pageLock) {
      const { body, documentElement } = document;
      pageLock = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
      const gap = window.innerWidth - documentElement.clientWidth; // scrollbar width → no layout jump
      if (gap > 0) body.style.paddingRight = `${gap}px`;
      body.style.overflow = 'hidden';
    }

    // An autoFocus field inside wins; otherwise focus the dialog itself so Tab starts at its top.
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });

    const onKey = (e) => {
      if (layers[layers.length - 1] !== layer || !node) return;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return; // an open dropdown inside already used it
        e.preventDefault();
        closeRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (!node.contains(at) || at === node) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && at === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      layers.splice(layers.indexOf(layer), 1);
      if (!layers.length && pageLock) {
        document.body.style.overflow = pageLock.overflow;
        document.body.style.paddingRight = pageLock.paddingRight;
        pageLock = null;
      }
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);

  return ref;
}

export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  const ref = useDialog(onClose);
  const titleId = useId();
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon="x" title="Close" onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </>
  );
}

export function Drawer({ onClose, header, children, label = 'Details' }) {
  const ref = useDialog(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside ref={ref} tabIndex={-1} className="drawer" role="dialog" aria-modal="true" aria-label={label}>
        <div className="drawer-head">
          <div className="grow">{header}</div>
          <IconButton icon="x" title="Close" onClick={onClose} />
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}

/** Inline confirm dialog (the CRM iframe can block window.confirm). */
export function Confirm({ title, children, confirmLabel = 'Confirm', danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      title={title}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger-solid' : 'primary'}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } catch (err) {
                // Stay open so the user can retry; callers that toast their own errors never get here.
                toast(err?.message || 'Something went wrong', 'err');
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div style={{ color: 'var(--ink-2)' }}>{children}</div>
    </Modal>
  );
}

/**
 * Guard a close/leave action behind "Discard unsaved changes?" when the form is dirty.
 *   const [requestClose, discardDialog] = useDiscardGuard(dirty, onClose);
 *   <Modal onClose={requestClose}> … </Modal>{discardDialog}
 * requestClose(fn) runs `fn` instead of onClose once the user agrees (e.g. switching tabs).
 */
export function useDiscardGuard(dirty, onClose) {
  const [pending, setPending] = useState(null); // { run } while asking
  const requestClose = useCallback(
    (fn) => {
      const run = typeof fn === 'function' ? fn : onClose;
      if (dirty) setPending({ run });
      else run?.();
    },
    [dirty, onClose],
  );
  const dialog = pending ? (
    <Confirm title="Discard unsaved changes?" confirmLabel="Discard changes" danger onConfirm={() => pending.run?.()} onClose={() => setPending(null)}>
      You have changes that haven’t been saved. If you leave now they’ll be lost.
    </Confirm>
  ) : null;
  return [requestClose, dialog];
}

/** A failed load inside a card or list: says what happened and offers a retry. */
export function LoadError({ children, onRetry, retrying }) {
  return (
    <div className="load-err" role="alert">
      <Icon name="alert" size={16} />
      <div className="grow">{children || 'Couldn’t load this. Check your connection and try again.'}</div>
      {onRetry && (
        <Button size="sm" icon="refresh" loading={retrying} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Menu({ items, trigger }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const ref = useRef(null);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  // Open upwards when there's no room below, then put focus on the first item.
  useLayoutEffect(() => {
    if (!open) {
      setUp(false);
      return;
    }
    const menu = menuRef.current;
    if (!menu) return;
    const box = menu.getBoundingClientRect();
    if (box.bottom > window.innerHeight - 8 && box.top - box.height > 60) setUp(true);
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [open]);

  const close = (refocus) => {
    setOpen(false);
    if (refocus) ref.current?.querySelector('button')?.focus();
  };
  const onKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault(); // keeps a surrounding dialog open
      close(true);
      return;
    }
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    const rows = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])];
    if (!rows.length) return;
    const at = rows.indexOf(document.activeElement);
    let next;
    if (e.key === 'ArrowDown') next = at < 0 ? 0 : (at + 1) % rows.length;
    else if (e.key === 'ArrowUp') next = at < 0 ? rows.length - 1 : (at - 1 + rows.length) % rows.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = rows.length - 1;
    else return;
    e.preventDefault();
    rows[next].focus();
  };

  return (
    <div className="rel" ref={ref} onKeyDown={onKeyDown}>
      {trigger ? (
        trigger(() => setOpen((o) => !o), open)
      ) : (
        <IconButton
          icon="dots"
          title="More"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
        />
      )}
      {open && (
        <div ref={menuRef} className={`menu ${up ? 'up' : ''}`} role="menu" onClick={(e) => e.stopPropagation()}>
          {items.filter(Boolean).map((it, i) =>
            it === '-' ? (
              <hr key={i} />
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={it.danger ? 'danger' : ''}
                onClick={() => {
                  setOpen(false);
                  it.onClick();
                }}
              >
                {it.icon && <Icon name={it.icon} size={15} />}
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

// ── Toasts ──────────────────────────────────────────────────────
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

const TOAST_MAX = 4;
const toastMs = (tone) => (tone === 'err' ? 7000 : 3500);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());
  const paused = useRef(false);

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setItems((x) => x.filter((t) => t.id !== id));
  }, []);
  const arm = useCallback(
    (id, tone) => {
      clearTimeout(timers.current.get(id));
      if (!paused.current) timers.current.set(id, setTimeout(() => dismiss(id), toastMs(tone)));
    },
    [dismiss],
  );

  const push = useCallback(
    (message, tone = 'ok') => {
      const text = String(message ?? '');
      // The same message again (e.g. a retried action) restarts its timer instead of stacking.
      const id = `${tone}:${text}`;
      setItems((x) => {
        const rest = x.filter((t) => t.id !== id);
        for (const old of rest.slice(0, Math.max(0, rest.length + 1 - TOAST_MAX))) {
          clearTimeout(timers.current.get(old.id));
          timers.current.delete(old.id);
        }
        return [...rest.slice(-(TOAST_MAX - 1)), { id, message: text, tone }];
      });
      arm(id, tone);
    },
    [arm],
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  // Hovering the stack holds every toast open so it can be read.
  const hold = () => {
    paused.current = true;
    timers.current.forEach((t) => clearTimeout(t));
    timers.current.clear();
  };
  const release = (skipId) => {
    paused.current = false;
    items.forEach((t) => t.id !== skipId && arm(t.id, t.tone));
  };

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" onMouseEnter={hold} onMouseLeave={() => release()}>
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`} role={t.tone === 'err' ? 'alert' : 'status'}>
            <Icon name={t.tone === 'err' ? 'alert' : 'check'} size={16} />
            <span className="toast-msg">{t.message}</span>
            {/* Removing the hovered toast may never fire mouseleave → release the hold here too. */}
            <button
              type="button"
              className="toast-x"
              aria-label="Dismiss"
              onClick={() => {
                dismiss(t.id);
                release(t.id);
              }}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Thin strip shown while the browser reports no network, so failed saves aren't a mystery. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="offline-note" role="status">
      <Icon name="alert" size={14} />
      You’re offline. Changes won’t save until the connection is back.
    </div>
  );
}

/** Run an async action with a toast on error; returns the result or undefined. */
export function useAction() {
  const toast = useToast();
  return useCallback(
    async (fn, successMessage) => {
      try {
        const r = await fn();
        if (successMessage) toast(successMessage);
        return r;
      } catch (err) {
        toast(err.message || 'Something went wrong', 'err');
        return undefined;
      }
    },
    [toast],
  );
}
