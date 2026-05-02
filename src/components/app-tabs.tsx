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
    <nav className="app-tabs" aria-label="Secciones principales">
      <Link
        href="/"
        className={`app-tab${editorialActive ? " app-tab-active" : ""}`}
      >
        Editorial
      </Link>
      <Link
        href="/clientes"
        className={`app-tab${clientesActive ? " app-tab-active" : ""}`}
      >
        Clientes
      </Link>
      <Link
        href="/configuracion"
        className={`app-tab${configActive ? " app-tab-active" : ""}`}
      >
        Configuracion
      </Link>
    </nav>
  );
}
