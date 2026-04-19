"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AppTabs } from "@/components/app-tabs";
import type { ClienteListItem } from "@/server/modules/cliente";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

type ClientesHubProps = {
  initialClientes: ClienteListItem[];
  initialPlanes: PlanComercialListItem[];
};

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "success" | "danger";
};

function truncate(value: string | null | undefined, max = 130) {
  if (!value) {
    return "Sin detalle cargado.";
  }

  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max).trim()}...`;
}

function summarizePayload(payload: unknown) {
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(payload);
  }
}

export function ClientesHub({
  initialClientes,
  initialPlanes,
}: ClientesHubProps) {
  const [clientes, setClientes] = useState(initialClientes);
  const [planes, setPlanes] = useState(initialPlanes);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
  const [clienteForm, setClienteForm] = useState({
    nombre: "",
    rubro: "",
    notasGenerales: "",
    notasEstrategicas: "",
    activo: true,
    tono: "",
    temas: "",
    audiencia: "",
    aEvitar: "",
  });

  async function fetchJson<T>(path: string, init?: RequestInit) {
    const response = await fetch(path, {
      cache: "no-store",
      ...init,
    });
    const payload = (await response.json()) as { data?: T; error?: string };

    if (!response.ok) {
      throw new Error(payload.error ?? "La solicitud devolvio un error.");
    }

    return payload.data as T;
  }

  async function refreshClientes() {
    const [nextClientes, nextPlanes] = await Promise.all([
      fetchJson<ClienteListItem[]>("/api/clientes"),
      fetchJson<PlanComercialListItem[]>("/api/planes-comerciales"),
    ]);

    setClientes(nextClientes);
    setPlanes(nextPlanes);
  }

  async function handleCreateCliente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionBusy("cliente");
    setActionOutcome(null);

    const payload = {
      nombre: clienteForm.nombre,
      rubro: clienteForm.rubro,
      notasGenerales: clienteForm.notasGenerales || null,
      notasEstrategicas: clienteForm.notasEstrategicas || null,
      activo: clienteForm.activo,
      lineamiento:
        clienteForm.tono.trim() &&
        clienteForm.temas.trim() &&
        clienteForm.audiencia.trim()
          ? {
              tono: clienteForm.tono,
              temas: clienteForm.temas,
              audiencia: clienteForm.audiencia,
              aEvitar: clienteForm.aEvitar || null,
            }
          : undefined,
    };

    try {
      const result = await fetchJson<ClienteListItem>("/api/clientes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      await refreshClientes();
      setClienteForm({
        nombre: "",
        rubro: "",
        notasGenerales: "",
        notasEstrategicas: "",
        activo: true,
        tono: "",
        temas: "",
        audiencia: "",
        aEvitar: "",
      });
      setShowCreateForm(false);
      setActionOutcome({
        title: "Cliente creado",
        detail: summarizePayload(result),
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Alta de cliente fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <main className="cabina-shell">
      <AppTabs />

      <section className="hero-grid">
        <div className="hero-card hero-main">
          <p className="eyebrow">Base comercial</p>
          <h1>Clientes, altas y fichas operativas.</h1>
          <p className="hero-copy">
            Aqui queda ordenada toda la capa comercial: listado de clientes, alta
            inicial y acceso a la ficha de cada cuenta para editar datos, plan,
            periodos y contenido retroactivo.
          </p>
          <div className="hero-tags">
            <span>{clientes.length} clientes</span>
            <span>{planes.filter((plan) => plan.activo).length} planes vigentes</span>
          </div>
        </div>

        <div className="hero-card hero-side">
          <p className="eyebrow">Accion rapida</p>
          <button
            className="action-button"
            type="button"
            onClick={() => setShowCreateForm((current) => !current)}
          >
            {showCreateForm ? "Ocultar alta de cliente" : "Nuevo cliente"}
          </button>
          <div className="selected-client-summary">
            <strong>Flujo sugerido</strong>
            <span>1. Alta cliente</span>
            <span>2. Abrir ficha</span>
            <span>3. Definir plan, periodo y contenido</span>
          </div>
        </div>
      </section>

      {showCreateForm ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Alta</p>
              <h2>Nuevo cliente</h2>
            </div>
          </div>
          <form className="field-grid client-form-grid" onSubmit={handleCreateCliente}>
            <input
              className="field"
              type="text"
              placeholder="Nombre del cliente"
              value={clienteForm.nombre}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  nombre: event.target.value,
                }))
              }
            />
            <input
              className="field"
              type="text"
              placeholder="Rubro"
              value={clienteForm.rubro}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  rubro: event.target.value,
                }))
              }
            />
            <textarea
              className="field field-textarea"
              placeholder="Notas generales"
              value={clienteForm.notasGenerales}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  notasGenerales: event.target.value,
                }))
              }
            />
            <textarea
              className="field field-textarea"
              placeholder="Notas estrategicas"
              value={clienteForm.notasEstrategicas}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  notasEstrategicas: event.target.value,
                }))
              }
            />
            <input
              className="field"
              type="text"
              placeholder="Tono del cliente"
              value={clienteForm.tono}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  tono: event.target.value,
                }))
              }
            />
            <textarea
              className="field field-textarea"
              placeholder="Temas / territorios editoriales"
              value={clienteForm.temas}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  temas: event.target.value,
                }))
              }
            />
            <textarea
              className="field field-textarea"
              placeholder="Audiencia"
              value={clienteForm.audiencia}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  audiencia: event.target.value,
                }))
              }
            />
            <textarea
              className="field field-textarea"
              placeholder="A evitar"
              value={clienteForm.aEvitar}
              onChange={(event) =>
                setClienteForm((current) => ({
                  ...current,
                  aEvitar: event.target.value,
                }))
              }
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={clienteForm.activo}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    activo: event.target.checked,
                  }))
                }
              />
              <span>cliente activo</span>
            </label>
            <button
              className="action-button"
              type="submit"
              disabled={
                actionBusy === "cliente" ||
                !clienteForm.nombre.trim() ||
                !clienteForm.rubro.trim()
              }
            >
              {actionBusy === "cliente" ? "Guardando cliente..." : "Crear cliente"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Listado</p>
            <h2>Clientes</h2>
          </div>
        </div>
        <div className="client-grid">
          {clientes.map((cliente) => {
            const clientePlans = planes.filter(
              (currentPlan) => currentPlan.cliente.idCliente === cliente.idCliente,
            );
            const plan =
              clientePlans.find((currentPlan) => currentPlan.activo) ??
              clientePlans.at(-1) ??
              null;

            return (
              <Link
                key={cliente.idCliente}
                href={`/clientes/${cliente.idCliente}`}
                className="client-card client-card-button"
              >
                <div className="client-topline">
                  <span className="pill pill-muted">{cliente.rubro.rubro}</span>
                  <span className="pill pill-active">
                    {cliente.activo ? "activo" : "inactivo"}
                  </span>
                </div>
                <h3>{cliente.nombre}</h3>
                <p>{truncate(cliente.notasEstrategicas ?? cliente.notasGenerales)}</p>
                <div className="client-meta">
                  <span>
                    Plan:{" "}
                    {plan
                      ? `${plan.cantidadPosts} posts / ${plan.cantidadReels} reels`
                      : "sin plan"}
                  </span>
                  <span>Tono: {truncate(cliente.lineamiento?.tono, 48)}</span>
                </div>
              </Link>
            );
          })}

          {clientes.length === 0 ? (
            <div className="empty-state">
              <strong>Todavia no hay clientes cargados.</strong>
              <p>Abre el alta para empezar a poblar la base comercial.</p>
            </div>
          ) : null}
        </div>
      </section>

      {actionOutcome ? (
        <aside className={`console-console tone-${actionOutcome.tone}`}>
          <div className="console-head">
            <p className="eyebrow">Ultima accion</p>
            <strong>{actionOutcome.title}</strong>
          </div>
          <pre>{actionOutcome.detail}</pre>
        </aside>
      ) : null}
    </main>
  );
}
