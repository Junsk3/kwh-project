"use client";

import React, { createContext, useContext } from "react";
import { AuthSession } from "@/lib/auth";

interface WorkspaceSessionContextValue {
  session: AuthSession | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
}

const WorkspaceSessionContext = createContext<WorkspaceSessionContextValue>({
  session: null,
  loading: true,
  refreshSession: async () => {},
});

export function WorkspaceSessionProvider({
  value,
  children,
}: {
  value: WorkspaceSessionContextValue;
  children: React.ReactNode;
}) {
  return (
    <WorkspaceSessionContext.Provider value={value}>
      {children}
    </WorkspaceSessionContext.Provider>
  );
}

export function useWorkspaceSession() {
  return useContext(WorkspaceSessionContext);
}
