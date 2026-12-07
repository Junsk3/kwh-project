"use client";

import React, { useEffect, useRef } from "react";
import { IconX } from "./Icons";

export interface ModalShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  overlayClassName?: string;
  panelClassName?: string;
  titleId?: string;
}

export function ModalShell({
  title,
  subtitle,
  badge,
  onClose,
  children,
  footer,
  maxWidthClass = "max-w-2xl",
  overlayClassName = "",
  panelClassName = "",
  titleId = "modal-dialog-title",
}: ModalShellProps) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#0B192C]/45 backdrop-blur-sm p-4 overflow-y-auto ${overlayClassName}`}
    >
      <div
        className={`glass-strong w-full ${maxWidthClass} max-h-[92vh] flex flex-col overflow-hidden ${panelClassName}`}
      >
        <div className="no-print flex items-start justify-between gap-4 border-b border-[#003366]/12 px-5 py-4 bg-white/60">
          <div className="min-w-0">
            {badge && <div className="mb-1">{badge}</div>}
            <h2
              id={titleId}
              className="text-base sm:text-lg font-bold text-[#131822] leading-snug"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#3F4A5A] mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="btn-glass min-h-[44px] min-w-[44px] !px-3 shrink-0"
          >
            <IconX size={16} />
            <span className="hidden sm:inline text-xs font-semibold">Tutup</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="no-print border-t border-[#003366]/12 bg-white/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
