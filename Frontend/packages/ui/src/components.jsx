import React, { useEffect, useId } from 'react';
import { tokens } from './tokens.js';

const BUTTON_VARIANTS = {
  primary: {
    background: 'linear-gradient(135deg, #4F46E5, #6366F1)',
    backgroundColor: tokens.colors.primary,
    color: '#FFFFFF',
    border: '1px solid transparent',
    boxShadow: '0 3px 10px rgba(79, 70, 229, 0.25)',
  },
  emerald: {
    backgroundColor: '#10B981',
    color: '#FFFFFF',
    border: '1px solid transparent',
    boxShadow: '0 6px 18px rgba(16, 185, 129, 0.32)',
  },
  secondary: {
    backgroundColor: tokens.colors.surface,
    color: tokens.colors.text,
    border: `1px solid ${tokens.colors.border}`,
  },
  danger: {
    backgroundColor: tokens.colors.danger,
    color: '#FFFFFF',
    border: `1px solid ${tokens.colors.danger}`,
  },
  ghost: {
    backgroundColor: 'transparent',
    color: tokens.colors.primary,
    border: '1px solid transparent',
  },
};

const BUTTON_SIZES = {
  sm: { padding: '7px 13px', fontSize: '0.8125rem', borderRadius: '8px' },
  md: { padding: '9px 16px', fontSize: '0.875rem', borderRadius: '10px' },
  lg: { padding: '12px 22px', fontSize: '0.9375rem', borderRadius: '12px' },
};

const TONE_STYLES = {
  neutral: {
    backgroundColor: tokens.colors.surfaceMuted,
    color: '#475569',
    borderColor: tokens.colors.border,
  },
  info: {
    backgroundColor: tokens.colors.primarySoft,
    color: tokens.colors.primary,
    borderColor: '#C7D2FE',
  },
  success: {
    backgroundColor: tokens.colors.successSoft,
    color: tokens.colors.success,
    borderColor: '#A7F3D0',
  },
  warning: {
    backgroundColor: tokens.colors.warningSoft,
    color: tokens.colors.warning,
    borderColor: '#FDE68A',
  },
  danger: {
    backgroundColor: tokens.colors.dangerSoft,
    color: tokens.colors.danger,
    borderColor: '#FECACA',
  },
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  children,
  style,
  ...rest
}) {
  const isDisabled = disabled || loading;
  const variantStyle = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const sizeStyle = BUTTON_SIZES[size] || BUTTON_SIZES.md;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        fontFamily: tokens.typography.fontFamily,
        fontWeight: tokens.typography.weights.semibold,
        borderRadius: tokens.radii.sm,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        opacity: isDisabled ? 0.65 : 1,
        lineHeight: 1.25,
        transition: 'background-color 150ms ease, opacity 150ms ease',
        ...variantStyle,
        ...sizeStyle,
        ...style,
      }}
      {...rest}
    >
      {loading ? 'Loading...' : children}
    </button>
  );
}

export function Card({ title, subtitle, actions, children, className, style, ...rest }) {
  const hasHeader = title || subtitle || actions;

  return (
    <section
      className={className ? `tlu-card ${className}` : 'tlu-card'}
      style={{
        backgroundColor: tokens.colors.surface,
        border: `1px solid ${tokens.colors.border}`,
        borderRadius: tokens.radii.md,
        boxShadow: tokens.shadows.sm,
        padding: tokens.spacing.lg,
        fontFamily: tokens.typography.fontFamily,
        color: tokens.colors.text,
        minWidth: 0,
        ...style,
      }}
      {...rest}
    >
      {hasHeader && (
        <header
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: tokens.spacing.md,
            marginBottom: children ? tokens.spacing.md : 0,
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
            {title && (
              <h3
                style={{
                  margin: 0,
                  fontSize: tokens.typography.sizes.lg,
                  fontWeight: tokens.typography.weights.semibold,
                  color: tokens.colors.text,
                  wordBreak: 'break-word',
                }}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                style={{
                  margin: '4px 0 0 0',
                  fontSize: tokens.typography.sizes.sm,
                  color: tokens.colors.muted,
                }}
              >
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div style={{ flexShrink: 0, maxWidth: '100%' }}>{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ tone = 'neutral', children, style, ...rest }) {
  const toneStyle = TONE_STYLES[tone] || TONE_STYLES.neutral;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 10px',
        borderRadius: tokens.radii.full,
        fontSize: tokens.typography.sizes.xs,
        fontWeight: tokens.typography.weights.semibold,
        fontFamily: tokens.typography.fontFamily,
        border: `1px solid ${toneStyle.borderColor}`,
        backgroundColor: toneStyle.backgroundColor,
        color: toneStyle.color,
        lineHeight: 1.5,
        ...style,
      }}
      {...rest}
    >
      {children}
    </span>
  );
}

export function ProgressBar({ value = 0, label, tone = 'info', style, ...rest }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(Number(value)) ? Number(value) : 0));
  const fillColors = {
    neutral: tokens.colors.muted,
    info: tokens.colors.primary,
    success: tokens.colors.success,
    warning: tokens.colors.warning,
    danger: tokens.colors.danger,
  };
  const fillColor = fillColors[tone] || tokens.colors.primary;

  return (
    <div style={{ fontFamily: tokens.typography.fontFamily, ...style }} {...rest}>
      {label && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '6px',
            fontSize: tokens.typography.sizes.xs,
            color: tokens.colors.muted,
            fontWeight: tokens.typography.weights.medium,
          }}
        >
          <span>{label}</span>
          <span>{Math.round(clamped)}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label || 'Progress'}
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{
          width: '100%',
          height: '8px',
          backgroundColor: tokens.colors.surfaceMuted,
          borderRadius: tokens.radii.full,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: '100%',
            backgroundColor: fillColor,
            borderRadius: tokens.radii.full,
            transition: 'width 200ms ease',
          }}
        />
      </div>
    </div>
  );
}

