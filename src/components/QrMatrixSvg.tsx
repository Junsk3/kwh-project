"use client";

import React, { useMemo } from "react";
import { buildQrMatrix } from "@/lib/anti-fraud";

interface QrMatrixSvgProps {
  payload?: string;
  value?: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  label?: string;
}

export function QrMatrixSvg({
  payload,
  value,
  size = 180,
  fgColor = "#003366",
  bgColor = "#FFFFFF",
  label = "Kode QR Presensi Biro Kewirausahaan UMB",
}: QrMatrixSvgProps) {
  const effectivePayload = payload || value || "UMB-QR";
  const matrix = useMemo(() => buildQrMatrix(effectivePayload), [effectivePayload]);
  const modules = matrix.length;
  const quietZone = 4;
  const totalModules = modules + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalModules} ${totalModules}`}
      role="img"
      aria-label={label}
      className="block select-none"
      style={{ shapeRendering: "crispEdges" }}
    >
      <rect width={totalModules} height={totalModules} fill={bgColor} rx={1} />
      {matrix.map((row, rIdx) =>
        row.map((cell, cIdx) =>
          cell ? (
            <rect
              key={`${rIdx}-${cIdx}`}
              x={cIdx + quietZone}
              y={rIdx + quietZone}
              width={1}
              height={1}
              fill={fgColor}
            />
          ) : null
        )
      )}
    </svg>
  );
}
