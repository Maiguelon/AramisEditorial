import type { ReactNode } from "react";

import { AppTabs } from "./app-tabs";

type WorkspaceShellProps = {
  title: string;
  children: ReactNode;
};

export function WorkspaceShell({ title, children }: WorkspaceShellProps) {
  return (
    <main className="workspace-shell">
      <header className="workspace-topbar">
        <div className="workspace-heading">
          <span>Aramis</span>
          <h1>{title}</h1>
        </div>
        <AppTabs />
      </header>
      {children}
    </main>
  );
}
