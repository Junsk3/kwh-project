import React from "react";
import { InternLayout } from "@/components/layouts/InternLayout";

export default function MagangRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <InternLayout>{children}</InternLayout>;
}
