"use client";

import React, { useRef, useState } from "react";

export interface LiquidSwitchProps {
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  variant?: "brand" | "positive";
  className?: string;
}

export function LiquidSwitch({
  checked,
  onChange,
  label,
  description,
  ariaLabel,
  disabled = false,
  variant = "positive",
  className = "",
}: LiquidSwitchProps) {
  const startXRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const [dragOffset, setDragOffset] = useState<number | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startXRef.current = e.clientX;
    didDragRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || startXRef.current === null) return;
    const delta = e.clientX - startXRef.current;
    if (Math.abs(delta) > 4) {
      didDragRef.current = true;
    }
    const base = checked ? 24 : 0;
    const clamped = Math.max(0, Math.min(24, base + delta));
    setDragOffset(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || startXRef.current === null) return;
    if (didDragRef.current && dragOffset !== null) {
      const nextChecked = dragOffset >= 12;
      if (nextChecked !== checked) {
        onChange(nextChecked);
      }
    }
    startXRef.current = null;
    setDragOffset(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setTimeout(() => {
      didDragRef.current = false;
    }, 0);
  };

  const handleClick = () => {
    if (disabled) return;
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    onChange(!checked);
  };

  const translateX = dragOffset !== null ? dragOffset : checked ? 24 : 0;
  const activeTrackBg =
    variant === "positive"
      ? "linear-gradient(135deg, #047857 0%, #059669 100%)"
      : "linear-gradient(135deg, #003366 0%, #0056A3 100%)";

  return (
    <div className={`inline-flex items-center justify-between gap-3 ${className}`}>
      {(label || description) && (
        <div
          className="cursor-pointer select-none"
          onClick={() => {
            if (!disabled) onChange(!checked);
          }}
        >
          {label && <div className="text-[13px] font-semibold text-[#131822]">{label}</div>}
          {description && <div className="text-xs text-[#3F4A5A]">{description}</div>}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || (typeof label === "string" ? label : "Sakelar status")}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleClick}
        className="relative inline-flex min-h-[44px] min-w-[60px] items-center justify-center rounded-full px-1 touch-none select-none disabled:opacity-50"
      >
        <span
          aria-hidden="true"
          className="relative inline-flex h-[30px] w-[54px] items-center rounded-full p-[3px] transition-colors duration-200"
          style={{
            background: checked
              ? activeTrackBg
              : "linear-gradient(180deg, #CBD5E1 0%, #DDE6F1 100%)",
            border: checked ? "1px solid rgba(0, 51, 102, 0.3)" : "1px solid #7A8B9E",
            boxShadow:
              "inset 0 2px 4px rgba(15, 23, 42, 0.14), inset 0 -1px 0 rgba(255, 255, 255, 0.8)",
          }}
        >
          <span
            className="block h-[22px] w-[22px] rounded-full"
            style={{
              transform: `translate3d(${translateX}px, 0, 0) scale(${
                dragOffset !== null ? 1.06 : 1
              })`,
              transition:
                dragOffset !== null
                  ? "none"
                  : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease",
              background:
                "linear-gradient(145deg, #FFFFFF 0%, #F0F7FF 100%)",
              border: "1px solid rgba(0, 51, 102, 0.22)",
              boxShadow:
                "inset 0 1.5px 0 #FFFFFF, 0 3px 8px rgba(0, 38, 77, 0.28)",
            }}
          />
        </span>
      </button>
    </div>
  );
}
