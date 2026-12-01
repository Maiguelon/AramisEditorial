"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { ActionFeedback, type ActionOutcome } from "@/components/action-feedback";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  clientGuidelinesError,
  readClientGuidelines,
} from "@/components/client-guidelines-form";
import { formatIndustryLabel, formatStatusLabel } from "@/lib/ui-labels";
import type { ClienteListItem } from "@/server/modules/cliente";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";
import type { PiezaContenidoListItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";
import type { RubroListItem } from "@/server/modules/rubro";

type ClienteFichaProps = {
  initialCliente: ClienteListItem;
  initialPlanes: PlanComercialListItem[];
  initialPeriodos: PeriodoEditorialListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialRubros: RubroListItem[];
  initialPeriodoId: number | null;
};

const NEW_RUBRO_VALUE = "__new_rubro__";

function formatRubroLabel(value: string) {
  return formatIndustryLabel(value);
}

function formatDate(value: string | null) {
  if (!value) {
    return "No date";
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function truncate(value: string | null | undefined, max = 140) {
  if (!value) {
    return "No details provided.";
  }

  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max).trim()}...`;
}

export function ClienteFicha({
  initialCliente,
  initialPlanes,
  initialPeriodos,
  initialPiezas,
  initialRubros,
  initialPeriodoId,
}: ClienteFichaProps) {
  const [cliente, setCliente] = useState(initialCliente);
  const [planes, setPlanes] = useState(initialPlanes);
  const [periodos, setPeriodos] = useState(initialPeriodos);
  const [rubros, setRubros] = useState(initialRubros);
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<number | null>(
    initialPeriodoId,
  );
  const [piezas, setPiezas] = useState(initialPiezas);
  const [detailView, setDetailView] = useState<"profile" | "content">("profile");
  const periodContentButton = useRef<HTMLButtonElement>(null);
  const [piecesLoading, setPiecesLoading] = useState(false);
  const [piecesLoadError, setPiecesLoadError] = useState<string | null>(null);
  const piecesRequest = useRef<AbortController | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
  const [showGuidelinesError, setShowGuidelinesError] = useState(false);
  const [infoRubroMode, setInfoRubroMode] = useState<"existing" | "new">(
    "existing",
  );
  const [planComposerOpen, setPlanComposerOpen] = useState(false);
  const [periodoComposerOpen, setPeriodoComposerOpen] = useState(false);
  const [periodosListOpen, setPeriodosListOpen] = useState(false);
  const [retroPieceComposerOpen, setRetroPieceComposerOpen] = useState(false);

  const selectedPlan =
    planes.find((plan) => plan.activo) ?? planes.at(-1) ?? null;
  const selectedPeriodo =
    periodos.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ??
    periodos[0] ??
    null;
  const selectedPlanLabel = selectedPlan
    ? `${selectedPlan.cantidadPosts} posts / ${selectedPlan.cantidadReels} reels`
    : "No plan";
  const [infoForm, setInfoForm] = useState({
    nombre: initialCliente.nombre,
    rubro: initialCliente.rubro.rubro,
    notasGenerales: initialCliente.notasGenerales ?? "",
    notasEstrategicas: initialCliente.notasEstrategicas ?? "",
    especificacionesContenido: initialCliente.especificacionesContenido ?? "",
    bloqueCierreCaption: initialCliente.bloqueCierreCaption ?? "",
    datosContacto: initialCliente.datosContacto ?? "",
    activo: initialCliente.activo,
    tono: initialCliente.lineamiento?.tono ?? "",
    temas: initialCliente.lineamiento?.temas ?? "",
    audiencia: initialCliente.lineamiento?.audiencia ?? "",
    aEvitar: initialCliente.lineamiento?.aEvitar ?? "",
  });
  const [planForm, setPlanForm] = useState({
    cantidadPosts: String(selectedPlan?.cantidadPosts ?? 12),
    cantidadReels: String(selectedPlan?.cantidadReels ?? 4),
    incluyePauta: selectedPlan?.incluyePauta ?? false,
    costo: selectedPlan?.costo ?? "",
    activo: true,
  });
  const [periodoForm, setPeriodoForm] = useState({
    fechaInicio: "",
    estado: "borrador",
    observaciones: "",
  });
  const [retroPieceForm, setRetroPieceForm] = useState({
    idPeriodo: String(initialPeriodoId ?? initialPeriodos[0]?.idPeriodo ?? ""),
    tipoPieza: "post" as "post" | "reel" | "story" | "carousel",
    tituloTrabajo: "",
    fechaPlanificada: "",
    briefIndicaciones: "",
    draft: "",
    caption: "",
    historias: "",
    notasInternas: "",
  });

  async function fetchJson<T>(path: string, init?: RequestInit) {
    const response = await fetch(path, {
      cache: "no-store",
      ...init,
    });
    const payload = (await response.json()) as { data?: T; error?: string };

    if (!response.ok) {
      throw new Error(payload.error ?? "The request failed.");
    }

    return payload.data as T;
  }

  async function refreshPeriodos() {
    const nextPeriodos = await fetchJson<PeriodoEditorialListItem[]>(
      `/api/periodos-editoriales?idCliente=${cliente.idCliente}`,
    );
    setPeriodos(nextPeriodos);
    return nextPeriodos;
  }

  async function refreshRubros() {
    const nextRubros = await fetchJson<RubroListItem[]>("/api/rubros");
    setRubros(nextRubros);
    return nextRubros;
  }

  async function refreshPieces(periodoId: number) {
    piecesRequest.current?.abort();
    const request = new AbortController();
    piecesRequest.current = request;

    setPiezas([]);
    setPiecesLoadError(null);
    setPiecesLoading(true);

    try {
      const nextPieces = await fetchJson<PiezaContenidoListItem[]>(
        `/api/piezas-contenido?idPeriodo=${periodoId}`,
        { signal: request.signal },
      );
      if (!request.signal.aborted) {
        setPiezas(nextPieces);
      }
    } catch (error) {
      if (!request.signal.aborted) {
        setPiecesLoadError(
          error instanceof Error ? error.message : "An unexpected error occurred.",
        );
      }
    } finally {
      if (!request.signal.aborted) {
        setPiecesLoading(false);
      }
    }
  }

  function openPeriodContent(periodoId: number) {
    setDetailView("content");
    if (periodoId === selectedPeriodoId && !piecesLoadError) return;

    setSelectedPeriodoId(periodoId);
    setRetroPieceForm((current) => ({ ...current, idPeriodo: String(periodoId) }));
    setActionOutcome(null);
    void refreshPieces(periodoId);
  }

  async function handleUpdateCliente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionOutcome(null);
    const guidelines = readClientGuidelines(infoForm, cliente.lineamiento != null);
    setShowGuidelinesError(!guidelines.valid);

    if (!guidelines.valid) {
      return;
    }

    setActionBusy("info");
    const payload = {
      nombre: infoForm.nombre,
      rubro: infoForm.rubro,
      notasGenerales: infoForm.notasGenerales || null,
      notasEstrategicas: infoForm.notasEstrategicas || null,
      especificacionesContenido: infoForm.especificacionesContenido || null,
      bloqueCierreCaption: infoForm.bloqueCierreCaption || null,
      datosContacto: infoForm.datosContacto || null,
      activo: infoForm.activo,
      lineamiento: guidelines.lineamiento,
    };

    try {
      const result = await fetchJson<ClienteListItem>(
        `/api/clientes/${cliente.idCliente}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      setCliente(result);
      await refreshRubros();
      setInfoForm({
        nombre: result.nombre,
        rubro: result.rubro.rubro,
        notasGenerales: result.notasGenerales ?? "",
        notasEstrategicas: result.notasEstrategicas ?? "",
        especificacionesContenido: result.especificacionesContenido ?? "",
        bloqueCierreCaption: result.bloqueCierreCaption ?? "",
        datosContacto: result.datosContacto ?? "",
        activo: result.activo,
        tono: result.lineamiento?.tono ?? "",
        temas: result.lineamiento?.temas ?? "",
        audiencia: result.lineamiento?.audiencia ?? "",
        aEvitar: result.lineamiento?.aEvitar ?? "",
      });
      setInfoRubroMode("existing");
      setActionOutcome({
        title: "Client updated",
        detail: `${result.nombre} was updated successfully.`,
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Could not update client",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCreatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionBusy("plan");
    setActionOutcome(null);

    const payload = {
      idCliente: cliente.idCliente,
      cantidadPosts: Number(planForm.cantidadPosts),
      cantidadReels: Number(planForm.cantidadReels),
      incluyePauta: planForm.incluyePauta,
      costo: planForm.costo.trim() ? Number(planForm.costo) : null,
      activo: planForm.activo,
    };

    try {
      const result = await fetchJson<PlanComercialListItem>(
        "/api/planes-comerciales",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const nextPlanes = await fetchJson<PlanComercialListItem[]>(
        `/api/planes-comerciales?idCliente=${cliente.idCliente}`,
      );
      setPlanes(nextPlanes);
      const nextSelectedPlan =
        nextPlanes.find((plan) => plan.activo) ?? nextPlanes.at(-1) ?? result;
      setPlanForm({
        cantidadPosts: String(nextSelectedPlan.cantidadPosts),
        cantidadReels: String(nextSelectedPlan.cantidadReels),
        incluyePauta: nextSelectedPlan.incluyePauta,
        costo: nextSelectedPlan.costo ?? "",
        activo: true,
      });
      setActionOutcome({
        title: "Service plan saved",
        detail: `Saved a plan with ${result.cantidadPosts} posts and ${result.cantidadReels} reels.`,
        tone: "success",
      });
      setPlanComposerOpen(false);
    } catch (error) {
      setActionOutcome({
        title: "Could not save service plan",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCreatePeriodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPlan) {
      setActionOutcome({
        title: "Editorial period",
        detail: "Save a service plan for this client first.",
        tone: "danger",
      });
      return;
    }

    setActionBusy("periodo");
    setActionOutcome(null);

    const payload = {
      idPlanComercial: selectedPlan.idPlanComercial,
      fechaInicio: periodoForm.fechaInicio,
      estado: periodoForm.estado,
      observaciones: periodoForm.observaciones || null,
    };

    try {
      const result = await fetchJson<PeriodoEditorialListItem>(
        "/api/periodos-editoriales",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      await refreshPeriodos();
      setSelectedPeriodoId(result.idPeriodo);
      setDetailView("content");
      setRetroPieceForm((current) => ({
        ...current,
        idPeriodo: String(result.idPeriodo),
      }));
      setPeriodoForm({
        fechaInicio: "",
        estado: "borrador",
        observaciones: "",
      });
      await refreshPieces(result.idPeriodo);
      setActionOutcome({
        title: "Editorial period created",
        detail: `Created the period starting ${formatDate(result.fechaInicio)}.`,
        tone: "success",
      });
      setPeriodoComposerOpen(false);
      setPeriodosListOpen(true);
    } catch (error) {
      setActionOutcome({
        title: "Could not create editorial period",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCreateRetroPiece(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const idPeriodo = Number(retroPieceForm.idPeriodo);

    if (!Number.isInteger(idPeriodo) || idPeriodo <= 0) {
      setActionOutcome({
        title: "Add existing content",
        detail: "Select a valid period before adding content.",
        tone: "danger",
      });
      return;
    }

    setActionBusy("retro-piece");
    setActionOutcome(null);

    const payload = {
      idPeriodo,
      tipoPieza: retroPieceForm.tipoPieza,
      tituloTrabajo: retroPieceForm.tituloTrabajo,
      fechaPlanificada: retroPieceForm.fechaPlanificada || null,
      briefIndicaciones: retroPieceForm.briefIndicaciones || null,
      draft: retroPieceForm.draft || null,
      caption: retroPieceForm.caption || null,
      historias: retroPieceForm.historias || null,
      notasInternas: retroPieceForm.notasInternas || null,
    };

    try {
      const result = await fetchJson<PiezaContenidoListItem>(
        "/api/piezas-contenido",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      setSelectedPeriodoId(idPeriodo);
      setDetailView("content");
      setRetroPieceForm({
        idPeriodo: String(idPeriodo),
        tipoPieza: "post",
        tituloTrabajo: "",
        fechaPlanificada: "",
        briefIndicaciones: "",
        draft: "",
        caption: "",
        historias: "",
        notasInternas: "",
      });
      await refreshPieces(idPeriodo);
      setActionOutcome({
        title: "Existing content saved",
        detail: `${result.tituloTrabajo} was added to the selected period.`,
        tone: "success",
      });
      setRetroPieceComposerOpen(false);
    } catch (error) {
      setActionOutcome({
        title: "Could not add existing content",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <WorkspaceShell title={cliente.nombre}>
      <div className="workspace-toolbar client-context">
        <Link href="/clientes" className="workspace-back-link">
          <span aria-hidden="true">← </span>All clients
        </Link>
        <div className="client-context-meta">
          <span>{formatRubroLabel(cliente.rubro.rubro)}</span>
          <span className={`client-status${cliente.activo ? " client-status-active" : ""}`}>
            {cliente.activo ? "Active" : "Inactive"}
          </span>
        </div>
      </div>
      <ActionFeedback outcome={actionOutcome} />

      <section className="client-detail-grid">
        <div className="client-detail-main">
          <div className="client-view-switch" role="group" aria-label="Client view">
            <button
              className="mini-action"
              type="button"
              aria-pressed={detailView === "profile"}
              onClick={() => setDetailView("profile")}
            >
              Profile
            </button>
            <button
              ref={periodContentButton}
              className="mini-action"
              type="button"
              aria-pressed={detailView === "content"}
              onClick={() => setDetailView("content")}
            >
              Period content
            </button>
          </div>
          <section className="panel client-panel-compact" hidden={detailView !== "profile"}>
            <div className="panel-head">
              <div>

                <h2>Information and guidelines</h2>
              </div>
            </div>
            <form
              className="field-grid client-form-grid client-detail-form"
              onSubmit={handleUpdateCliente}
            >
              <label className="client-field">
                <span className="client-field-label">Name</span>
                <input
                  className="field"
                  type="text"
                  value={infoForm.nombre}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      nombre: event.target.value,
                    }))
                  }
                  placeholder="Client name"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Industry</span>
                <select
                  className="field"
                  value={infoRubroMode === "new" ? NEW_RUBRO_VALUE : infoForm.rubro}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === NEW_RUBRO_VALUE) {
                      setInfoRubroMode("new");
                      setInfoForm((current) => ({ ...current, rubro: "" }));
                      return;
                    }

                    setInfoRubroMode("existing");
                    setInfoForm((current) => ({ ...current, rubro: value }));
                  }}
                >
                  {rubros.map((rubro) => (
                    <option key={rubro.idRubro} value={rubro.rubro}>
                      {formatRubroLabel(rubro.rubro)} ({rubro.clientesCount})
                    </option>
                  ))}
                  <option value={NEW_RUBRO_VALUE}>Create industry</option>
                </select>
              </label>
              {infoRubroMode === "new" ? (
                <label className="client-field">
                  <span className="client-field-label">New industry</span>
                  <input
                    className="field"
                    type="text"
                    value={infoForm.rubro}
                    onChange={(event) =>
                      setInfoForm((current) => ({
                        ...current,
                        rubro: event.target.value,
                      }))
                    }
                    placeholder="e.g. Aesthetic medicine"
                  />
                </label>
              ) : null}
              <label className="client-field">
                <span className="client-field-label">General notes</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.notasGenerales}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      notasGenerales: event.target.value,
                    }))
                  }
                  placeholder="Operational context and agreements"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Strategy notes</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.notasEstrategicas}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      notasEstrategicas: event.target.value,
                    }))
                  }
                  placeholder="Goals, differentiators, business priorities"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Editorial specifications</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.especificacionesContenido}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      especificacionesContenido: event.target.value,
                    }))
                  }
                  placeholder="Formats, approved categories, rules and restrictions"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Caption closing text</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.bloqueCierreCaption}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      bloqueCierreCaption: event.target.value,
                    }))
                  }
                  placeholder="Standard caption closing text, if applicable"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Contact details</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.datosContacto}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      datosContacto: event.target.value,
                    }))
                  }
                  placeholder="Reusable business signature"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Audience</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.audiencia}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      audiencia: event.target.value,
                    }))
                  }
                  placeholder="Who we are speaking to"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Topics / content pillars</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.temas}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      temas: event.target.value,
                    }))
                  }
                  placeholder="Recurring editorial themes"
                />
              </label>
              <label className="client-field client-field-compact">
                <span className="client-field-label">Tone</span>
                <input
                  className="field"
                  type="text"
                  value={infoForm.tono}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      tono: event.target.value,
                    }))
                  }
                  placeholder="e.g. approachable, professional, clear"
                />
              </label>
              <label className="client-field client-field-compact">
                <span className="client-field-label">Avoid</span>
                <input
                  className="field"
                  type="text"
                  value={infoForm.aEvitar}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      aEvitar: event.target.value,
                    }))
                  }
                  placeholder="Topics, words or approaches"
                />
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={infoForm.activo}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      activo: event.target.checked,
                    }))
                  }
                />
                <span>Active client</span>
              </label>
              {showGuidelinesError ? (
                <p className="client-guidelines-error" role="alert">
                  {clientGuidelinesError}
                </p>
              ) : null}
              <button
                className="action-button"
                type="submit"
                disabled={
                  actionBusy === "info" ||
                  !infoForm.nombre.trim() ||
                  !infoForm.rubro.trim()
                }
              >
                {actionBusy === "info" ? "Saving..." : "Save details"}
              </button>
            </form>
          </section>

          <section className="panel client-panel-compact client-period-content" hidden={detailView !== "content"}>
            <div className="panel-head">
              <h2>Content in the selected period</h2>
              {periodos.length > 0 && (
                <select
                  className="period-filter-field"
                  aria-label="Period for client content"
                  value={selectedPeriodo?.idPeriodo ?? ""}
                  onChange={(event) => openPeriodContent(Number(event.target.value))}
                >
                  {periodos.map((period) => (
                    <option key={period.idPeriodo} value={period.idPeriodo}>
                      {formatDate(period.fechaInicio)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="piece-list client-piece-list">
              {piezas.map((pieza) => (
                <article key={pieza.idPieza} className="piece-card">
                  <div className="piece-topline">
                    <span className={`pill pill-${pieza.tipoPieza}`}>
                      {pieza.tipoPieza}
                    </span>
                    <span className="pill pill-muted">{formatStatusLabel(pieza.estado.estado)}</span>
                    <span className="piece-date">
                      {formatDate(pieza.fechaPlanificada)}
                    </span>
                  </div>
                  <h3>{pieza.tituloTrabajo}</h3>
                  <p>{truncate(pieza.briefIndicaciones, 150)}</p>
                  <div className="piece-meta">
                    <span>Draft: {pieza.draft ? "Yes" : "No"}</span>
                    <span>Caption: {pieza.caption ? "Yes" : "No"}</span>
                    <span>Stories: {pieza.historias ? "Yes" : "No"}</span>
                  </div>
                </article>
              ))}
              {piecesLoadError ? (
                <div className="empty-state" role="alert">
                  <strong>Could not load content.</strong>
                  <p>{piecesLoadError}</p>
                  {selectedPeriodo ? (
                    <button
                      className="mini-action"
                      type="button"
                      onClick={() => void refreshPieces(selectedPeriodo.idPeriodo)}
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
              ) : piecesLoading ? (
                <div className="empty-state" role="status">
                  <strong>Loading content...</strong>
                </div>
              ) : piezas.length === 0 ? (
                <div className="empty-state">
                  <strong>No content yet.</strong>
                  <p>Use the existing content form to add content to this period.</p>
                </div>
              ) : null}
            </div>
          </section>
        </div>

        <aside className="client-detail-side">
          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>

                <h2>Service plan</h2>
              </div>
              <button
                className="mini-action"
                type="button"
                onClick={() => setPlanComposerOpen((current) => !current)}
              >
                {planComposerOpen ? "Close form" : "Edit plan"}
              </button>
            </div>
            <div className="selected-client-summary">
              <strong>Current plan</strong>
              <span>{selectedPlanLabel}</span>
              <span>
                {selectedPlan?.incluyePauta ? "Includes paid ads" : "No paid ads"}
                {selectedPlan?.costo ? ` - $${selectedPlan.costo}` : ""}
              </span>
            </div>
            {planComposerOpen ? (
              <form
                className="field-grid plan-form-grid client-labeled-form"
                onSubmit={handleCreatePlan}
              >
                <label className="client-field">
                  <span className="client-field-label">Posts</span>
                  <input
                    className="field"
                    type="number"
                    min="0"
                    value={planForm.cantidadPosts}
                    onChange={(event) =>
                      setPlanForm((current) => ({
                        ...current,
                        cantidadPosts: event.target.value,
                      }))
                    }
                    placeholder="Number of posts"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Reels</span>
                  <input
                    className="field"
                    type="number"
                    min="0"
                    value={planForm.cantidadReels}
                    onChange={(event) =>
                      setPlanForm((current) => ({
                        ...current,
                        cantidadReels: event.target.value,
                      }))
                    }
                    placeholder="Number of reels"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Cost</span>
                  <input
                    className="field"
                    type="number"
                    min="0"
                    step="0.01"
                    value={planForm.costo}
                    onChange={(event) =>
                      setPlanForm((current) => ({
                        ...current,
                        costo: event.target.value,
                      }))
                    }
                    placeholder="Cost"
                  />
                </label>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={planForm.incluyePauta}
                    onChange={(event) =>
                      setPlanForm((current) => ({
                        ...current,
                        incluyePauta: event.target.checked,
                      }))
                    }
                  />
                  <span>Include paid ads</span>
                </label>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={planForm.activo}
                    onChange={(event) =>
                      setPlanForm((current) => ({
                        ...current,
                        activo: event.target.checked,
                      }))
                    }
                  />
                  <span>Set as current plan</span>
                </label>
                <button
                  className="action-button"
                  type="submit"
                  disabled={
                    actionBusy === "plan" ||
                    planForm.cantidadPosts.trim() === "" ||
                    planForm.cantidadReels.trim() === ""
                  }
                >
                  {actionBusy === "plan" ? "Saving..." : "Save plan"}
                </button>
              </form>
            ) : null}
          </section>

          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>

                <h2>Editorial period</h2>
              </div>
              <div className="client-panel-actions">
                <button
                  className="mini-action"
                  type="button"
                  onClick={() => setPeriodosListOpen((current) => !current)}
                  disabled={periodos.length === 0}
                >
                  {periodosListOpen ? "Hide" : "View periods"}
                </button>
                <button
                  className="mini-action mini-action-primary"
                  type="button"
                  onClick={() =>
                    setPeriodoComposerOpen((current) => !current)
                  }
                >
                  {periodoComposerOpen ? "Close form" : "New period"}
                </button>
              </div>
            </div>
            <div className="selected-client-summary">
              <strong>
                {selectedPeriodo
                  ? `Selected period: ${formatDate(selectedPeriodo.fechaInicio)}`
                  : "No editorial periods"}
              </strong>
              <span>
                {selectedPeriodo
                  ? `${formatStatusLabel(selectedPeriodo.estado.estado)} - ${piezas.length} visible pieces.`
                  : "Create the first period to start managing content."}
              </span>
            </div>
            {periodoComposerOpen ? (
              <form
                className="field-grid plan-form-grid client-labeled-form"
                onSubmit={handleCreatePeriodo}
              >
                <label className="client-field">
                  <span className="client-field-label">Start date</span>
                  <input
                    className="field"
                    type="date"
                    value={periodoForm.fechaInicio}
                    onChange={(event) =>
                      setPeriodoForm((current) => ({
                        ...current,
                        fechaInicio: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Initial status</span>
                  <select
                    className="field"
                    value={periodoForm.estado}
                    onChange={(event) =>
                      setPeriodoForm((current) => ({
                        ...current,
                        estado: event.target.value,
                      }))
                    }
                  >
                    <option value="borrador">Draft</option>
                    <option value="generado">Generated</option>
                    <option value="en_revision">Under review</option>
                    <option value="cerrado">Closed</option>
                  </select>
                </label>
                <label className="client-field">
                  <span className="client-field-label">Notes</span>
                  <textarea
                    className="field field-textarea"
                    value={periodoForm.observaciones}
                    onChange={(event) =>
                      setPeriodoForm((current) => ({
                        ...current,
                        observaciones: event.target.value,
                      }))
                    }
                    placeholder="Period notes"
                  />
                </label>
                <button
                  className="action-button"
                  type="submit"
                  disabled={actionBusy === "periodo" || !periodoForm.fechaInicio}
                >
                  {actionBusy === "periodo" ? "Saving..." : "Create period"}
                </button>
              </form>
            ) : null}
            {periodosListOpen ? (
              <div className="stack-list client-period-list">
                {periodos.map((periodo) => (
                  <button
                    key={periodo.idPeriodo}
                    type="button"
                    className={`piece-card client-card-button${
                      selectedPeriodoId === periodo.idPeriodo
                        ? " client-card-selected"
                        : ""
                    }`}
                    aria-pressed={selectedPeriodoId === periodo.idPeriodo}
                    onClick={() => {
                      openPeriodContent(periodo.idPeriodo);
                      periodContentButton.current?.focus();
                    }}
                  >
                    <div className="piece-topline">
                      <span className="pill pill-muted">{formatStatusLabel(periodo.estado.estado)}</span>
                    </div>
                    <h3>{formatDate(periodo.fechaInicio)}</h3>
                    <p>{truncate(periodo.observaciones, 110)}</p>
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>

                <h2>Existing content</h2>
              </div>
              <button
                className="mini-action"
                type="button"
                onClick={() =>
                  setRetroPieceComposerOpen((current) => !current)
                }
              >
                {retroPieceComposerOpen ? "Close form" : "Add content"}
              </button>
            </div>
            <div className="client-collapsed-summary">
              <strong>
                {selectedPeriodo
                  ? `Period ${formatDate(selectedPeriodo.fechaInicio)}`
                  : "No period selected"}
              </strong>
              <span>
                {selectedPeriodo
                  ? `${piezas.length} pieces in the selected period.`
                  : "Create or select a period before adding content."}
              </span>
            </div>
            {retroPieceComposerOpen ? (
              <form
                className="field-grid retro-piece-form-grid client-labeled-form"
                onSubmit={handleCreateRetroPiece}
              >
                <label className="client-field">
                  <span className="client-field-label">Period</span>
                  <select
                    className="field"
                    value={retroPieceForm.idPeriodo}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        idPeriodo: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select period</option>
                    {periodos.map((periodo) => (
                      <option key={periodo.idPeriodo} value={periodo.idPeriodo}>
                        {formatDate(periodo.fechaInicio)} - {formatStatusLabel(periodo.estado.estado)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="client-field">
                  <span className="client-field-label">Type</span>
                  <select
                    className="field"
                    value={retroPieceForm.tipoPieza}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        tipoPieza: event.target.value as
                          | "post"
                          | "reel"
                          | "story"
                          | "carousel",
                      }))
                    }
                  >
                    <option value="post">post</option>
                    <option value="reel">reel</option>
                    <option value="story">story</option>
                    <option value="carousel">carousel</option>
                  </select>
                </label>
                <label className="client-field">
                  <span className="client-field-label">Working title</span>
                  <input
                    className="field"
                    type="text"
                    value={retroPieceForm.tituloTrabajo}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        tituloTrabajo: event.target.value,
                      }))
                    }
                    placeholder="Working title"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Scheduled date</span>
                  <input
                    className="field"
                    type="date"
                    value={retroPieceForm.fechaPlanificada}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        fechaPlanificada: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Brief / instructions</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.briefIndicaciones}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        briefIndicaciones: event.target.value,
                      }))
                    }
                    placeholder="Brief or instructions"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Draft</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.draft}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        draft: event.target.value,
                      }))
                    }
                    placeholder="Draft"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Caption</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.caption}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        caption: event.target.value,
                      }))
                    }
                    placeholder="Caption"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Stories</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.historias}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        historias: event.target.value,
                      }))
                    }
                    placeholder="Stories"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Internal notes</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.notasInternas}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        notasInternas: event.target.value,
                      }))
                    }
                    placeholder="Internal notes"
                  />
                </label>
                <button
                  className="action-button"
                  type="submit"
                  disabled={
                    actionBusy === "retro-piece" ||
                    !retroPieceForm.idPeriodo ||
                    !retroPieceForm.tituloTrabajo.trim()
                  }
                >
                  {actionBusy === "retro-piece"
                    ? "Saving..."
                    : "Save content"}
                </button>
              </form>
            ) : null}
          </section>
        </aside>
      </section>
    </WorkspaceShell>
  );
}
