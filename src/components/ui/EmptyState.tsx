import React from "react";

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  icon,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`well p-6 text-center flex flex-col items-center justify-center gap-2.5 ${className}`}
    >
      {icon && (
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#003366] border border-[#003366]/20">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-bold text-[#131822]">{title}</h3>
      <p className="text-xs text-[#3F4A5A] max-w-md leading-relaxed">{description}</p>
      {(action || actionLabel || secondaryActionLabel) && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {action}
          {actionLabel && onAction && (
            <button type="button" onClick={onAction} className="btn-primary text-xs">
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button type="button" onClick={onSecondaryAction} className="btn-glass text-xs">
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
