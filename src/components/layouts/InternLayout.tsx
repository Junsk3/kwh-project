"use client";

import React from "react";
import { WorkspaceLayout } from "./WorkspaceLayout";

export function InternLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceLayout
      allowedRoles={["INTERN"]}
      defaultLoginNext="/magang"
      loadingLabel="Memuat ruang kerja mahasiswa magang..."
    >
      {children}
    </WorkspaceLayout>
  );
}
