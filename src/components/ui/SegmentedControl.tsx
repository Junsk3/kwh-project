"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  fullWidth?: boolean;
  size?: "sm" | "md";
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  fullWidth = false,
  size = "md",
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [thumbStyle, setThumbStyle] = useState<{ left: number; width: number }>({
    left: 4,
    width: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  const measureThumb = useCallback(() => {
    const activeBtn = btnRefs.current.get(value);
    if (!activeBtn) return;
    setThumbStyle({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    });
  }, [value]);

  useEffect(() => {
    measureThumb();
    const trackEl = trackRef.current;
    if (!trackEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      measureThumb();
    });
    ro.observe(trackEl);
    btnRefs.current.forEach((btn) => ro.observe(btn));
    return () => ro.disconnect();
  }, [measureThumb, options]);

  const resolveOptionAtClientX = useCallback(
    (clientX: number): T | null => {
      for (const opt of options) {
        if (opt.disabled) continue;
        const btn = btnRefs.current.get(opt.value);
        if (!btn) continue;
        const rect = btn.getBoundingClientRect();
        if (clientX >= rect.left && clientX <= rect.right) {
          return opt.value;
        }
      }
      return null;
    },
    [options]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const hoveredValue = resolveOptionAtClientX(e.clientX);
    if (hoveredValue && hoveredValue !== value) {
      onChange(hoveredValue);
    }
  };

  const handlePointerUp = () => {
    if (isDragging) {
      setIsDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const enabledOptions = options.filter((o) => !o.disabled);
    if (enabledOptions.length === 0) return;
    const currentIndex = enabledOptions.findIndex((o) => o.value === value);
    let nextIndex = -1;

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      nextIndex = (currentIndex + 1) % enabledOptions.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      nextIndex = (currentIndex - 1 + enabledOptions.length) % enabledOptions.length;
    } else if (e.key === "Home") {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === "End") {
      e.preventDefault();
      nextIndex = enabledOptions.length - 1;
    }

    if (nextIndex >= 0) {
      const nextOpt = enabledOptions[nextIndex];
      onChange(nextOpt.value);
      btnRefs.current.get(nextOpt.value)?.focus();
    }
  };

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={ariaLabel}
      data-has-thumb="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`segmented no-scrollbar ${fullWidth ? "flex w-full" : "inline-flex"} ${className}`}
    >
      {thumbStyle.width > 0 && (
        <span
          aria-hidden="true"
          data-dragging={isDragging ? "true" : "false"}
          className="segmented-thumb"
          style={{
            width: `${thumbStyle.width}px`,
            transform: `translate3d(${thumbStyle.left}px, 0, 0) scale(${isDragging ? 1.02 : 1})`,
          }}
        />
      )}
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) {
                btnRefs.current.set(opt.value, el);
              } else {
                btnRefs.current.delete(opt.value);
              }
            }}
            type="button"
            disabled={opt.disabled}
            aria-pressed={isActive}
            data-active={isActive ? "true" : "false"}
            onClick={() => {
              if (!opt.disabled && opt.value !== value) {
                onChange(opt.value);
              }
            }}
            className={`inline-flex items-center justify-center gap-2 min-h-[44px] ${
              size === "sm" ? "px-3 text-xs" : "px-4 text-[13px]"
            } ${fullWidth ? "flex-1" : "shrink-0"}`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== null && (
              <span
                className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none font-mono-num ${
                  isActive
                    ? "bg-[#003366] text-white"
                    : "bg-[#CBD5E1] text-[#1E293B]"
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
