"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppTabs() {
  const pathname = usePathname();
  const clientesActive = pathname === "/clientes" || pathname.startsWith("/clientes/");

  return (
    <nav className="app-tabs" aria-label="Secciones principales">
      <Link
        href="/"
        className={`app-tab${!clientesActive ? " app-tab-active" : ""}`}
      >
        Editorial
      </Link>
      <Link
        href="/clientes"
        className={`app-tab${clientesActive ? " app-tab-active" : ""}`}
      >
        Clientes
      </Link>
    </nav>
  );
}
