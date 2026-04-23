"use client";

import { useState } from "react";

import { buildPeriodPieceTargetObservation } from "@/lib/period-piece-target";
import type {
  PlannerExecutionResult,
  PlannerResult,
} from "@/server/modules/planner";
import type {
  PendingPiezaTaskItem,
  PendingReviewPeriodItem,
  PendingReviewSnapshot,
  PiezaContenidoListItem,
} from "@/server/modules/pieza-contenido";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";

import {
  buildTaskForm,
  summarizePayload,
  type ActionOutcome,
  type EditorialCabinaProps,
  type RegenerationField,
  type TaskFormState,
} from "./shared";

type JsonEnvelope<T> = {
  data?: T;
  error?: string;
};

type WriterPreviewResponse = {
  result?: {
    draft?: string;
    caption?: string;
  };
};

type StoryPreviewResponse = {
  result?: {
    historias?: string;
  };
};

async function requestJson<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    cache: "no-store",
    ...init,
  });
  const payload = (await response.json()) as JsonEnvelope<T>;

  if (!response.ok) {
    throw new Error(payload.error ?? "La solicitud devolvio un error.");
  }

  return payload.data as T;
}

function isHydratedPieceState(estado: string) {
  return !new Set([
    "descartada",
    "reprogramada",
    "lista_interna",
    "aprobada",
    "publicada",
  ]).has(estado);
}

