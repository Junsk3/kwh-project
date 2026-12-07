import React from "react";
import { WorkspaceLayout } from "@/components/layouts/WorkspaceLayout";

export default function StaffRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceLayout
      allowedRoles={["SUPER_ADMIN", "ADMIN", "STAFF"]}
      defaultLoginNext="/staf"
      loadingLabel="Memuat ruang kerja operasional biro..."
    >
      {children}
    </WorkspaceLayout>
  );
}
