"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AppTabs } from "@/components/app-tabs";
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

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "success" | "danger";
};

const NEW_RUBRO_VALUE = "__new_rubro__";

function formatRubroLabel(value: string) {
  return value.replace(/_/g, " ");
}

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

function truncate(value: string | null | undefined, max = 140) {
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
  const [piecesLoading, setPiecesLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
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
    : "Sin plan";
  const selectedPeriodoLabel = selectedPeriodo
    ? formatDate(selectedPeriodo.fechaInicio)
    : "Sin periodo";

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
      throw new Error(payload.error ?? "La solicitud devolvio un error.");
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

  async function refreshPieces(periodoId: number | null) {
    if (periodoId == null) {
      setPiezas([]);
      return;
    }

    setPiecesLoading(true);

    try {
      const nextPieces = await fetchJson<PiezaContenidoListItem[]>(
        `/api/piezas-contenido?idPeriodo=${periodoId}`,
      );
      setPiezas(nextPieces);
    } finally {
      setPiecesLoading(false);
    }
  }

  async function handleUpdateCliente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionBusy("info");
    setActionOutcome(null);

    const payload = {
      nombre: infoForm.nombre,
      rubro: infoForm.rubro,
      notasGenerales: infoForm.notasGenerales || null,
      notasEstrategicas: infoForm.notasEstrategicas || null,
      especificacionesContenido: infoForm.especificacionesContenido || null,
      bloqueCierreCaption: infoForm.bloqueCierreCaption || null,
      datosContacto: infoForm.datosContacto || null,
      activo: infoForm.activo,
      lineamiento:
        infoForm.tono.trim() && infoForm.temas.trim() && infoForm.audiencia.trim()
          ? {
              tono: infoForm.tono,
              temas: infoForm.temas,
              audiencia: infoForm.audiencia,
              aEvitar: infoForm.aEvitar || null,
            }
          : undefined,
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
        title: "Cliente actualizado",
        detail: summarizePayload(result),
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Edicion de cliente fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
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
        title: "Plan comercial guardado",
        detail: summarizePayload(result),
        tone: "success",
      });
      setPlanComposerOpen(false);
    } catch (error) {
      setActionOutcome({
        title: "Plan comercial fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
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
        title: "Periodo editorial",
        detail: "Primero necesitas guardar un plan comercial para este cliente.",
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

      const nextPeriodos = await refreshPeriodos();
      setSelectedPeriodoId(result.idPeriodo);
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
        title: "Periodo editorial creado",
        detail: summarizePayload(
          nextPeriodos.find((periodo) => periodo.idPeriodo === result.idPeriodo) ??
            result,
        ),
        tone: "success",
      });
      setPeriodoComposerOpen(false);
      setPeriodosListOpen(true);
    } catch (error) {
      setActionOutcome({
        title: "Periodo editorial fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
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
        title: "Alta retroactiva",
        detail: "Selecciona un periodo valido antes de cargar contenido.",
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
      await refreshPieces(idPeriodo);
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
      setActionOutcome({
        title: "Contenido retroactivo guardado",
        detail: summarizePayload(result),
        tone: "success",
      });
      setRetroPieceComposerOpen(false);
    } catch (error) {
      setActionOutcome({
        title: "Alta retroactiva fallo",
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
      <section className="cabina-topbar client-detail-topbar">
        <AppTabs />
        <div className="cabina-heading client-detail-heading">
          <div>
            <p className="eyebrow">Ficha de cliente</p>
            <h1>{cliente.nombre}</h1>
            <div className="client-detail-tags">
              <span>{formatRubroLabel(cliente.rubro.rubro)}</span>
              <span>{cliente.activo ? "activo" : "inactivo"}</span>
              <span>{selectedPlanLabel}</span>
              <span>{selectedPeriodoLabel}</span>
            </div>
          </div>
          <div className="client-detail-actions">
            <div className="clients-stat-strip" aria-label="Resumen del cliente">
              <article className="clients-stat-card">
                <strong>{planes.length}</strong>
                <span>planes</span>
              </article>
              <article className="clients-stat-card">
                <strong>{periodos.length}</strong>
                <span>periodos</span>
              </article>
              <article className="clients-stat-card">
                <strong>{piezas.length}</strong>
                <span>piezas</span>
              </article>
            </div>
            <Link href="/clientes" className="mini-action client-detail-back">
              Volver
            </Link>
          </div>
        </div>
      </section>

      <section className="client-detail-grid">
        <div className="client-detail-main">
          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Datos base</p>
                <h2>Info y lineamientos</h2>
              </div>
            </div>
            <form
              className="field-grid client-form-grid client-detail-form"
              onSubmit={handleUpdateCliente}
            >
              <label className="client-field">
                <span className="client-field-label">Nombre</span>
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
                  placeholder="Nombre del cliente"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Rubro</span>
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
                  <option value={NEW_RUBRO_VALUE}>Crear nuevo rubro</option>
                </select>
              </label>
              {infoRubroMode === "new" ? (
                <label className="client-field">
                  <span className="client-field-label">Nuevo rubro</span>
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
                    placeholder="Ej. Medicina estetica"
                  />
                </label>
              ) : null}
              <label className="client-field">
                <span className="client-field-label">Notas generales</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.notasGenerales}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      notasGenerales: event.target.value,
                    }))
                  }
                  placeholder="Contexto operativo y acuerdos"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Notas estrategicas</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.notasEstrategicas}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      notasEstrategicas: event.target.value,
                    }))
                  }
                  placeholder="Objetivos, diferenciales, foco comercial"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Especificaciones editoriales</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.especificacionesContenido}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      especificacionesContenido: event.target.value,
                    }))
                  }
                  placeholder="Formatos, categorias validas, reglas y restricciones"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Bloque cierre caption</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.bloqueCierreCaption}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      bloqueCierreCaption: event.target.value,
                    }))
                  }
                  placeholder="Cierre fijo para captions, si aplica"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Datos de contacto</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.datosContacto}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      datosContacto: event.target.value,
                    }))
                  }
                  placeholder="Firma comercial reutilizable"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Audiencia</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.audiencia}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      audiencia: event.target.value,
                    }))
                  }
                  placeholder="A quien le hablamos"
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Temas / territorios</span>
                <textarea
                  className="field field-textarea"
                  value={infoForm.temas}
                  onChange={(event) =>
                    setInfoForm((current) => ({
                      ...current,
                      temas: event.target.value,
                    }))
                  }
                  placeholder="Ejes editoriales frecuentes"
                />
              </label>
              <label className="client-field client-field-compact">
                <span className="client-field-label">Tono</span>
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
                  placeholder="Ej. cercano, profesional, claro"
                />
              </label>
              <label className="client-field client-field-compact">
                <span className="client-field-label">A evitar</span>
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
                  placeholder="Temas, palabras o enfoques"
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
                <span>cliente activo</span>
              </label>
              <button
                className="action-button"
                type="submit"
                disabled={
                  actionBusy === "info" ||
                  !infoForm.nombre.trim() ||
                  !infoForm.rubro.trim()
                }
              >
                {actionBusy === "info" ? "Guardando..." : "Guardar datos"}
              </button>
            </form>
          </section>

        </div>

        <aside className="client-detail-side">
          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Operacion</p>
                <h2>Plan comercial</h2>
              </div>
              <button
                className="mini-action"
                type="button"
                onClick={() => setPlanComposerOpen((current) => !current)}
              >
                {planComposerOpen ? "Cerrar alta" : "Editar plan"}
              </button>
            </div>
            <div className="selected-client-summary">
              <strong>Plan vigente</strong>
              <span>{selectedPlanLabel}</span>
              <span>
                {selectedPlan?.incluyePauta ? "Incluye pauta" : "Sin pauta"}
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
                    placeholder="Cantidad de posts"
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
                    placeholder="Cantidad de reels"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Costo</span>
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
                    placeholder="Costo"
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
                  <span>incluye pauta</span>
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
                  <span>dejar como plan vigente</span>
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
                  {actionBusy === "plan" ? "Guardando..." : "Guardar plan"}
                </button>
              </form>
            ) : null}
          </section>

          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Inicio operativo</p>
                <h2>Periodo editorial</h2>
              </div>
              <div className="client-panel-actions">
                <button
                  className="mini-action"
                  type="button"
                  onClick={() => setPeriodosListOpen((current) => !current)}
                  disabled={periodos.length === 0}
                >
                  {periodosListOpen ? "Ocultar" : "Ver periodos"}
                </button>
                <button
                  className="mini-action mini-action-primary"
                  type="button"
                  onClick={() =>
                    setPeriodoComposerOpen((current) => !current)
                  }
                >
                  {periodoComposerOpen ? "Cerrar alta" : "Nuevo periodo"}
                </button>
              </div>
            </div>
            <div className="selected-client-summary">
              <strong>
                {selectedPeriodo
                  ? `Periodo seleccionado: ${formatDate(selectedPeriodo.fechaInicio)}`
                  : "Sin periodos editoriales"}
              </strong>
              <span>
                {selectedPeriodo
                  ? `${selectedPeriodo.estado.estado} - ${piezas.length} piezas visibles.`
                  : "Crea el primer periodo para empezar a operar contenido."}
              </span>
            </div>
            {periodoComposerOpen ? (
              <form
                className="field-grid plan-form-grid client-labeled-form"
                onSubmit={handleCreatePeriodo}
              >
                <label className="client-field">
                  <span className="client-field-label">Fecha inicio</span>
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
                  <span className="client-field-label">Estado inicial</span>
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
                    <option value="borrador">borrador</option>
                    <option value="generado">generado</option>
                    <option value="en_revision">en_revision</option>
                    <option value="cerrado">cerrado</option>
                  </select>
                </label>
                <label className="client-field">
                  <span className="client-field-label">Observaciones</span>
                  <textarea
                    className="field field-textarea"
                    value={periodoForm.observaciones}
                    onChange={(event) =>
                      setPeriodoForm((current) => ({
                        ...current,
                        observaciones: event.target.value,
                      }))
                    }
                    placeholder="Observaciones del periodo"
                  />
                </label>
                <button
                  className="action-button"
                  type="submit"
                  disabled={actionBusy === "periodo" || !periodoForm.fechaInicio}
                >
                  {actionBusy === "periodo" ? "Guardando..." : "Crear periodo"}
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
                    onClick={() => {
                      setSelectedPeriodoId(periodo.idPeriodo);
                      setRetroPieceForm((current) => ({
                        ...current,
                        idPeriodo: String(periodo.idPeriodo),
                      }));
                      void refreshPieces(periodo.idPeriodo);
                    }}
                  >
                    <div className="piece-topline">
                      <span className="pill pill-muted">{periodo.estado.estado}</span>
                      <span className="piece-date">
                        {formatDate(periodo.fechaInicio)}
                      </span>
                    </div>
                    <h3>Periodo #{periodo.idPeriodo}</h3>
                    <p>{truncate(periodo.observaciones, 110)}</p>
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section className="panel client-panel-compact">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Carga manual</p>
                <h2>Contenido retroactivo</h2>
              </div>
              <button
                className="mini-action"
                type="button"
                onClick={() =>
                  setRetroPieceComposerOpen((current) => !current)
                }
              >
                {retroPieceComposerOpen ? "Cerrar alta" : "Cargar contenido"}
              </button>
            </div>
            <div className="client-collapsed-summary">
              <strong>
                {selectedPeriodo
                  ? `Periodo ${formatDate(selectedPeriodo.fechaInicio)}`
                  : "Sin periodo seleccionado"}
              </strong>
              <span>
                {selectedPeriodo
                  ? `${piezas.length} piezas cargadas en el periodo seleccionado.`
                  : "Crea o selecciona un periodo antes de cargar contenido."}
              </span>
            </div>
            {retroPieceComposerOpen ? (
              <form
                className="field-grid retro-piece-form-grid client-labeled-form"
                onSubmit={handleCreateRetroPiece}
              >
                <label className="client-field">
                  <span className="client-field-label">Periodo</span>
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
                    <option value="">Seleccionar periodo</option>
                    {periodos.map((periodo) => (
                      <option key={periodo.idPeriodo} value={periodo.idPeriodo}>
                        {formatDate(periodo.fechaInicio)} - {periodo.estado.estado}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="client-field">
                  <span className="client-field-label">Tipo</span>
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
                  <span className="client-field-label">Titulo de trabajo</span>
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
                    placeholder="Titulo de trabajo"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Fecha planificada</span>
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
                  <span className="client-field-label">Brief / indicaciones</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.briefIndicaciones}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        briefIndicaciones: event.target.value,
                      }))
                    }
                    placeholder="Brief o indicaciones"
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
                  <span className="client-field-label">Historias</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.historias}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        historias: event.target.value,
                      }))
                    }
                    placeholder="Historias"
                  />
                </label>
                <label className="client-field">
                  <span className="client-field-label">Notas internas</span>
                  <textarea
                    className="field field-textarea"
                    value={retroPieceForm.notasInternas}
                    onChange={(event) =>
                      setRetroPieceForm((current) => ({
                        ...current,
                        notasInternas: event.target.value,
                      }))
                    }
                    placeholder="Notas internas"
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
                    ? "Guardando..."
                    : "Guardar contenido"}
                </button>
              </form>
            ) : null}
          </section>
        </aside>
      </section>

      <section className="panel client-panel-compact">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Revision</p>
            <h2>Piezas del periodo seleccionado</h2>
          </div>
          <span className="toolbar-meta">{selectedPeriodoLabel}</span>
        </div>
        <div className="piece-list client-piece-list">
          {piezas.map((pieza) => (
            <article key={pieza.idPieza} className="piece-card">
              <div className="piece-topline">
                <span className={`pill pill-${pieza.tipoPieza}`}>
                  {pieza.tipoPieza}
                </span>
                <span className="pill pill-muted">{pieza.estado.estado}</span>
                <span className="piece-date">
                  {formatDate(pieza.fechaPlanificada)}
                </span>
              </div>
              <h3>{pieza.tituloTrabajo}</h3>
              <p>{truncate(pieza.briefIndicaciones, 150)}</p>
              <div className="piece-meta">
                <span>Draft: {pieza.draft ? "si" : "no"}</span>
                <span>Caption: {pieza.caption ? "si" : "no"}</span>
                <span>Stories: {pieza.historias ? "si" : "no"}</span>
              </div>
            </article>
          ))}
          {piezas.length === 0 ? (
            <div className="empty-state">
              <strong>
                {piecesLoading ? "Cargando piezas..." : "No hay piezas cargadas."}
              </strong>
              <p>Usa el formulario retroactivo para empezar a poblar este periodo.</p>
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