export function useEditorialCabinaController({
  periodos,
  activePlans,
  initialPiezas,
  initialPeriodoId,
  pendingTasks,
  pendingPeriods,
  completedPeriods,
}: EditorialCabinaProps) {
  const [periodosState, setPeriodosState] = useState(periodos);
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<number | null>(
    initialPeriodoId,
  );
  const [piezas, setPiezas] = useState<PiezaContenidoListItem[]>(initialPiezas);
  const [piecesLoading, setPiecesLoading] = useState(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
  const [regenFieldOpen, setRegenFieldOpen] = useState<RegenerationField | null>(
    null,
  );
  const [regenPrompt, setRegenPrompt] = useState("");
  const [regenBusyField, setRegenBusyField] =
    useState<RegenerationField | null>(null);
  const [recreatePieceOpen, setRecreatePieceOpen] = useState(false);
  const [recreatePiecePrompt, setRecreatePiecePrompt] = useState("");
  const [createPeriodOpen, setCreatePeriodOpen] = useState(false);
  const [createPeriodPlanId, setCreatePeriodPlanId] = useState<number | null>(
    activePlans[0]?.idPlanComercial ?? null,
  );
  const [createPeriodStartDate, setCreatePeriodStartDate] = useState("");
  const [keepPlanPieceCount, setKeepPlanPieceCount] = useState(true);
  const [customPieceCount, setCustomPieceCount] = useState(
    String(
      Math.max(
        (activePlans[0]?.cantidadPosts ?? 0) + (activePlans[0]?.cantidadReels ?? 0),
        1,
      ),
    ),
  );
  const [rebuildPrompt, setRebuildPrompt] = useState("");
  const [rebuildProposal, setRebuildProposal] = useState<PlannerResult | null>(
    null,
  );
  const [rebuildComposerOpen, setRebuildComposerOpen] = useState(false);
  const [rebuildTargetPeriodoId, setRebuildTargetPeriodoId] = useState<
    number | null
  >(null);
  const [pendingTasksState, setPendingTasksState] =
    useState<PendingPiezaTaskItem[]>(pendingTasks);
  const [pendingPeriodsState, setPendingPeriodsState] =
    useState<PendingReviewPeriodItem[]>(pendingPeriods);
  const [completedPeriodsState, setCompletedPeriodsState] =
    useState<PendingReviewPeriodItem[]>(completedPeriods);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(
    pendingTasks[0]?.idPieza ?? null,
  );
  const [taskForm, setTaskForm] = useState(() => buildTaskForm(pendingTasks[0] ?? null));

  const selectedTask =
    pendingTasksState.find((task) => task.idPieza === selectedTaskId) ?? null;
  const selectedPeriodo =
    periodosState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ?? null;
  const selectedPendingPeriod =
    pendingPeriodsState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ??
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

  function selectTask(task: PendingPiezaTaskItem | null) {
    setSelectedTaskId(task?.idPieza ?? null);
    setTaskForm(buildTaskForm(task));
    setRegenFieldOpen(null);
    setRegenPrompt("");
    setRecreatePieceOpen(false);
    setRecreatePiecePrompt("");
  }

  function sortPeriodosByDate(items: typeof periodosState) {
    return [...items].sort((left, right) => {
      const leftTime = new Date(left.fechaInicio).getTime();
      const rightTime = new Date(right.fechaInicio).getTime();

      return rightTime - leftTime || right.idPeriodo - left.idPeriodo;
    });
  }

  function syncCustomPieceCountWithPlan(planId: number | null) {
    const plan = activePlans.find((item) => item.idPlanComercial === planId);

    if (!plan) {
      return;
    }

    setCustomPieceCount(
      String(Math.max(plan.cantidadPosts + plan.cantidadReels, 1)),
    );
  }

  function updateTaskField(field: keyof TaskFormState, value: string) {
    setTaskForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleRegenerationField(field: RegenerationField) {
    setRegenFieldOpen((current) => (current === field ? null : field));
    setRegenPrompt("");
  }

  function closeRegenerationField() {
    setRegenFieldOpen(null);
    setRegenPrompt("");
  }

  function toggleRecreatePieceComposer() {
    setRecreatePieceOpen((current) => {
      if (current) {
        setRecreatePiecePrompt("");
      }

      return !current;
    });
  }

  function closeRecreatePieceComposer() {
    setRecreatePieceOpen(false);
    setRecreatePiecePrompt("");
  }

  function toggleCreatePeriodComposer() {
    setCreatePeriodOpen((current) => !current);
  }

  function closeCreatePeriodComposer() {
    setCreatePeriodOpen(false);
  }

  function handleCreatePeriodPlanChange(nextPlanId: number) {
    setCreatePeriodPlanId(nextPlanId);
    syncCustomPieceCountWithPlan(nextPlanId);
  }

  async function refreshPendingTasks(preferredTaskId?: number | null) {
    const snapshot = await requestJson<PendingReviewSnapshot>(
      "/api/piezas-contenido/pendientes",
    );
    const nextTasks = snapshot.pendingTasks;

    setPendingTasksState(nextTasks);
    setPendingPeriodsState(snapshot.pendingPeriods);
    setCompletedPeriodsState(snapshot.completedPeriods);

    if (nextTasks.length === 0) {
      if (
        selectedPeriodoId == null ||
        snapshot.pendingPeriods.some((period) => period.idPeriodo === selectedPeriodoId)
      ) {
        selectTask(null);
      }
      return;
    }

    if (
      selectedPeriodoId != null &&
      !snapshot.pendingPeriods.some((period) => period.idPeriodo === selectedPeriodoId)
    ) {
      return;
    }

    const nextSelectedTask =
      (preferredTaskId != null
        ? nextTasks.find((task) => task.idPieza === preferredTaskId)
        : null) ??
      (selectedPeriodoId != null
        ? nextTasks.find((task) => task.periodo.idPeriodo === selectedPeriodoId)
        : null) ??
      nextTasks.find((task) => task.idPieza === selectedTaskId) ??
      nextTasks[0];

    selectTask(nextSelectedTask);
  }

  async function refreshPieces(periodId: number | null) {
    if (periodId == null) {
      setPiezas([]);
      return;
    }

    setPiecesLoading(true);

    try {
      const nextPieces = await requestJson<PiezaContenidoListItem[]>(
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
    setRebuildComposerOpen(false);
    setRebuildPrompt("");
    setCreatePeriodOpen(false);
    selectTask(
      nextPeriodoId == null
        ? null
        : pendingTasksState.find((task) => task.periodo.idPeriodo === nextPeriodoId) ??
            null,
    );
    await refreshPieces(nextPeriodoId);
  }

  async function handleSelectReviewPeriod(period: PendingReviewPeriodItem) {
    await handlePeriodoChange(period.idPeriodo);
  }

  function handleSelectTaskById(nextTaskId: number) {
    const nextTask =
      pendingTasksState.find((task) => task.idPieza === nextTaskId) ?? null;

    if (!nextTask) {
      return;
    }

    selectTask(nextTask);
  }

  async function createPeriodo() {
    if (createPeriodPlanId == null || createPeriodStartDate.trim().length === 0) {
      return;
    }

    let observaciones: string | null = null;

    if (!keepPlanPieceCount) {
      const parsedCustomCount = Number(customPieceCount);

      if (!Number.isInteger(parsedCustomCount) || parsedCustomCount <= 0) {
        setActionOutcome({
          title: "Cantidad invalida",
          detail: "La cantidad custom de piezas debe ser un entero positivo.",
          tone: "danger",
        });
        return;
      }

      observaciones = buildPeriodPieceTargetObservation(parsedCustomCount);
    }

    setActionBusy("period-create");
    setActionOutcome(null);

    try {
      const periodo = await requestJson<PeriodoEditorialListItem>(
        "/api/periodos-editoriales",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            idPlanComercial: createPeriodPlanId,
            fechaInicio: createPeriodStartDate,
            observaciones,
          }),
        },
      );

      setPeriodosState((current) =>
        sortPeriodosByDate([
          periodo,
          ...current.filter((item) => item.idPeriodo !== periodo.idPeriodo),
        ]),
      );
      setSelectedPeriodoId(periodo.idPeriodo);
      setPiezas([]);
      selectTask(null);
      setRebuildProposal(null);
      setRebuildTargetPeriodoId(null);
      setRebuildPrompt("");
      setRebuildComposerOpen(true);
      setCreatePeriodOpen(false);
      setCreatePeriodStartDate("");
      setKeepPlanPieceCount(true);
      syncCustomPieceCountWithPlan(createPeriodPlanId);
      await refreshPieces(periodo.idPeriodo);

      setActionOutcome({
        title: "Periodo creado",
        detail: keepPlanPieceCount
          ? "Se creo el periodo y quedo listo para generar su bloque desde editorial."
          : "Se creo el periodo con una cantidad custom de piezas para este bloque.",
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "No se pudo crear el periodo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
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
      const body = await requestJson<PendingPiezaTaskItem>(
        `/api/piezas-contenido/${selectedTask.idPieza}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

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
          : summarizePayload(body),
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
        const body = await requestJson<WriterPreviewResponse>("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: field,
            idPieza: selectedTask.idPieza,
            persist: false,
            ...(regenPrompt.trim() ? { instructions: regenPrompt.trim() } : {}),
          }),
        });
        const nextValue =
          field === "draft" ? body.result?.draft : body.result?.caption;

        if (!nextValue) {
          throw new Error("La regeneracion no devolvio contenido util.");
        }

        updateTaskField(field, nextValue);
      } else {
        const body = await requestJson<StoryPreviewResponse>(
          "/api/story-adapter/run",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              mode: "single_piece",
              idPieza: selectedTask.idPieza,
              persist: false,
              ...(regenPrompt.trim() ? { instructions: regenPrompt.trim() } : {}),
            }),
          },
        );
        const nextValue = body.result?.historias;

        if (!nextValue) {
          throw new Error("La regeneracion no devolvio historias utiles.");
        }

        updateTaskField("historias", nextValue);
      }

      setActionOutcome({
        title: `${field === "historias" ? "Historias" : field} re-generado`,
        detail: regenPrompt.trim()
          ? `Se aplico un ajuste puntual: ${regenPrompt.trim()}`
          : "Se genero una nueva variante sin instrucciones extra.",
        tone: "success",
      });
      closeRegenerationField();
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

  async function recreatePiece() {
    if (!selectedTask || !recreatePiecePrompt.trim()) {
      return;
    }

    const instructions = recreatePiecePrompt.trim();

    setActionBusy("piece-recreate");
    setActionOutcome(null);

    try {
      const [draftBody, captionBody, storyBody] = await Promise.all([
        requestJson<WriterPreviewResponse>("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "draft",
            idPieza: selectedTask.idPieza,
            persist: false,
            instructions,
          }),
        }),
        requestJson<WriterPreviewResponse>("/api/writer/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "caption",
            idPieza: selectedTask.idPieza,
            persist: false,
            instructions,
          }),
        }),
        requestJson<StoryPreviewResponse>("/api/story-adapter/run", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: "single_piece",
            idPieza: selectedTask.idPieza,
            persist: false,
            instructions,
          }),
        }),
      ]);

      const nextDraft = draftBody.result?.draft;
      const nextCaption = captionBody.result?.caption;
      const nextHistorias = storyBody.result?.historias;

      if (!nextDraft || !nextCaption || !nextHistorias) {
        throw new Error("La recreacion no devolvio una pieza completa.");
      }

      setTaskForm((current) => ({
        ...current,
        draft: nextDraft,
        caption: nextCaption,
        historias: nextHistorias,
      }));
      closeRecreatePieceComposer();
      setActionOutcome({
        title: "Pieza recreada",
        detail: `Se genero una nueva version completa a partir de este pedido: ${instructions}`,
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Recreacion fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function previewRebuildPeriodo() {
    if (selectedPeriodoId == null || !rebuildPrompt.trim()) {
      return;
    }

    setActionBusy("rebuild-preview");
    setActionOutcome(null);

    try {
      const body = await requestJson<{ result?: PlannerResult }>("/api/planner/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "replan",
          idPeriodo: selectedPeriodoId,
          persist: false,
          instructions: rebuildPrompt.trim(),
        }),
      });

      if (!body.result) {
        throw new Error("No se pudo generar la propuesta del periodo.");
      }

      setRebuildProposal(body.result);
      setRebuildTargetPeriodoId(selectedPeriodoId);
      setActionOutcome({
        title: "Propuesta de periodo lista",
        detail: body.result.summary,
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
      const execution = await requestJson<PlannerExecutionResult>(
        "/api/planner/apply",
        {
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
        },
      );

      await Promise.all([
        refreshPendingTasks(),
        refreshPieces(rebuildTargetPeriodoId),
      ]);
      setSelectedPeriodoId(rebuildTargetPeriodoId);
      setRebuildProposal(null);
      setRebuildTargetPeriodoId(null);
      setRebuildComposerOpen(false);
      setRebuildPrompt("");

      const hydratedPieces =
        execution.writerRuns?.filter((run) => run.success).length ??
        execution.pieces.filter((piece) => isHydratedPieceState(piece.estado)).length;

      setActionOutcome({
        title: "Periodo replanteado",
        detail:
          hydratedPieces > 0
            ? `Se aplico la propuesta y se regeneraron contenidos para ${hydratedPieces} piezas.`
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

  return {
    selectedPeriodoId,
    selectedPeriodo,
    piezas,
    piecesLoading,
    pendingPeriods: pendingPeriodsState,
    completedPeriods: completedPeriodsState,
    activePlans,
    selectedPendingPeriod,
    selectedTask,
    selectedPeriodTasks,
    selectedTaskIndexInPeriod,
    previousTaskInPeriod,
    nextTaskInPeriod,
    taskForm,
    regenFieldOpen,
    regenPrompt,
    regenBusyField,
    recreatePieceOpen,
    recreatePiecePrompt,
    createPeriodOpen,
    createPeriodPlanId,
    createPeriodStartDate,
    keepPlanPieceCount,
    customPieceCount,
    rebuildPrompt,
    rebuildProposal,
    rebuildComposerOpen,
    actionBusy,
    actionOutcome,
    setRebuildPrompt,
    setRegenPrompt,
    setRecreatePiecePrompt,
    setCreatePeriodStartDate,
    setKeepPlanPieceCount,
    setCustomPieceCount,
    setRebuildComposerOpen,
    updateTaskField,
    toggleRegenerationField,
    closeRegenerationField,
    toggleRecreatePieceComposer,
    closeRecreatePieceComposer,
    toggleCreatePeriodComposer,
    closeCreatePeriodComposer,
    handleCreatePeriodPlanChange,
    handlePeriodoChange,
    handleSelectReviewPeriod,
    handleSelectTaskById,
    createPeriodo,
    savePendingTask,
    regenerateField,
    recreatePiece,
    previewRebuildPeriodo,
    applyRebuildPeriodo,
  };
}

export type EditorialCabinaController = ReturnType<
  typeof useEditorialCabinaController
>;