export function formatTimerSeconds(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimerDisplay({
  seconds = 0,
  label,
  warningThreshold = 120,
  dangerThreshold = 30,
  style,
  ...rest
}) {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
  let tone = 'info';
  if (safeSeconds <= dangerThreshold) {
    tone = 'danger';
  } else if (safeSeconds <= warningThreshold) {
    tone = 'warning';
  }
  const toneStyle = TONE_STYLES[tone];

  return (
    <div
      role="timer"
      aria-label={label ? `${label}: ${formatTimerSeconds(safeSeconds)}` : formatTimerSeconds(safeSeconds)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: tokens.spacing.sm,
        padding: '6px 12px',
        borderRadius: tokens.radii.sm,
        border: `1px solid ${toneStyle.borderColor}`,
        backgroundColor: toneStyle.backgroundColor,
        color: toneStyle.color,
        fontFamily: tokens.typography.fontFamily,
        ...style,
      }}
      {...rest}
    >
      {label && (
        <span style={{ fontSize: tokens.typography.sizes.xs, fontWeight: tokens.typography.weights.medium }}>
          {label}
        </span>
      )}
      <span
        style={{
          fontFamily: tokens.typography.monoFamily,
          fontSize: tokens.typography.sizes.md,
          fontWeight: tokens.typography.weights.bold,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatTimerSeconds(safeSeconds)}
      </span>
    </div>
  );
}

export function Alert({ tone = 'info', title, children, style, ...rest }) {
  const toneStyle = TONE_STYLES[tone] || TONE_STYLES.info;

  return (
    <div
      role="alert"
      style={{
        padding: tokens.spacing.md,
        borderRadius: tokens.radii.sm,
        border: `1px solid ${toneStyle.borderColor}`,
        backgroundColor: toneStyle.backgroundColor,
        color: toneStyle.color,
        fontFamily: tokens.typography.fontFamily,
        fontSize: tokens.typography.sizes.sm,
        ...style,
      }}
      {...rest}
    >
      {title && (
        <div style={{ fontWeight: tokens.typography.weights.semibold, marginBottom: children ? '4px' : 0 }}>
          {title}
        </div>
      )}
      {children && <div>{children}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, style }) {
  const titleId = useId();

  useEffect(() => {
    if (!open || typeof onClose !== 'function') return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      onClick={() => onClose?.()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: tokens.spacing.md,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: tokens.colors.surface,
          borderRadius: tokens.radii.md,
          boxShadow: tokens.shadows.lg,
          border: `1px solid ${tokens.colors.border}`,
          fontFamily: tokens.typography.fontFamily,
          color: tokens.colors.text,
          overflow: 'hidden',
          ...style,
        }}
      >
        {(title || onClose) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: tokens.spacing.sm,
              padding: `${tokens.spacing.md} ${tokens.spacing.lg}`,
              borderBottom: `1px solid ${tokens.colors.border}`,
              flexShrink: 0,
            }}
          >
            {title ? (
              <h2
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: tokens.typography.sizes.lg,
                  fontWeight: tokens.typography.weights.semibold,
                }}
              >
                {title}
              </h2>
            ) : (
              <span />
            )}
            {onClose && (
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: tokens.colors.muted,
                  cursor: 'pointer',
                  fontSize: '1.25rem',
                  lineHeight: 1,
                  padding: '4px',
                }}
              >
                ×
              </button>
            )}
          </div>
        )}
        <div style={{ padding: tokens.spacing.lg, overflowY: 'auto', flex: '1 1 auto' }}>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: tokens.spacing.sm,
              padding: `${tokens.spacing.md} ${tokens.spacing.lg}`,
              borderTop: `1px solid ${tokens.colors.border}`,
              backgroundColor: tokens.colors.bg,
              flexShrink: 0,
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Table({ columns = [], rows = [], emptyText = 'No data available', rowKey, style }) {
  const resolveRowKey = (row, index) => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    if (typeof rowKey === 'string' && row && row[rowKey] !== undefined) return row[rowKey];
    return row?.id ?? index;
  };

  return (
    <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', ...style }}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontFamily: tokens.typography.fontFamily,
          fontSize: tokens.typography.sizes.sm,
          color: tokens.colors.text,
        }}
      >
        <thead>
          <tr style={{ backgroundColor: tokens.colors.bg }}>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{
                  textAlign: col.align || 'left',
                  padding: '10px 12px',
                  fontWeight: tokens.typography.weights.semibold,
                  color: tokens.colors.muted,
                  borderBottom: `1px solid ${tokens.colors.border}`,
                  width: col.width,
                  whiteSpace: 'nowrap',
                }}
              >
                {col.header ?? col.label ?? col.key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(columns.length, 1)}
                style={{
                  padding: tokens.spacing.lg,
                  textAlign: 'center',
                  color: tokens.colors.muted,
                  borderBottom: `1px solid ${tokens.colors.border}`,
                }}
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr key={resolveRowKey(row, rowIndex)}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={{
                      textAlign: col.align || 'left',
                      padding: '10px 12px',
                      borderBottom: `1px solid ${tokens.colors.border}`,
                    }}
                  >
                    {typeof col.render === 'function' ? col.render(row, rowIndex) : row?.[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
