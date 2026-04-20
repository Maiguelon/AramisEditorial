"use client";

import { useDeferredValue, useState } from "react";

import { AppTabs } from "@/components/app-tabs";
import type { InputManualListItem } from "@/server/modules/input-manual";
import type {
  PlannerExecutionResult,
  PlannerOperation,
  PlannerResult,
} from "@/server/modules/planner";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";
import type {
  PendingReviewPeriodItem,
  PendingReviewSnapshot,
  PendingPiezaTaskItem,
  PiezaContenidoListItem,
} from "@/server/modules/pieza-contenido";

type EditorialCabinaProps = {
  periodos: PeriodoEditorialListItem[];
  inputs: InputManualListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
  pendingTasks: PendingPiezaTaskItem[];
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
};

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "neutral" | "success" | "danger";
};

type RegenerationField = "draft" | "caption" | "historias";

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

function buildTaskForm(task: PendingPiezaTaskItem | null) {
  return {
    tituloTrabajo: task?.tituloTrabajo ?? "",
    briefIndicaciones: task?.briefIndicaciones ?? "",
    draft: task?.draft ?? "",
    caption: task?.caption ?? "",
    historias: task?.historias ?? "",
    notasInternas: task?.notasInternas ?? "",
  };
}

function summarizeRevision(period: PendingReviewPeriodItem) {
  return `${period.piezasRevisadas}/${period.totalPiezas} revisadas`;
}

function getTaskDisplayLabel(task: PendingPiezaTaskItem, index: number) {
  const piecePrefix = task.tipoPieza === "reel" ? "R" : "P";
  return `${piecePrefix}${index + 1}: ${truncate(task.tituloTrabajo, 54)}`;
}

function describePlannerOperation(operation: PlannerOperation) {
  switch (operation.action) {
    case "create_piece":
      return `Crear ${operation.tipoPieza}: ${operation.tituloTrabajo}`;
    case "update_piece":
      return `Ajustar pieza #${operation.pieceId}${operation.tituloTrabajo ? `: ${operation.tituloTrabajo}` : ""}`;
    case "mark_discarded":
      return `Descartar pieza #${operation.pieceId}`;
    case "mark_rescheduled":
      return `Reprogramar pieza #${operation.pieceId}`;
  }
}

