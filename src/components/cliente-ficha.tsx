"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AppTabs } from "@/components/app-tabs";
import type { ClienteListItem } from "@/server/modules/cliente";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";
import type { PiezaContenidoListItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

type ClienteFichaProps = {
  initialCliente: ClienteListItem;
  initialPlanes: PlanComercialListItem[];
  initialPeriodos: PeriodoEditorialListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
};

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "success" | "danger";
};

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
  initialPeriodoId,
}: ClienteFichaProps) {
  const [cliente, setCliente] = useState(initialCliente);
  const [planes, setPlanes] = useState(initialPlanes);
  const [periodos, setPeriodos] = useState(initialPeriodos);
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<number | null>(
    initialPeriodoId,
  );
  const [piezas, setPiezas] = useState(initialPiezas);
  const [piecesLoading, setPiecesLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);

  const selectedPlan =
    planes.find((plan) => plan.activo) ?? planes.at(-1) ?? null;
  const selectedPeriodo =
    periodos.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ??
    periodos[0] ??
    null;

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
      const result = await fetchJson<PlanComercialListItem>("/api/planes-comerciales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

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
      const result = await fetchJson<PeriodoEditorialListItem>("/api/periodos-editoriales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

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
      const result = await fetchJson<PiezaContenidoListItem>("/api/piezas-contenido", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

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
      <AppTabs />

      <section className="hero-grid">
        <div className="hero-card hero-main">
          <p className="eyebrow">Ficha de cliente</p>
          <h1>{cliente.nombre}</h1>
          <p className="hero-copy">
            Aqui concentras la operación de este cliente: datos base, plan vigente,
            primer periodo y carga retroactiva de piezas.
          </p>
          <div className="hero-tags">
            <span>{cliente.rubro.rubro}</span>
            <span>{cliente.activo ? "activo" : "inactivo"}</span>
            <span>{selectedPlan ? "con plan" : "sin plan"}</span>
            <span>{periodos.length} periodos</span>
          </div>
        </div>

        <div className="hero-card hero-side">
          <p className="eyebrow">Navegacion</p>
          <div className="status-stack">
            <div>
              <strong>{planes.length}</strong>
              <span>planes registrados</span>
            </div>
            <div>
              <strong>{periodos.length}</strong>
              <span>periodos editoriales</span>
            </div>
            <div>
              <strong>{piezas.length}</strong>
              <span>piezas del periodo seleccionado</span>
            </div>
          </div>
          <Link href="/clientes" className="subtle-link">
            Volver al listado de clientes
          </Link>
        </div>
      </section>

      <section className="detail-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Datos base</p>
              <h2>Editar info</h2>
            </div>
          </div>
          <form className="field-grid client-form-grid" onSubmit={handleUpdateCliente}>
            <input
              className="field"
              type="text"
              value={infoForm.nombre}
              onChange={(event) =>
                setInfoForm((current) => ({ ...current, nombre: event.target.value }))
              }
              placeholder="Nombre del cliente"
            />
            <input
              className="field"
              type="text"
              value={infoForm.rubro}
              onChange={(event) =>
                setInfoForm((current) => ({ ...current, rubro: event.target.value }))
              }
              placeholder="Rubro"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.notasGenerales}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  notasGenerales: event.target.value,
                }))
              }
              placeholder="Notas generales"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.notasEstrategicas}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  notasEstrategicas: event.target.value,
                }))
              }
              placeholder="Notas estrategicas"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.especificacionesContenido}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  especificacionesContenido: event.target.value,
                }))
              }
              placeholder="Especificaciones editoriales: categorias validas, formatos por tipo de pieza, reglas de antes/despues, restricciones, etc."
            />
            <textarea
              className="field field-textarea"
              value={infoForm.bloqueCierreCaption}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  bloqueCierreCaption: event.target.value,
                }))
              }
              placeholder="Bloque de cierre fijo para captions, si aplica"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.datosContacto}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  datosContacto: event.target.value,
                }))
              }
              placeholder="Datos de contacto o firma comercial reutilizable"
            />
            <input
              className="field"
              type="text"
              value={infoForm.tono}
              onChange={(event) =>
                setInfoForm((current) => ({ ...current, tono: event.target.value }))
              }
              placeholder="Tono"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.temas}
              onChange={(event) =>
                setInfoForm((current) => ({ ...current, temas: event.target.value }))
              }
              placeholder="Temas"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.audiencia}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  audiencia: event.target.value,
                }))
              }
              placeholder="Audiencia"
            />
            <textarea
              className="field field-textarea"
              value={infoForm.aEvitar}
              onChange={(event) =>
                setInfoForm((current) => ({
                  ...current,
                  aEvitar: event.target.value,
                }))
              }
              placeholder="A evitar"
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={infoForm.activo}
                onChange={(event) =>
                  setInfoForm((current) => ({ ...current, activo: event.target.checked }))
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
              {actionBusy === "info" ? "Guardando..." : "Guardar datos del cliente"}
            </button>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Operacion</p>
              <h2>Plan comercial</h2>
            </div>
          </div>
          <div className="selected-client-summary">
            <strong>Plan vigente</strong>
            <span>
              {selectedPlan
                ? `${selectedPlan.cantidadPosts} posts / ${selectedPlan.cantidadReels} reels`
                : "Todavia no hay plan cargado"}
            </span>
            <span>
              {selectedPlan?.incluyePauta ? "Incluye pauta" : "Sin pauta"}
              {selectedPlan?.costo ? ` · $${selectedPlan.costo}` : ""}
            </span>
          </div>
          <form className="field-grid plan-form-grid" onSubmit={handleCreatePlan}>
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
            <input
              className="field"
              type="number"
              min="0"
              step="0.01"
              value={planForm.costo}
              onChange={(event) =>
                setPlanForm((current) => ({ ...current, costo: event.target.value }))
              }
              placeholder="Costo"
            />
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
                  setPlanForm((current) => ({ ...current, activo: event.target.checked }))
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
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Inicio operativo</p>
              <h2>Periodo editorial</h2>
            </div>
          </div>
          <div className="selected-client-summary">
            <strong>Inicio de contratacion / primer periodo</strong>
            <span>
              Carga aqui la fecha de arranque para habilitar contenido retroactivo y
              trabajo editorial sobre este cliente.
            </span>
          </div>
          <form className="field-grid plan-form-grid" onSubmit={handleCreatePeriodo}>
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
            <select
              className="field"
              value={periodoForm.estado}
              onChange={(event) =>
                setPeriodoForm((current) => ({ ...current, estado: event.target.value }))
              }
            >
              <option value="borrador">borrador</option>
              <option value="generado">generado</option>
              <option value="en_revision">en_revision</option>
              <option value="cerrado">cerrado</option>
            </select>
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
            <button
              className="action-button"
              type="submit"
              disabled={actionBusy === "periodo" || !periodoForm.fechaInicio}
            >
              {actionBusy === "periodo" ? "Guardando..." : "Crear periodo"}
            </button>
          </form>
          <div className="stack-list">
            {periodos.map((periodo) => (
              <button
                key={periodo.idPeriodo}
                type="button"
                className={`piece-card client-card-button${
                  selectedPeriodoId === periodo.idPeriodo ? " client-card-selected" : ""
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
                  <span className="piece-date">{formatDate(periodo.fechaInicio)}</span>
                </div>
                <h3>Periodo #{periodo.idPeriodo}</h3>
                <p>{truncate(periodo.observaciones, 110)}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Carga manual</p>
              <h2>Contenido retroactivo</h2>
            </div>
          </div>
          <form className="field-grid retro-piece-form-grid" onSubmit={handleCreateRetroPiece}>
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
                  {formatDate(periodo.fechaInicio)} · {periodo.estado.estado}
                </option>
              ))}
            </select>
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
            <textarea
              className="field field-textarea"
              value={retroPieceForm.briefIndicaciones}
              onChange={(event) =>
                setRetroPieceForm((current) => ({
                  ...current,
                  briefIndicaciones: event.target.value,
                }))
              }
              placeholder="Brief / indicaciones"
            />
            <textarea
              className="field field-textarea"
              value={retroPieceForm.draft}
              onChange={(event) =>
                setRetroPieceForm((current) => ({ ...current, draft: event.target.value }))
              }
              placeholder="Draft"
            />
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
            <button
              className="action-button"
              type="submit"
              disabled={
                actionBusy === "retro-piece" ||
                !retroPieceForm.idPeriodo ||
                !retroPieceForm.tituloTrabajo.trim()
              }
            >
              {actionBusy === "retro-piece" ? "Guardando..." : "Guardar contenido"}
            </button>
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Revision</p>
            <h2>Piezas del periodo seleccionado</h2>
          </div>
          <span className="toolbar-meta">
            {selectedPeriodo ? formatDate(selectedPeriodo.fechaInicio) : "sin periodo"}
          </span>
        </div>
        <div className="piece-list">
          {piezas.map((pieza) => (
            <article key={pieza.idPieza} className="piece-card">
              <div className="piece-topline">
                <span className={`pill pill-${pieza.tipoPieza}`}>{pieza.tipoPieza}</span>
                <span className="pill pill-muted">{pieza.estado.estado}</span>
                <span className="piece-date">{formatDate(pieza.fechaPlanificada)}</span>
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
              <strong>{piecesLoading ? "Cargando piezas..." : "No hay piezas cargadas."}</strong>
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
