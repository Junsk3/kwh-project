import React from "react";
import { WorkspaceLayout } from "@/components/layouts/WorkspaceLayout";

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceLayout
      allowedRoles={["SUPER_ADMIN"]}
      defaultLoginNext="/admin/approvals"
      loadingLabel="Memuat panel administrasi sistem..."
    >
      {children}
    </WorkspaceLayout>
  );
}
