"use client";

import { useState } from "react";

import { buildPeriodPieceMixTargetObservation } from "@/lib/period-piece-target";
import type {
  PlannerExecutionResult,
  PlannerOperation,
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

function isVisiblePeriodPieceState(estado: string) {
  return !new Set(["descartada", "reprogramada"]).has(estado);
}

function canGenerateHistorias(operation: PlannerOperation) {
  return operation.action === "create_piece" || operation.action === "update_piece";
}

function buildStorySelections(result: PlannerResult) {
  return result.operations.reduce<Record<number, boolean>>(
    (selections, operation, index) => {
      if (canGenerateHistorias(operation)) {
        selections[index] = operation.generateHistorias;
      }

      return selections;
    },
    {},
  );
}

function withStorySelections(
  result: PlannerResult,
  selections: Record<number, boolean>,
): PlannerResult {
  return {
    ...result,
    operations: result.operations.map((operation, index) => {
      if (!canGenerateHistorias(operation)) {
        return operation;
      }

      return {
        ...operation,
        generateHistorias: selections[index] ?? operation.generateHistorias,
      };
    }),
  };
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
  const [customPostCount, setCustomPostCount] = useState(
    String(Math.max(activePlans[0]?.cantidadPosts ?? 1, 0)),
  );
  const [customReelCount, setCustomReelCount] = useState(
    String(Math.max(activePlans[0]?.cantidadReels ?? 0, 0)),
  );
  const [rebuildPrompt, setRebuildPrompt] = useState("");
  const [rebuildProposal, setRebuildProposal] = useState<PlannerResult | null>(
    null,
  );
  const [rebuildStorySelections, setRebuildStorySelections] = useState<
    Record<number, boolean>
  >({});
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

  const pendingSelectedTask =
    pendingTasksState.find((task) => task.idPieza === selectedTaskId) ??
    null;
  const selectedPeriodo =
    periodosState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ?? null;
  const selectedPendingPeriod =
    pendingPeriodsState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ??
    null;
  const visiblePiezas = piezas.filter((pieza) =>
    isVisiblePeriodPieceState(pieza.estado.estado),
  );
  const visiblePeriodTasks =
    selectedPeriodo == null
      ? []
      : visiblePiezas.map<PendingPiezaTaskItem>((pieza) => ({
          idPieza: pieza.idPieza,
          tipoPieza: pieza.tipoPieza,
          tituloTrabajo: pieza.tituloTrabajo,
          briefIndicaciones: pieza.briefIndicaciones,
          draft: pieza.draft,
          caption: pieza.caption,
          historias: pieza.historias,
          notasInternas: pieza.notasInternas,
          fechaPlanificada: pieza.fechaPlanificada,
          estado: pieza.estado,
          periodo: {
            idPeriodo: selectedPeriodo.idPeriodo,
            fechaInicio: selectedPeriodo.fechaInicio,
          },
          cliente: {
            idCliente: selectedPeriodo.planComercial.cliente.idCliente,
            nombre: selectedPeriodo.planComercial.cliente.nombre,
          },
        }));
  const effectiveSelectedTask =
    pendingSelectedTask ??
    visiblePeriodTasks.find((task) => task.idPieza === selectedTaskId) ??
    null;
  const selectedTask = effectiveSelectedTask;
  const selectedPeriodTasks = selectedPendingPeriod
    ? visiblePeriodTasks
    : pendingTasksState.filter(
        (task) => task.periodo.idPeriodo === selectedPeriodoId,
      );
  const isCreatingPeriodoPlan =
    selectedPeriodo != null && visiblePiezas.length === 0;
  const rebuildMode = isCreatingPeriodoPlan ? "initial_plan" : "replan";
  const selectedTaskIndexInPeriod = effectiveSelectedTask
    ? selectedPeriodTasks.findIndex(
        (task) => task.idPieza === effectiveSelectedTask.idPieza,
      )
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

  function syncCustomPieceCountsWithPlan(planId: number | null) {
    const plan = activePlans.find((item) => item.idPlanComercial === planId);

    if (!plan) {
      return;
    }

    setCustomPostCount(String(Math.max(plan.cantidadPosts, 0)));
    setCustomReelCount(String(Math.max(plan.cantidadReels, 0)));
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

  function toggleRebuildComposer() {
    setRebuildComposerOpen((current) => {
      if (current) {
        setRebuildProposal(null);
        setRebuildStorySelections({});
        setRebuildTargetPeriodoId(null);
        setRebuildPrompt("");
      }

      return !current;
    });
  }

  function toggleCreatePeriodComposer() {
    setCreatePeriodOpen((current) => !current);
  }

  function closeCreatePeriodComposer() {
    setCreatePeriodOpen(false);
  }

  function handleCreatePeriodPlanChange(nextPlanId: number) {
    setCreatePeriodPlanId(nextPlanId);
    syncCustomPieceCountsWithPlan(nextPlanId);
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
    setRebuildStorySelections({});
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
      pendingTasksState.find((task) => task.idPieza === nextTaskId) ??
      visiblePeriodTasks.find((task) => task.idPieza === nextTaskId) ??
      null;

    if (!nextTask) {
      return;
    }

    selectTask(nextTask);
  }

  function toggleRebuildOperationHistorias(index: number) {
    setRebuildStorySelections((current) => ({
      ...current,
      [index]: !current[index],
    }));
  }

  async function createPeriodo() {
    if (createPeriodPlanId == null || createPeriodStartDate.trim().length === 0) {
      return;
    }

    let observaciones: string | null = null;

    if (!keepPlanPieceCount) {
      const parsedCustomPosts = Number(customPostCount);
      const parsedCustomReels = Number(customReelCount);

      if (
        !Number.isInteger(parsedCustomPosts) ||
        !Number.isInteger(parsedCustomReels) ||
        parsedCustomPosts < 0 ||
        parsedCustomReels < 0 ||
        parsedCustomPosts + parsedCustomReels <= 0
      ) {
        setActionOutcome({
          title: "Cantidad invalida",
          detail:
            "La cantidad custom debe tener posts y reels como enteros positivos o cero, con al menos una pieza total.",
          tone: "danger",
        });
        return;
      }

      observaciones = buildPeriodPieceMixTargetObservation({
        posts: parsedCustomPosts,
        reels: parsedCustomReels,
      });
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
      setRebuildStorySelections({});
      setRebuildTargetPeriodoId(null);
      setRebuildPrompt("");
      setRebuildComposerOpen(true);
      setCreatePeriodOpen(false);
      setCreatePeriodStartDate("");
      setKeepPlanPieceCount(true);
      syncCustomPieceCountsWithPlan(createPeriodPlanId);
      await refreshPieces(periodo.idPeriodo);

      setActionOutcome({
        title: "Periodo creado",
        detail: keepPlanPieceCount
          ? "Se creo el periodo y quedo listo para generar su bloque desde editorial."
          : "Se creo el periodo con una cantidad custom de posts y reels para este bloque.",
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
          mode: rebuildMode,
          idPeriodo: selectedPeriodoId,
          persist: false,
          instructions: rebuildPrompt.trim(),
        }),
      });

      if (!body.result) {
        throw new Error("No se pudo generar la propuesta del periodo.");
      }

      setRebuildProposal(body.result);
      setRebuildStorySelections(buildStorySelections(body.result));
      setRebuildTargetPeriodoId(selectedPeriodoId);
      setActionOutcome({
        title: isCreatingPeriodoPlan
          ? "Propuesta de plan lista"
          : "Propuesta de periodo lista",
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
      const resultWithStorySelections = withStorySelections(
        rebuildProposal,
        rebuildStorySelections,
      );
      const execution = await requestJson<PlannerExecutionResult>(
        "/api/planner/apply",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            input: {
              mode: rebuildMode,
              idPeriodo: rebuildTargetPeriodoId,
              instructions: rebuildPrompt.trim(),
            },
            result: resultWithStorySelections,
          }),
        },
      );

      await Promise.all([
        refreshPendingTasks(),
        refreshPieces(rebuildTargetPeriodoId),
      ]);
      setSelectedPeriodoId(rebuildTargetPeriodoId);
      setRebuildProposal(null);
      setRebuildStorySelections({});
      setRebuildTargetPeriodoId(null);
      setRebuildComposerOpen(false);
      setRebuildPrompt("");

      const hydratedPieces =
        execution.writerRuns?.filter((run) => run.success).length ??
        execution.pieces.filter((piece) => isHydratedPieceState(piece.estado)).length;
      const generatedStories =
        execution.storyAdapterRuns?.filter((run) => run.success).length ?? 0;

      setActionOutcome({
        title: isCreatingPeriodoPlan ? "Plan creado" : "Periodo replanteado",
        detail:
          hydratedPieces > 0
            ? `Se aplico la propuesta y se regeneraron contenidos para ${hydratedPieces} piezas. Historias: ${generatedStories}.`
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
    visiblePiezas,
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
    customPostCount,
    customReelCount,
    isCreatingPeriodoPlan,
    rebuildPrompt,
    rebuildProposal,
    rebuildStorySelections,
    rebuildComposerOpen,
    actionBusy,
    actionOutcome,
    setRebuildPrompt,
    setRegenPrompt,
    setRecreatePiecePrompt,
    setCreatePeriodStartDate,
    setKeepPlanPieceCount,
    setCustomPostCount,
    setCustomReelCount,
    setRebuildComposerOpen,
    toggleRebuildComposer,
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
    toggleRebuildOperationHistorias,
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