export function EditorialCabina({
  periodos,
  inputs,
  initialPiezas,
  initialPeriodoId,
  pendingTasks,
  pendingPeriods,
  completedPeriods,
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
  const [regenFieldOpen, setRegenFieldOpen] = useState<RegenerationField | null>(null);
  const [regenPrompt, setRegenPrompt] = useState("");
  const [regenBusyField, setRegenBusyField] = useState<RegenerationField | null>(null);
  const [rebuildProvider, setRebuildProvider] = useState<"stub" | "openai">("stub");
  const [rebuildPrompt, setRebuildPrompt] = useState("");
  const [rebuildProposal, setRebuildProposal] = useState<PlannerResult | null>(null);
  const [rebuildTargetPeriodoId, setRebuildTargetPeriodoId] = useState<number | null>(null);
  const [pendingTasksState, setPendingTasksState] =
    useState<PendingPiezaTaskItem[]>(pendingTasks);
  const [pendingPeriodsState, setPendingPeriodsState] =
    useState<PendingReviewPeriodItem[]>(pendingPeriods);
  const [completedPeriodsState, setCompletedPeriodsState] =
    useState<PendingReviewPeriodItem[]>(completedPeriods);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(
    pendingTasks[0]?.idPieza ?? null,
  );
  const selectedTask =
    pendingTasksState.find((task) => task.idPieza === selectedTaskId) ?? null;
  const [taskForm, setTaskForm] = useState(() => buildTaskForm(pendingTasks[0] ?? null));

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
  const selectedPendingPeriod =
    pendingPeriodsState.find(
      (periodo) => periodo.idPeriodo === selectedTask?.periodo.idPeriodo,
    ) ??
    pendingPeriodsState[0] ??
    null;
  const selectedPeriodTasks = selectedPendingPeriod
    ? pendingTasksState.filter(
        (task) => task.periodo.idPeriodo === selectedPendingPeriod.idPeriodo,
      )
    : [];
  const selectedTaskIndexInPeriod = selectedTask
    ? selectedPeriodTasks.findIndex((task) => task.idPieza === selectedTask.idPieza)
    : -1;
  const previousTaskInPeriod =
    selectedTaskIndexInPeriod > 0
      ? selectedPeriodTasks[selectedTaskIndexInPeriod - 1]
      : null;
  const nextTaskInPeriod =
    selectedTaskIndexInPeriod >= 0
      ? selectedPeriodTasks[selectedTaskIndexInPeriod + 1] ?? null
      : null;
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

  async function refreshPendingTasks(preferredTaskId?: number | null) {
    const snapshot = await fetchJson<PendingReviewSnapshot>(
      "/api/piezas-contenido/pendientes",
    );
    const nextTasks = snapshot.pendingTasks;

    setPendingTasksState(nextTasks);
    setPendingPeriodsState(snapshot.pendingPeriods);
    setCompletedPeriodsState(snapshot.completedPeriods);

    if (nextTasks.length === 0) {
      setSelectedTaskId(null);
      setTaskForm(buildTaskForm(null));
      return;
    }

    const nextSelectedTask =
      (preferredTaskId != null
        ? nextTasks.find((task) => task.idPieza === preferredTaskId)
        : null) ??
      nextTasks.find((task) => task.idPieza === selectedTaskId) ??
      nextTasks[0];
    setSelectedTaskId(nextSelectedTask.idPieza);
    setTaskForm(buildTaskForm(nextSelectedTask));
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
    setRebuildProposal(null);
    setRebuildTargetPeriodoId(null);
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
      await Promise.all([
        refreshInputs(),
        refreshPieces(selectedPeriodoId),
        refreshPendingTasks(),
      ]);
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

  async function handleSelectReviewPeriod(period: PendingReviewPeriodItem) {
    if (period.firstPendingTaskId == null) {
      return;
    }

    const firstTask =
      pendingTasksState.find((task) => task.idPieza === period.firstPendingTaskId) ??
      pendingTasksState.find((task) => task.periodo.idPeriodo === period.idPeriodo) ??
      null;

    if (firstTask) {
      setSelectedTaskId(firstTask.idPieza);
      setTaskForm(buildTaskForm(firstTask));
    }

    await handlePeriodoChange(period.idPeriodo);
  }

  function handleSelectTask(task: PendingPiezaTaskItem) {
    setSelectedTaskId(task.idPieza);
    setTaskForm(buildTaskForm(task));
    setRegenFieldOpen(null);
    setRegenPrompt("");
  }

  function handleSelectTaskById(nextTaskId: number) {
    const nextTask =
      pendingTasksState.find((task) => task.idPieza === nextTaskId) ?? null;

    if (!nextTask) {
      return;
    }

    handleSelectTask(nextTask);
  }

  async function savePendingTask(nextEstado?: "draft" | "lista_interna") {
    if (!selectedTask) {
      return;
    }

    const isApproval = nextEstado === "lista_interna";
    setActionBusy(isApproval ? "task-approve" : "task-save");
    setActionOutcome(null);
    const preferredNextTaskId = isApproval
      ? nextTaskInPeriod?.idPieza ??
        previousTaskInPeriod?.idPieza ??
        pendingTasksState.find(
          (task) =>
            task.periodo.idPeriodo !== selectedTask.periodo.idPeriodo &&
            task.idPieza !== selectedTask.idPieza,
        )?.idPieza ??
        null
      : selectedTask.idPieza;

    const payload = {
      tituloTrabajo: taskForm.tituloTrabajo,
      briefIndicaciones: taskForm.briefIndicaciones || null,
      draft: taskForm.draft || null,
      caption: taskForm.caption || null,
      historias: taskForm.historias || null,
      notasInternas: taskForm.notasInternas || null,
      ...(nextEstado ? { estado: nextEstado } : {}),
    };

    try {
      const response = await fetch(`/api/piezas-contenido/${selectedTask.idPieza}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        data?: PendingPiezaTaskItem;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(body.error ?? "No se pudo actualizar la tarea pendiente.");
      }

      await refreshPendingTasks(preferredNextTaskId);

      if (selectedPeriodoId === selectedTask.periodo.idPeriodo) {
        await refreshPieces(selectedPeriodoId);
      }

      setActionOutcome({
        title: isApproval ? "Tarea aprobada internamente" : "Tarea guardada",
        detail: isApproval
          ? preferredNextTaskId != null
            ? "La pieza paso a lista interna y la cabina avanzo a la siguiente tarea."
            : "La pieza paso a lista interna. No quedan mas tareas pendientes."
          : summarizePayload(body.data),
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: isApproval ? "Aprobacion fallo" : "Guardado fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function regenerateField(field: RegenerationField) {
    if (!selectedTask) {
      return;
    }

    setRegenBusyField(field);
    setActionOutcome(null);

    try {
      if (field === "draft" || field === "caption") {
        const response = await fetch("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: field,
            idPieza: selectedTask.idPieza,
            provider: writerProvider,
            persist: false,
            ...(regenPrompt.trim() ? { instructions: regenPrompt.trim() } : {}),
          }),
        });
        const body = (await response.json()) as {
          data?: {
            result?: {
              draft?: string;
              caption?: string;
            };
          };
          error?: string;
        };

        if (!response.ok) {
          throw new Error(body.error ?? "No se pudo re-generar el contenido.");
        }

        const nextValue =
          field === "draft" ? body.data?.result?.draft : body.data?.result?.caption;

        if (!nextValue) {
          throw new Error("La regeneracion no devolvio contenido util.");
        }

        setTaskForm((current) => ({
          ...current,
          [field]: nextValue,
        }));
      } else {
        const response = await fetch("/api/story-adapter/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "single_piece",
            idPieza: selectedTask.idPieza,
            provider: storyProvider,
            persist: false,
            ...(regenPrompt.trim() ? { instructions: regenPrompt.trim() } : {}),
          }),
        });
        const body = (await response.json()) as {
          data?: {
            result?: {
              historias?: string;
            };
          };
          error?: string;
        };

        if (!response.ok) {
          throw new Error(body.error ?? "No se pudo re-generar historias.");
        }

        const nextValue = body.data?.result?.historias;

        if (!nextValue) {
          throw new Error("La regeneracion no devolvio historias utiles.");
        }

        setTaskForm((current) => ({
          ...current,
          historias: nextValue,
        }));
      }

      setActionOutcome({
        title: `${field === "historias" ? "Historias" : field} re-generado`,
        detail: regenPrompt.trim()
          ? `Se aplico un ajuste puntual: ${regenPrompt.trim()}`
          : "Se genero una nueva variante sin instrucciones extra.",
        tone: "success",
      });
      setRegenFieldOpen(null);
      setRegenPrompt("");
    } catch (error) {
      setActionOutcome({
        title: "Re-generacion fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setRegenBusyField(null);
    }
  }

  async function previewRebuildPeriodo() {
    if (selectedPeriodoId == null || !rebuildPrompt.trim()) {
      return;
    }

    setActionBusy("rebuild-preview");
    setActionOutcome(null);

    try {
      const response = await fetch("/api/planner/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "replan",
          idPeriodo: selectedPeriodoId,
          provider: rebuildProvider,
          persist: false,
          instructions: rebuildPrompt.trim(),
        }),
      });
      const body = (await response.json()) as {
        data?: {
          result?: PlannerResult;
        };
        error?: string;
      };

      if (!response.ok || !body.data?.result) {
        throw new Error(body.error ?? "No se pudo generar la propuesta del periodo.");
      }

      setRebuildProposal(body.data.result);
      setRebuildTargetPeriodoId(selectedPeriodoId);
      setActionOutcome({
        title: "Propuesta de periodo lista",
        detail: body.data.result.summary,
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Propuesta fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function applyRebuildPeriodo() {
    if (
      rebuildProposal == null ||
      rebuildTargetPeriodoId == null ||
      rebuildPrompt.trim().length === 0
    ) {
      return;
    }

    setActionBusy("rebuild-apply");
    setActionOutcome(null);

    try {
      const plannerResponse = await fetch("/api/planner/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          input: {
            mode: "replan",
            idPeriodo: rebuildTargetPeriodoId,
            instructions: rebuildPrompt.trim(),
          },
          result: rebuildProposal,
        }),
      });
      const plannerBody = (await plannerResponse.json()) as {
        data?: PlannerExecutionResult;
        error?: string;
      };

      if (!plannerResponse.ok || !plannerBody.data) {
        throw new Error(plannerBody.error ?? "No se pudo aplicar la propuesta.");
      }

      const writablePieces = plannerBody.data.pieces.filter(
        (piece) =>
          piece.estado !== "descartada" &&
          piece.estado !== "reprogramada" &&
          piece.estado !== "lista_interna" &&
          piece.estado !== "aprobada" &&
          piece.estado !== "publicada",
      );

      for (const piece of writablePieces) {
        const draftResponse = await fetch("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "draft",
            idPieza: piece.idPieza,
            provider: rebuildProvider,
            persist: true,
            instructions: rebuildPrompt.trim(),
          }),
        });
        const draftBody = (await draftResponse.json()) as { error?: string };

        if (!draftResponse.ok) {
          throw new Error(draftBody.error ?? "Fallo la generacion de draft.");
        }

        const captionResponse = await fetch("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "caption",
            idPieza: piece.idPieza,
            provider: rebuildProvider,
            persist: true,
            instructions: rebuildPrompt.trim(),
          }),
        });
        const captionBody = (await captionResponse.json()) as { error?: string };

        if (!captionResponse.ok) {
          throw new Error(captionBody.error ?? "Fallo la generacion de caption.");
        }

        const storiesResponse = await fetch("/api/story-adapter/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "single_piece",
            idPieza: piece.idPieza,
            provider: rebuildProvider,
            persist: true,
            instructions: rebuildPrompt.trim(),
          }),
        });
        const storiesBody = (await storiesResponse.json()) as { error?: string };

        if (!storiesResponse.ok) {
          throw new Error(storiesBody.error ?? "Fallo la generacion de historias.");
        }
      }

      await Promise.all([
        refreshPendingTasks(),
        refreshPieces(rebuildTargetPeriodoId),
      ]);
      setSelectedPeriodoId(rebuildTargetPeriodoId);
      setRebuildProposal(null);
      setRebuildTargetPeriodoId(null);
      setRebuildPrompt("");
      setActionOutcome({
        title: "Periodo replanteado",
        detail:
          writablePieces.length > 0
            ? `Se aplico la propuesta y se generaron contenidos para ${writablePieces.length} piezas.`
            : "Se aplico la propuesta del periodo.",
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Aplicacion fallo",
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
      <section className="cabina-topbar">
        <AppTabs />
        <div className="cabina-heading">
          <div>
            <p className="eyebrow">Aramis</p>
            <h1>Cabina editorial</h1>
          </div>
          <p>
            Revision interna por periodos, pensada para acercar el MVP al producto
            final.
          </p>
        </div>
      </section>

      <section className="review-overview-grid">
        <div className="panel review-summary-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Revisiones pendientes</p>
              <h2>Bloques por periodo</h2>
            </div>
            <span className="toolbar-meta">
              {pendingPeriodsState.length} periodos abiertos
            </span>
          </div>

          <div className="review-period-list">
            {pendingPeriodsState.map((period) => {
              const isSelected = selectedPendingPeriod?.idPeriodo === period.idPeriodo;

              return (
                <button
                  key={period.idPeriodo}
                  type="button"
                  className={`review-period-card${
                    isSelected ? " review-period-card-selected" : ""
                  }`}
                  onClick={() => void handleSelectReviewPeriod(period)}
                >
                  <div className="review-period-card-head">
                    <strong>{period.cliente.nombre}</strong>
                    <span className="review-progress">{summarizeRevision(period)}</span>
                  </div>
                  <div className="review-period-card-meta">
                    <span>{period.etiquetaPeriodo}</span>
                    <span>{period.piezasPendientes} por aprobar</span>
                  </div>
                </button>
              );
            })}

            {pendingPeriodsState.length === 0 ? (
              <div className="empty-state compact-empty">
                <strong>No hay periodos con revision abierta.</strong>
                <p>Lo generado y revisable ya quedo ordenado por ahora.</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="panel review-summary-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Tareas completadas</p>
              <h2>Bloques ya revisados</h2>
            </div>
            <span className="toolbar-meta">
              {completedPeriodsState.length} cerrados
            </span>
          </div>

          <div className="review-period-list">
            {completedPeriodsState.slice(0, 6).map((period) => (
              <article
                key={period.idPeriodo}
                className="review-period-card review-period-card-done"
              >
                <div className="review-period-card-head">
                  <strong>{period.cliente.nombre}</strong>
                  <span className="review-progress review-progress-done">
                    {period.etiquetaPeriodo}
                  </span>
                </div>
                <div className="review-period-card-meta">
                  <span>{period.totalPiezas} piezas revisadas</span>
                  <span>Bloque completo</span>
                </div>
              </article>
            ))}

            {completedPeriodsState.length === 0 ? (
              <div className="empty-state compact-empty">
                <strong>Todavia no hay bloques cerrados.</strong>
                <p>Cuando cierres un periodo completo, aparece aca como referencia.</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="panel pending-workspace">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Revision interna</p>
            <h2>Tarea en curso</h2>
          </div>
          {selectedPendingPeriod ? (
            <span className="toolbar-meta">
              {selectedPendingPeriod.cliente.nombre} - {selectedPendingPeriod.etiquetaPeriodo}
            </span>
          ) : null}
        </div>
        {selectedTask ? (
          <div className="pending-editor-grid">
            <div className="pending-task-context">
              <div className="pending-piece-toolbar">
                <div className="pending-piece-switcher">
                  <button
                    className="piece-nav-button"
                    type="button"
                    disabled={!previousTaskInPeriod}
                    onClick={() =>
                      previousTaskInPeriod
                        ? handleSelectTaskById(previousTaskInPeriod.idPieza)
                        : undefined
                    }
                  >
                    Anterior
                  </button>
                  <select
                    className="field pending-piece-select"
                    value={selectedTask.idPieza}
                    onChange={(event) => handleSelectTaskById(Number(event.target.value))}
                  >
                    {selectedPeriodTasks.map((task, index) => (
                      <option key={task.idPieza} value={task.idPieza}>
                        {getTaskDisplayLabel(task, index)}
                      </option>
                    ))}
                  </select>
                  <button
                    className="piece-nav-button"
                    type="button"
                    disabled={!nextTaskInPeriod}
                    onClick={() =>
                      nextTaskInPeriod
                        ? handleSelectTaskById(nextTaskInPeriod.idPieza)
                        : undefined
                    }
                  >
                    Siguiente
                  </button>
                </div>
                <span className="piece-count-badge">
                  {selectedTaskIndexInPeriod + 1} / {selectedPeriodTasks.length} por revisar
                </span>
              </div>
              <div className="piece-topline">
                <span className={`pill pill-${selectedTask.tipoPieza}`}>
                  {selectedTask.tipoPieza}
                </span>
                <span className="pill pill-muted">{selectedTask.estado.estado}</span>
                <span className="piece-date">
                  {formatDate(selectedTask.fechaPlanificada)}
                </span>
              </div>
              <div className="pending-task-meta">
                <div>
                  <strong>Cliente</strong>
                  <span>{selectedTask.cliente.nombre}</span>
                </div>
                <div>
                  <strong>Periodo</strong>
                  <span>
                    {selectedPendingPeriod?.etiquetaPeriodo ??
                      formatDate(selectedTask.periodo.fechaInicio)}
                  </span>
                </div>
                <div>
                  <strong>En bloque</strong>
                  <span>
                    {selectedTaskIndexInPeriod + 1} de {selectedPeriodTasks.length} por revisar
                  </span>
                </div>
              </div>
            </div>
            <div className="pending-editor-column">
              <label className="field-block">
                <span className="field-label">Titulo</span>
                <input
                  className="field"
                  type="text"
                  value={taskForm.tituloTrabajo}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      tituloTrabajo: event.target.value,
                    }))
                  }
                  placeholder="Titulo de trabajo"
                />
              </label>
              <label className="field-block">
                <span className="field-label">Idea / indicacion</span>
                <textarea
                  className="field field-textarea"
                  value={taskForm.briefIndicaciones}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      briefIndicaciones: event.target.value,
                    }))
                  }
                  placeholder="Brief / indicaciones"
                />
              </label>
              <div className="field-block">
                <div className="field-label-row">
                  <span className="field-label">Draft</span>
                  <button
                    className="mini-action"
                    type="button"
                    onClick={() =>
                      setRegenFieldOpen((current) =>
                        current === "draft" ? null : "draft",
                      )
                    }
                  >
                    Re-generar
                  </button>
                </div>
                <textarea
                  className="field field-textarea"
                  value={taskForm.draft}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      draft: event.target.value,
                    }))
                  }
                  placeholder="Draft"
                />
                {regenFieldOpen === "draft" ? (
                  <div className="regen-box">
                    <input
                      className="field"
                      type="text"
                      value={regenPrompt}
                      onChange={(event) => setRegenPrompt(event.target.value)}
                      placeholder="Prompt opcional para ajustar el draft"
                    />
                    <div className="regen-actions">
                      <button
                        className="mini-action"
                        type="button"
                        disabled={regenBusyField === "draft"}
                        onClick={() => {
                          setRegenFieldOpen(null);
                          setRegenPrompt("");
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        className="mini-action mini-action-primary"
                        type="button"
                        disabled={regenBusyField === "draft"}
                        onClick={() => void regenerateField("draft")}
                      >
                        {regenBusyField === "draft" ? "Generando..." : "Aplicar"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="pending-editor-column">
              <div className="field-block">
                <div className="field-label-row">
                  <span className="field-label">Caption</span>
                  <button
                    className="mini-action"
                    type="button"
                    onClick={() =>
                      setRegenFieldOpen((current) =>
                        current === "caption" ? null : "caption",
                      )
                    }
                  >
                    Re-generar
                  </button>
                </div>
                <textarea
                  className="field field-textarea"
                  value={taskForm.caption}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      caption: event.target.value,
                    }))
                  }
                  placeholder="Caption"
                />
                {regenFieldOpen === "caption" ? (
                  <div className="regen-box">
                    <input
                      className="field"
                      type="text"
                      value={regenPrompt}
                      onChange={(event) => setRegenPrompt(event.target.value)}
                      placeholder="Prompt opcional para ajustar el caption"
                    />
                    <div className="regen-actions">
                      <button
                        className="mini-action"
                        type="button"
                        disabled={regenBusyField === "caption"}
                        onClick={() => {
                          setRegenFieldOpen(null);
                          setRegenPrompt("");
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        className="mini-action mini-action-primary"
                        type="button"
                        disabled={regenBusyField === "caption"}
                        onClick={() => void regenerateField("caption")}
                      >
                        {regenBusyField === "caption" ? "Generando..." : "Aplicar"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="field-block">
                <div className="field-label-row">
                  <span className="field-label">Historias</span>
                  <button
                    className="mini-action"
                    type="button"
                    onClick={() =>
                      setRegenFieldOpen((current) =>
                        current === "historias" ? null : "historias",
                      )
                    }
                  >
                    Re-generar
                  </button>
                </div>
                <textarea
                  className="field field-textarea"
                  value={taskForm.historias}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      historias: event.target.value,
                    }))
                  }
                  placeholder="Historias"
                />
                {regenFieldOpen === "historias" ? (
                  <div className="regen-box">
                    <input
                      className="field"
                      type="text"
                      value={regenPrompt}
                      onChange={(event) => setRegenPrompt(event.target.value)}
                      placeholder="Prompt opcional para ajustar historias"
                    />
                    <div className="regen-actions">
                      <button
                        className="mini-action"
                        type="button"
                        disabled={regenBusyField === "historias"}
                        onClick={() => {
                          setRegenFieldOpen(null);
                          setRegenPrompt("");
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        className="mini-action mini-action-primary"
                        type="button"
                        disabled={regenBusyField === "historias"}
                        onClick={() => void regenerateField("historias")}
                      >
                        {regenBusyField === "historias" ? "Generando..." : "Aplicar"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              <label className="field-block">
                <span className="field-label">Notas</span>
                <textarea
                  className="field field-textarea"
                  value={taskForm.notasInternas}
                  onChange={(event) =>
                    setTaskForm((current) => ({
                      ...current,
                      notasInternas: event.target.value,
                    }))
                  }
                  placeholder="Notas internas"
                />
              </label>
            </div>
            <div className="pending-editor-actions">
              <button
                className="action-button secondary-action"
                type="button"
                disabled={actionBusy === "task-save" || actionBusy === "task-approve"}
                onClick={() => void savePendingTask()}
              >
                {actionBusy === "task-save" ? "Guardando..." : "Guardar iteracion"}
              </button>
              <button
                className="action-button"
                type="button"
                disabled={actionBusy === "task-save" || actionBusy === "task-approve"}
                onClick={() => void savePendingTask("lista_interna")}
              >
                {actionBusy === "task-approve"
                  ? "Aprobando..."
                  : "Dar visto bueno"}
              </button>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <strong>No hay tarea seleccionada.</strong>
            <p>Cuando haya piezas pendientes de revision, apareceran aqui.</p>
          </div>
        )}
      </section>

      <section className="dashboard-grid">
        <div className="panel panel-periods">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Radar editorial</p>
              <h2>Periodos y piezas</h2>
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
                  {periodo.planComercial.cliente.nombre} - {formatDate(periodo.fechaInicio)}
                </option>
              ))}
            </select>
          </div>

          {selectedPeriodo ? (
            <div className="period-badge">
              <div>
                <strong>{selectedPeriodo.planComercial.cliente.nombre}</strong>
                <span>
                  {selectedPeriodo.estado.estado} - {formatDate(selectedPeriodo.fechaInicio)}
                </span>
              </div>
              <span>
                {selectedPeriodo.planComercial.cantidadPosts} posts /{" "}
                {selectedPeriodo.planComercial.cantidadReels} reels
              </span>
            </div>
          ) : null}

          <section className="period-rebuild-card">
            <div className="period-rebuild-head">
              <div>
                <p className="eyebrow">Recrear periodo</p>
                <h3>Propuesta antes de escribir</h3>
              </div>
              <select
                className="field period-rebuild-provider"
                value={rebuildProvider}
                onChange={(event) =>
                  setRebuildProvider(event.target.value as "stub" | "openai")
                }
              >
                {providerOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              className="field field-textarea"
              value={rebuildPrompt}
              onChange={(event) => setRebuildPrompt(event.target.value)}
              placeholder="Ej: rehacer abril con foco en este producto, sumar una pieza extra o reemplazar el post mas debil."
            />
            <div className="period-rebuild-actions">
              <button
                className="action-button secondary-action"
                type="button"
                disabled={
                  selectedPeriodoId == null ||
                  !rebuildPrompt.trim() ||
                  actionBusy === "rebuild-preview" ||
                  actionBusy === "rebuild-apply"
                }
                onClick={() => void previewRebuildPeriodo()}
              >
                {actionBusy === "rebuild-preview"
                  ? "Proponiendo..."
                  : "Proponer cambios"}
              </button>
              <button
                className="action-button"
                type="button"
                disabled={
                  rebuildProposal == null ||
                  actionBusy === "rebuild-preview" ||
                  actionBusy === "rebuild-apply"
                }
                onClick={() => void applyRebuildPeriodo()}
              >
                {actionBusy === "rebuild-apply"
                  ? "Aplicando..."
                  : "Aprobar propuesta"}
              </button>
            </div>

            {rebuildProposal ? (
              <div className="period-proposal-box">
                <div className="selected-client-summary">
                  <strong>Propuesta lista</strong>
                  <span>{rebuildProposal.summary}</span>
                  <span>{rebuildProposal.operations.length} operaciones</span>
                </div>
                <div className="period-proposal-list">
                  {rebuildProposal.operations.map((operation, index) => (
                    <article key={`${operation.action}-${index}`} className="period-proposal-item">
                      <strong>{describePlannerOperation(operation)}</strong>
                      <p>{operation.reason}</p>
                    </article>
                  ))}
                  {rebuildProposal.operations.length === 0 ? (
                    <div className="empty-state compact-empty">
                      <strong>No hay operaciones propuestas.</strong>
                      <p>Planner no encontro cambios necesarios para ese pedido.</p>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>

          <div className="toolbar">
            <input
              className="field"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por titulo, tema o estado"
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
                  <span>Draft: {pieza.draft ? "si" : "no"}</span>
                  <span>Caption: {pieza.caption ? "si" : "no"}</span>
                  <span>Stories: {pieza.historias ? "si" : "no"}</span>
                </div>
              </article>
            ))}

            {filteredPiezas.length === 0 ? (
              <div className="empty-state">
                <strong>No hay piezas para mostrar.</strong>
                <p>Prueba otro periodo o afloja el filtro.</p>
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
                <span>plan del periodo</span>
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
                      #{input.idInput} - {input.tipoInput}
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
                      #{pieza.idPieza} - {pieza.tituloTrabajo}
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
                      #{input.idInput} - {input.tipoInput}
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
                      #{pieza.idPieza} - {pieza.tituloTrabajo}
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
                      #{input.idInput} - {input.cliente.nombre} - {input.tipoInput}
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
                      ...(orquestadorInputId !== "" ? { idInput: orquestadorInputId } : {}),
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
                  #{input.idInput} - {input.cliente.nombre}
                </h3>
                <p>{truncate(input.detalle, 140)}</p>
                <div className="piece-meta">
                  <span>Origen: {input.origen}</span>
                  <span>
                    Periodo:{" "}
                    {input.periodo ? formatDate(input.periodo.fechaInicio) : "sin asignar"}
                  </span>
                </div>
              </article>
            ))}

            {pendingInputs.length === 0 ? (
              <div className="empty-state">
                <strong>No hay inputs pendientes.</strong>
                <p>La cola manual esta limpia por ahora.</p>
              </div>
            ) : null}
          </div>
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
