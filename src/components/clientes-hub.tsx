"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import { AppTabs } from "@/components/app-tabs";
import type { ClienteListItem } from "@/server/modules/cliente";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";
import type { RubroListItem } from "@/server/modules/rubro";

type ClientesHubProps = {
  initialClientes: ClienteListItem[];
  initialPlanes: PlanComercialListItem[];
  initialRubros: RubroListItem[];
};

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "success" | "danger";
};

const NEW_RUBRO_VALUE = "__new_rubro__";

function formatRubroLabel(value: string) {
  return value.replace(/_/g, " ");
}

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
  initialRubros,
}: ClientesHubProps) {
  const [clientes, setClientes] = useState(initialClientes);
  const [planes, setPlanes] = useState(initialPlanes);
  const [rubros, setRubros] = useState(initialRubros);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
  const [clientQuery, setClientQuery] = useState("");
  const [clientRubroFilter, setClientRubroFilter] = useState("todos");
  const [clientStatusFilter, setClientStatusFilter] = useState<
    "todos" | "activos" | "inactivos"
  >("activos");
  const [clienteRubroMode, setClienteRubroMode] = useState<"existing" | "new">(
    initialRubros.length > 0 ? "existing" : "new",
  );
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
  const activeClientes = clientes.filter((cliente) => cliente.activo).length;
  const inactiveClientes = clientes.length - activeClientes;
  const activePlanes = planes.filter((plan) => plan.activo).length;
  const normalizedClientQuery = clientQuery.trim().toLowerCase();
  const filteredClientes = useMemo(() => {
    return clientes.filter((cliente) => {
      const matchesStatus =
        clientStatusFilter === "todos" ||
        (clientStatusFilter === "activos" && cliente.activo) ||
        (clientStatusFilter === "inactivos" && !cliente.activo);
      const matchesRubro =
        clientRubroFilter === "todos" ||
        String(cliente.rubro.idRubro) === clientRubroFilter;
      const searchable = [
        cliente.nombre,
        cliente.rubro.rubro,
        formatRubroLabel(cliente.rubro.rubro),
        cliente.notasGenerales,
        cliente.notasEstrategicas,
        cliente.lineamiento?.tono,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        matchesRubro &&
        searchable.includes(normalizedClientQuery)
      );
    });
  }, [clientRubroFilter, clientStatusFilter, clientes, normalizedClientQuery]);
  const groupedClientes = useMemo(() => {
    const groups = new Map<
      string,
      { rubro: string; clientes: ClienteListItem[] }
    >();

    for (const cliente of filteredClientes) {
      const key = String(cliente.rubro.idRubro);
      const currentGroup = groups.get(key);

      if (currentGroup) {
        currentGroup.clientes.push(cliente);
      } else {
        groups.set(key, {
          rubro: cliente.rubro.rubro,
          clientes: [cliente],
        });
      }
    }

    return Array.from(groups.values()).sort((first, second) => {
      const countDiff = second.clientes.length - first.clientes.length;

      if (countDiff !== 0) {
        return countDiff;
      }

      return first.rubro.localeCompare(second.rubro, "es");
    });
  }, [filteredClientes]);
  const shouldGroupByRubro = clientRubroFilter === "todos";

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
    const [nextClientes, nextPlanes, nextRubros] = await Promise.all([
      fetchJson<ClienteListItem[]>("/api/clientes"),
      fetchJson<PlanComercialListItem[]>("/api/planes-comerciales"),
      fetchJson<RubroListItem[]>("/api/rubros"),
    ]);

    setClientes(nextClientes);
    setPlanes(nextPlanes);
    setRubros(nextRubros);
    return {
      clientes: nextClientes,
      planes: nextPlanes,
      rubros: nextRubros,
    };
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

      const refreshed = await refreshClientes();
      setClienteForm({
        nombre: "",
        notasGenerales: "",
        notasEstrategicas: "",
        activo: true,
        rubro: "",
        tono: "",
        temas: "",
        audiencia: "",
        aEvitar: "",
      });
      setClienteRubroMode(refreshed.rubros.length > 0 ? "existing" : "new");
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
      <section className="cabina-topbar clients-topbar">
        <AppTabs />
        <div className="cabina-heading clients-heading">
          <div>
            <p className="eyebrow">Base comercial</p>
            <h1>Clientes</h1>
          </div>
          <div className="clients-heading-actions">
            <div className="clients-stat-strip" aria-label="Resumen de clientes">
              <article className="clients-stat-card">
                <strong>{clientes.length}</strong>
                <span>total</span>
              </article>
              <article className="clients-stat-card">
                <strong>{activeClientes}</strong>
                <span>activos</span>
              </article>
              <article className="clients-stat-card">
                <strong>{inactiveClientes}</strong>
                <span>inactivos</span>
              </article>
              <article className="clients-stat-card">
                <strong>{activePlanes}</strong>
                <span>planes</span>
              </article>
            </div>
            <button
              className="mini-action mini-action-primary clients-new-action"
              type="button"
              onClick={() => setShowCreateForm((current) => !current)}
            >
              {showCreateForm ? "Cerrar alta" : "Nuevo cliente"}
            </button>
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
          <form
            className="field-grid client-form-grid client-create-form"
            onSubmit={handleCreateCliente}
          >
            <label className="client-field">
              <span className="client-field-label">Nombre del cliente</span>
              <input
                className="field"
                type="text"
                placeholder="Ej. Clínica Norte"
                value={clienteForm.nombre}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    nombre: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">Rubro</span>
              <select
                className="field"
                value={
                  clienteRubroMode === "new" ? NEW_RUBRO_VALUE : clienteForm.rubro
                }
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === NEW_RUBRO_VALUE) {
                    setClienteRubroMode("new");
                    setClienteForm((current) => ({ ...current, rubro: "" }));
                    return;
                  }

                  setClienteRubroMode("existing");
                  setClienteForm((current) => ({ ...current, rubro: value }));
                }}
              >
                {rubros.length > 0 ? (
                  <option value="">Seleccionar rubro</option>
                ) : null}
                {rubros.length === 0 ? (
                  <option value="">No hay rubros cargados</option>
                ) : null}
                {rubros.map((rubro) => (
                  <option key={rubro.idRubro} value={rubro.rubro}>
                    {formatRubroLabel(rubro.rubro)} ({rubro.clientesCount})
                  </option>
                ))}
                <option value={NEW_RUBRO_VALUE}>Crear nuevo rubro</option>
              </select>
            </label>
            {clienteRubroMode === "new" ? (
              <label className="client-field">
                <span className="client-field-label">Nuevo rubro</span>
                <input
                  className="field"
                  type="text"
                  placeholder="Ej. Medicina estetica"
                  value={clienteForm.rubro}
                  onChange={(event) =>
                    setClienteForm((current) => ({
                      ...current,
                      rubro: event.target.value,
                    }))
                  }
                />
              </label>
            ) : null}
            <label className="client-field">
              <span className="client-field-label">Notas generales</span>
              <textarea
                className="field field-textarea"
                placeholder="Contexto operativo, acuerdos y datos utiles"
                value={clienteForm.notasGenerales}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    notasGenerales: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">Notas estrategicas</span>
              <textarea
                className="field field-textarea"
                placeholder="Objetivos, enfoque comercial, diferenciales"
                value={clienteForm.notasEstrategicas}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    notasEstrategicas: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">Audiencia</span>
              <textarea
                className="field field-textarea"
                placeholder="A quien le hablamos"
                value={clienteForm.audiencia}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    audiencia: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">Temas / territorios</span>
              <textarea
                className="field field-textarea"
                placeholder="Ejes editoriales frecuentes"
                value={clienteForm.temas}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    temas: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">Tono</span>
              <input
                className="field"
                type="text"
                placeholder="Ej. cercano, profesional, claro"
                value={clienteForm.tono}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    tono: event.target.value,
                  }))
                }
              />
            </label>
            <label className="client-field">
              <span className="client-field-label">A evitar</span>
              <input
                className="field"
                type="text"
                placeholder="Palabras, temas o enfoques que conviene no usar"
                value={clienteForm.aEvitar}
                onChange={(event) =>
                  setClienteForm((current) => ({
                    ...current,
                    aEvitar: event.target.value,
                  }))
                }
              />
            </label>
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
          <div className="clients-list-tools" aria-label="Filtros de clientes">
            <input
              className="period-filter-field"
              type="search"
              placeholder="Buscar cliente o rubro"
              value={clientQuery}
              onChange={(event) => setClientQuery(event.target.value)}
            />
            <select
              className="period-filter-field clients-rubro-filter"
              value={clientRubroFilter}
              onChange={(event) => setClientRubroFilter(event.target.value)}
            >
              <option value="todos">Todos los rubros</option>
              {rubros.map((rubro) => (
                <option key={rubro.idRubro} value={String(rubro.idRubro)}>
                  {formatRubroLabel(rubro.rubro)}
                </option>
              ))}
            </select>
            <select
              className="period-filter-field clients-status-filter"
              value={clientStatusFilter}
              onChange={(event) =>
                setClientStatusFilter(
                  event.target.value as "todos" | "activos" | "inactivos",
                )
              }
            >
              <option value="activos">Activos</option>
              <option value="todos">Todos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </div>
        </div>
        <div className="client-list">
          {(shouldGroupByRubro
            ? groupedClientes
            : [{ rubro: "", clientes: filteredClientes }]
          ).map((group) => (
            <section
              key={group.rubro || "filtered"}
              className="client-rubro-section"
            >
              {shouldGroupByRubro ? (
                <div className="client-rubro-head">
                  <h3>{formatRubroLabel(group.rubro)}</h3>
                  <span>
                    {group.clientes.length}{" "}
                    {group.clientes.length === 1 ? "cliente" : "clientes"}
                  </span>
                </div>
              ) : null}
              <div className="client-row-grid">
                {group.clientes.map((cliente) => {
                  const clientePlans = planes.filter(
                    (currentPlan) =>
                      currentPlan.cliente.idCliente === cliente.idCliente,
                  );
                  const plan =
                    clientePlans.find((currentPlan) => currentPlan.activo) ??
                    clientePlans.at(-1) ??
                    null;

                  return (
                    <Link
                      key={cliente.idCliente}
                      href={`/clientes/${cliente.idCliente}`}
                      className={`client-row${
                        cliente.activo ? "" : " client-row-inactive"
                      }`}
                    >
                      <div className="client-row-identity">
                        <div className="client-row-title">
                          <h3>{cliente.nombre}</h3>
                          <span
                            className={`client-status ${
                              cliente.activo ? "client-status-active" : ""
                            }`}
                          >
                            {cliente.activo ? "activo" : "inactivo"}
                          </span>
                        </div>
                        <p>
                          {truncate(
                            cliente.notasEstrategicas ?? cliente.notasGenerales,
                            74,
                          )}
                        </p>
                      </div>
                      <div
                        className={`client-row-bottom${
                          shouldGroupByRubro ? " client-row-bottom-compact" : ""
                        }`}
                      >
                        {shouldGroupByRubro ? null : (
                          <span className="pill pill-muted">
                            {formatRubroLabel(cliente.rubro.rubro)}
                          </span>
                        )}
                        <strong>
                          {plan
                            ? `${plan.cantidadPosts} posts / ${plan.cantidadReels} reels`
                            : "Sin plan"}
                        </strong>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}

          {clientes.length === 0 ? (
            <div className="empty-state">
              <strong>Todavia no hay clientes cargados.</strong>
              <p>Abre el alta para empezar a poblar la base comercial.</p>
            </div>
          ) : null}
          {clientes.length > 0 && filteredClientes.length === 0 ? (
            <div className="empty-state">
              <strong>No hay clientes para ese filtro.</strong>
              <p>Prueba con otro nombre, rubro o estado.</p>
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
