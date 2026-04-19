"use client";

import { useDeferredValue, useState } from "react";

import type { ClienteListItem } from "@/server/modules/cliente";
import type { InputManualListItem } from "@/server/modules/input-manual";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";
import type { PiezaContenidoListItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

type EditorialCabinaProps = {
  clientes: ClienteListItem[];
  planes: PlanComercialListItem[];
  periodos: PeriodoEditorialListItem[];
  inputs: InputManualListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
};

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "neutral" | "success" | "danger";
};

const providerOptions = [
  { value: "stub", label: "Stub" },
  { value: "openai", label: "OpenAI" },
] as const;

function formatDate(value: string | null) {
  if (!value) {
    return "sin fecha";
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function truncate(value: string | null | undefined, max = 120) {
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

export function EditorialCabina({
  clientes,
  planes,
  periodos,
  inputs,
  initialPiezas,
  initialPeriodoId,
}: EditorialCabinaProps) {
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<number | null>(
    initialPeriodoId,
  );
  const [piezas, setPiezas] = useState<PiezaContenidoListItem[]>(initialPiezas);
  const [inputsState, setInputsState] = useState<InputManualListItem[]>(inputs);
  const [piecesLoading, setPiecesLoading] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const [plannerMode, setPlannerMode] = useState<"initial_plan" | "replan">(
    "replan",
  );
  const [plannerProvider, setPlannerProvider] = useState<"stub" | "openai">(
    "stub",
  );
  const [plannerPersist, setPlannerPersist] = useState(true);
  const [plannerInputId, setPlannerInputId] = useState<number | "">("");

  const [writerMode, setWriterMode] = useState<"draft" | "caption" | "revise">(
    "draft",
  );
  const [writerProvider, setWriterProvider] = useState<"stub" | "openai">(
    "stub",
  );
  const [writerPersist, setWriterPersist] = useState(true);
  const [writerPieceId, setWriterPieceId] = useState<number | "">("");
  const [writerInputId, setWriterInputId] = useState<number | "">("");

  const [storyMode, setStoryMode] = useState<"single_piece" | "batch_period">(
    "single_piece",
  );
  const [storyProvider, setStoryProvider] = useState<"stub" | "openai">("stub");
  const [storyPersist, setStoryPersist] = useState(false);
  const [storyPieceId, setStoryPieceId] = useState<number | "">("");

  const [orquestadorEventType, setOrquestadorEventType] = useState<
    "manual_run" | "period_started" | "input_created"
  >("manual_run");
  const [orquestadorPlannerProvider, setOrquestadorPlannerProvider] = useState<
    "stub" | "openai"
  >("stub");
  const [orquestadorInputId, setOrquestadorInputId] = useState<number | "">("");

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);

  const filteredPiezas = piezas.filter((pieza) => {
    if (!deferredSearch.trim()) {
      return true;
    }

    const term = deferredSearch.trim().toLowerCase();

    return [
      pieza.tituloTrabajo,
      pieza.estado.estado,
      pieza.tema?.tema,
      pieza.tipoPieza,
      pieza.briefIndicaciones,
      pieza.notasInternas,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term));
  });

  const pendingInputs = inputsState.filter((input) => !input.aplicado);
  const selectedPeriodo =
    periodos.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ?? null;
  const relatedInputs = pendingInputs.filter(
    (input) => input.periodo?.idPeriodo === selectedPeriodoId,
  );
  const effectiveWriterPieceId =
    writerPieceId !== "" && piezas.some((pieza) => pieza.idPieza === writerPieceId)
      ? writerPieceId
      : (piezas[0]?.idPieza ?? "");
  const effectiveStoryPieceId =
    storyPieceId !== "" && piezas.some((pieza) => pieza.idPieza === storyPieceId)
      ? storyPieceId
      : (piezas[0]?.idPieza ?? "");

  async function fetchJson<T>(path: string) {
    const response = await fetch(path, {
      cache: "no-store",
    });
    const payload = (await response.json()) as { data?: T; error?: string };

    if (!response.ok) {
      throw new Error(payload.error ?? "La solicitud devolvio un error.");
    }

    return payload.data as T;
  }

  async function refreshInputs() {
    const nextInputs = await fetchJson<InputManualListItem[]>("/api/inputs-manuales");
    setInputsState(nextInputs);
  }

  async function refreshPieces(periodId: number | null) {
    if (periodId == null) {
      setPiezas([]);
      return;
    }

    setPiecesLoading(true);

    try {
      const nextPieces = await fetchJson<PiezaContenidoListItem[]>(
        `/api/piezas-contenido?idPeriodo=${periodId}`,
      );
      setPiezas(nextPieces);
    } finally {
      setPiecesLoading(false);
    }
  }

  async function handlePeriodoChange(nextPeriodoId: number | null) {
    setSelectedPeriodoId(nextPeriodoId);
    await refreshPieces(nextPeriodoId);
  }

  async function runAction(
    key: string,
    title: string,
    path: string,
    payload: Record<string, unknown>,
  ) {
    setActionBusy(key);
    setActionOutcome(null);

    try {
      const response = await fetch(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        data?: unknown;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(body.error ?? "La accion devolvio un error.");
      }

      setActionOutcome({
        title,
        detail: summarizePayload(body.data),
        tone: "success",
      });
      await Promise.all([refreshInputs(), refreshPieces(selectedPeriodoId)]);
    } catch (error) {
      setActionOutcome({
        title: `${title} fallo`,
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
      <section className="hero-grid">
        <div className="hero-card hero-main">
          <p className="eyebrow">Aramis Editorial MVP</p>
          <h1>Cabina editorial para correr el motor sin humo ni magia negra.</h1>
          <p className="hero-copy">
            Tu backend ya mueve períodos, inputs, piezas y roles. Esta pantalla
            lo convierte en una cabina interna usable para operar, probar y
            mostrar el flujo completo del MVP.
          </p>
          <div className="hero-tags">
            <span>Monolito modular</span>
            <span>Next.js + Prisma</span>
            <span>Planner / Writer / Story / Orquestador</span>
          </div>
        </div>

        <div className="hero-card hero-side">
          <p className="eyebrow">Estado del día</p>
          <div className="status-stack">
            <div>
              <strong>{clientes.length}</strong>
              <span>clientes activos en cabina</span>
            </div>
            <div>
              <strong>{periodos.length}</strong>
              <span>períodos editoriales visibles</span>
            </div>
            <div>
              <strong>{pendingInputs.length}</strong>
              <span>inputs manuales pendientes</span>
            </div>
            <div>
              <strong>{piezas.length}</strong>
              <span>piezas del período seleccionado</span>
            </div>
          </div>
          <div className="quota-note">
            <span className="quota-pulse" />
            <div>
              <strong>OpenAI puede quedar en pausa.</strong>
              <p>
                La UI ya contempla modo preview y `stub`, así que podés operar
                mientras se destraba la cuota.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="panel panel-periods">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Radar editorial</p>
              <h2>Períodos y piezas</h2>
            </div>
            <select
              className="field"
              value={selectedPeriodoId ?? ""}
              onChange={(event) => {
                void handlePeriodoChange(
                  event.target.value ? Number(event.target.value) : null,
                );
              }}
            >
              {periodos.map((periodo) => (
                <option key={periodo.idPeriodo} value={periodo.idPeriodo}>
                  {periodo.planComercial.cliente.nombre} · {formatDate(periodo.fechaInicio)}
                </option>
              ))}
            </select>
          </div>

          {selectedPeriodo ? (
            <div className="period-badge">
              <div>
                <strong>{selectedPeriodo.planComercial.cliente.nombre}</strong>
                <span>
                  {selectedPeriodo.estado.estado} · {formatDate(selectedPeriodo.fechaInicio)}
                </span>
              </div>
              <span>
                {selectedPeriodo.planComercial.cantidadPosts} posts /{" "}
                {selectedPeriodo.planComercial.cantidadReels} reels
              </span>
            </div>
          ) : null}

          <div className="toolbar">
            <input
              className="field"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por título, tema o estado"
            />
            <span className="toolbar-meta">
              {piecesLoading ? "cargando piezas..." : `${filteredPiezas.length} visibles`}
            </span>
          </div>

          <div className="piece-list">
            {filteredPiezas.map((pieza) => (
              <article key={pieza.idPieza} className="piece-card">
                <div className="piece-topline">
                  <span className={`pill pill-${pieza.tipoPieza}`}>{pieza.tipoPieza}</span>
                  <span className="pill pill-muted">{pieza.estado.estado}</span>
                  <span className="piece-date">{formatDate(pieza.fechaPlanificada)}</span>
                </div>
                <h3>{pieza.tituloTrabajo}</h3>
                <p>{truncate(pieza.briefIndicaciones, 140)}</p>
                <div className="piece-meta">
                  <span>Tema: {pieza.tema?.tema ?? "sin tema"}</span>
                  <span>Orden: {pieza.ordenCalendario ?? "-"}</span>
                  <span>Draft: {pieza.draft ? "sí" : "no"}</span>
                  <span>Caption: {pieza.caption ? "sí" : "no"}</span>
                  <span>Stories: {pieza.historias ? "sí" : "no"}</span>
                </div>
              </article>
            ))}

            {filteredPiezas.length === 0 ? (
              <div className="empty-state">
                <strong>No hay piezas para mostrar.</strong>
                <p>Probá otro período o aflojá el filtro.</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="panel panel-actions">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Consola interna</p>
              <h2>Disparadores manuales</h2>
            </div>
          </div>

          <div className="action-stack">
            <section className="action-card">
              <div className="action-card-head">
                <h3>Planner</h3>
                <span>plan del período</span>
              </div>
              <div className="field-grid">
                <select
                  className="field"
                  value={plannerMode}
                  onChange={(event) =>
                    setPlannerMode(
                      event.target.value as "initial_plan" | "replan",
                    )
                  }
                >
                  <option value="initial_plan">initial_plan</option>
                  <option value="replan">replan</option>
                </select>
                <select
                  className="field"
                  value={plannerProvider}
                  onChange={(event) =>
                    setPlannerProvider(event.target.value as "stub" | "openai")
                  }
                >
                  {providerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={plannerInputId}
                  onChange={(event) =>
                    setPlannerInputId(
                      event.target.value ? Number(event.target.value) : "",
                    )
                  }
                >
                  <option value="">sin input manual</option>
                  {relatedInputs.map((input) => (
                    <option key={input.idInput} value={input.idInput}>
                      #{input.idInput} · {input.tipoInput}
                    </option>
                  ))}
                </select>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={plannerPersist}
                    onChange={(event) => setPlannerPersist(event.target.checked)}
                  />
                  <span>persistir resultado</span>
                </label>
              </div>
              <button
                className="action-button"
                type="button"
                disabled={selectedPeriodoId == null || actionBusy === "planner"}
                onClick={() =>
                  runAction("planner", "Planner ejecutado", "/api/planner/run", {
                    mode: plannerMode,
                    idPeriodo: selectedPeriodoId,
                    provider: plannerProvider,
                    persist: plannerPersist,
                    ...(plannerInputId !== "" ? { idInput: plannerInputId } : {}),
                  })
                }
              >
                {actionBusy === "planner" ? "Corriendo Planner..." : "Correr Planner"}
              </button>
            </section>

            <section className="action-card">
              <div className="action-card-head">
                <h3>Writer</h3>
                <span>draft, caption o revise</span>
              </div>
              <div className="field-grid">
                <select
                  className="field"
                  value={effectiveWriterPieceId}
                  onChange={(event) =>
                    setWriterPieceId(
                      event.target.value ? Number(event.target.value) : "",
                    )
                  }
                >
                  <option value="">elegir pieza</option>
                  {piezas.map((pieza) => (
                    <option key={pieza.idPieza} value={pieza.idPieza}>
                      #{pieza.idPieza} · {pieza.tituloTrabajo}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={writerMode}
                  onChange={(event) =>
                    setWriterMode(
                      event.target.value as "draft" | "caption" | "revise",
                    )
                  }
                >
                  <option value="draft">draft</option>
                  <option value="caption">caption</option>
                  <option value="revise">revise</option>
                </select>
                <select
                  className="field"
                  value={writerProvider}
                  onChange={(event) =>
                    setWriterProvider(event.target.value as "stub" | "openai")
                  }
                >
                  {providerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={writerInputId}
                  onChange={(event) =>
                    setWriterInputId(
                      event.target.value ? Number(event.target.value) : "",
                    )
                  }
                >
                  <option value="">sin input manual</option>
                  {relatedInputs.map((input) => (
                    <option key={input.idInput} value={input.idInput}>
                      #{input.idInput} · {input.tipoInput}
                    </option>
                  ))}
                </select>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={writerPersist}
                    onChange={(event) => setWriterPersist(event.target.checked)}
                  />
                  <span>persistir resultado</span>
                </label>
              </div>
              <button
                className="action-button"
                type="button"
                disabled={!effectiveWriterPieceId || actionBusy === "writer"}
                onClick={() =>
                  runAction("writer", "Writer ejecutado", "/api/writer/run", {
                    mode: writerMode,
                    idPieza: effectiveWriterPieceId,
                    provider: writerProvider,
                    persist: writerPersist,
                    ...(writerInputId !== "" ? { idInput: writerInputId } : {}),
                  })
                }
              >
                {actionBusy === "writer" ? "Corriendo Writer..." : "Correr Writer"}
              </button>
            </section>

            <section className="action-card">
              <div className="action-card-head">
                <h3>Story Adapter</h3>
                <span>single_piece o batch_period</span>
              </div>
              <div className="field-grid">
                <select
                  className="field"
                  value={storyMode}
                  onChange={(event) =>
                    setStoryMode(
                      event.target.value as "single_piece" | "batch_period",
                    )
                  }
                >
                  <option value="single_piece">single_piece</option>
                  <option value="batch_period">batch_period</option>
                </select>
                <select
                  className="field"
                  value={storyProvider}
                  onChange={(event) =>
                    setStoryProvider(event.target.value as "stub" | "openai")
                  }
                >
                  {providerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={effectiveStoryPieceId}
                  onChange={(event) =>
                    setStoryPieceId(
                      event.target.value ? Number(event.target.value) : "",
                    )
                  }
                  disabled={storyMode !== "single_piece"}
                >
                  <option value="">elegir pieza</option>
                  {piezas.map((pieza) => (
                    <option key={pieza.idPieza} value={pieza.idPieza}>
                      #{pieza.idPieza} · {pieza.tituloTrabajo}
                    </option>
                  ))}
                </select>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={storyPersist}
                    onChange={(event) => setStoryPersist(event.target.checked)}
                  />
                  <span>persistir resultado</span>
                </label>
              </div>
              <button
                className="action-button"
                type="button"
                disabled={
                  (storyMode === "single_piece" && !effectiveStoryPieceId) ||
                  selectedPeriodoId == null ||
                  actionBusy === "story"
                }
                onClick={() =>
                  runAction(
                    "story",
                    "Story Adapter ejecutado",
                    "/api/story-adapter/run",
                    {
                      mode: storyMode,
                      provider: storyProvider,
                      persist: storyPersist,
                      ...(storyMode === "single_piece"
                        ? { idPieza: effectiveStoryPieceId }
                        : { idPeriodo: selectedPeriodoId }),
                    },
                  )
                }
              >
                {actionBusy === "story"
                  ? "Corriendo Story Adapter..."
                  : "Correr Story Adapter"}
              </button>
            </section>

            <section className="action-card">
              <div className="action-card-head">
                <h3>Orquestador</h3>
                <span>resolver y disparar Planner</span>
              </div>
              <div className="field-grid">
                <select
                  className="field"
                  value={orquestadorEventType}
                  onChange={(event) =>
                    setOrquestadorEventType(
                      event.target.value as
                        | "manual_run"
                        | "period_started"
                        | "input_created",
                    )
                  }
                >
                  <option value="manual_run">manual_run</option>
                  <option value="period_started">period_started</option>
                  <option value="input_created">input_created</option>
                </select>
                <select
                  className="field"
                  value={orquestadorPlannerProvider}
                  onChange={(event) =>
                    setOrquestadorPlannerProvider(
                      event.target.value as "stub" | "openai",
                    )
                  }
                >
                  {providerOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      Planner {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={orquestadorInputId}
                  onChange={(event) =>
                    setOrquestadorInputId(
                      event.target.value ? Number(event.target.value) : "",
                    )
                  }
                  disabled={orquestadorEventType === "period_started"}
                >
                  <option value="">sin input manual</option>
                  {pendingInputs.map((input) => (
                    <option key={input.idInput} value={input.idInput}>
                      #{input.idInput} · {input.cliente.nombre} · {input.tipoInput}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="action-button"
                type="button"
                disabled={
                  (orquestadorEventType !== "input_created" &&
                    selectedPeriodoId == null) ||
                  (orquestadorEventType === "input_created" &&
                    orquestadorInputId === "") ||
                  actionBusy === "orquestador"
                }
                onClick={() =>
                  runAction(
                    "orquestador",
                    "Orquestador ejecutado",
                    "/api/orquestador/run",
                    {
                      eventType: orquestadorEventType,
                      plannerProvider: orquestadorPlannerProvider,
                      ...(orquestadorEventType !== "input_created" &&
                      selectedPeriodoId != null
                        ? { idPeriodo: selectedPeriodoId }
                        : {}),
                      ...(orquestadorInputId !== ""
                        ? { idInput: orquestadorInputId }
                        : {}),
                    },
                  )
                }
              >
                {actionBusy === "orquestador"
                  ? "Corriendo Orquestador..."
                  : "Correr Orquestador"}
              </button>
            </section>
          </div>
        </div>

        <div className="panel panel-clients">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Base comercial</p>
              <h2>Clientes y planes</h2>
            </div>
          </div>
          <div className="client-grid">
            {clientes.map((cliente) => {
              const plan = planes.find(
                (currentPlan) => currentPlan.cliente.idCliente === cliente.idCliente,
              );

              return (
                <article key={cliente.idCliente} className="client-card">
                  <div className="client-topline">
                    <span className="pill pill-muted">{cliente.rubro.rubro}</span>
                    <span className="pill pill-active">
                      {cliente.activo ? "activo" : "inactivo"}
                    </span>
                  </div>
                  <h3>{cliente.nombre}</h3>
                  <p>{truncate(cliente.notasEstrategicas ?? cliente.notasGenerales, 130)}</p>
                  <div className="client-meta">
                    <span>
                      Plan: {plan ? `${plan.cantidadPosts} posts / ${plan.cantidadReels} reels` : "sin plan"}
                    </span>
                    <span>
                      Tono: {truncate(cliente.lineamiento?.tono, 48)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="panel panel-inputs">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Pulso manual</p>
              <h2>Inputs pendientes</h2>
            </div>
          </div>
          <div className="input-list">
            {pendingInputs.map((input) => (
              <article key={input.idInput} className="input-card">
                <div className="piece-topline">
                  <span className="pill pill-muted">{input.tipoInput}</span>
                  <span className="piece-date">{formatDate(input.fechaInput)}</span>
                </div>
                <h3>
                  #{input.idInput} · {input.cliente.nombre}
                </h3>
                <p>{truncate(input.detalle, 140)}</p>
                <div className="piece-meta">
                  <span>Origen: {input.origen}</span>
                  <span>
                    Período:{" "}
                    {input.periodo ? formatDate(input.periodo.fechaInicio) : "sin asignar"}
                  </span>
                </div>
              </article>
            ))}

            {pendingInputs.length === 0 ? (
              <div className="empty-state">
                <strong>No hay inputs pendientes.</strong>
                <p>La cola manual está limpia por ahora.</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {actionOutcome ? (
        <aside className={`console-console tone-${actionOutcome.tone}`}>
          <div className="console-head">
            <p className="eyebrow">Última acción</p>
            <strong>{actionOutcome.title}</strong>
          </div>
          <pre>{actionOutcome.detail}</pre>
        </aside>
      ) : null}
    </main>
  );
}
