"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppTabs() {
  const pathname = usePathname();
  const clientesActive = pathname === "/clientes" || pathname.startsWith("/clientes/");
  const configActive =
    pathname === "/configuracion" || pathname.startsWith("/configuracion/");
  const editorialActive = !clientesActive && !configActive;

  return (
    <nav className="app-tabs" aria-label="Main navigation">
      <Link
        href="/"
        aria-current={editorialActive ? "page" : undefined}
        className={`app-tab${editorialActive ? " app-tab-active" : ""}`}
      >
        Editorial
      </Link>
      <Link
        href="/clientes"
        aria-current={clientesActive ? (pathname === "/clientes" ? "page" : "location") : undefined}
        className={`app-tab${clientesActive ? " app-tab-active" : ""}`}
      >
        Clients
      </Link>
      <Link
        href="/configuracion"
        aria-current={configActive ? "page" : undefined}
        className={`app-tab${configActive ? " app-tab-active" : ""}`}
      >
        Settings
      </Link>
    </nav>
  );
}
