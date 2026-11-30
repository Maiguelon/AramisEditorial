"use client";

import { useRef, useState } from "react";

import { buildPeriodPieceMixTargetObservation } from "@/lib/period-piece-target";
import type {
  PlannerExecutionResult,
  PlannerOperation,
  PlannerResult,
  PlannerTipoPieza,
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
  type ActionOutcome,
  type EditorialCabinaProps,
  type RegenerationField,
  type RebuildOperationEditField,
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

const plannerTiposPieza = ["post", "reel", "story", "carousel"] as const;

async function requestJson<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    cache: "no-store",
    ...init,
  });
  const payload = (await response.json()) as JsonEnvelope<T>;

  if (!response.ok) {
    throw new Error(payload.error ?? "The request failed.");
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
  return estado !== "descartada" && estado !== "reprogramada";
}

function isPendingReview(estado: string) {
  return estado === "draft" || estado === "con_cambios";
}

function canGenerateHistorias(operation: PlannerOperation) {
  return operation.action === "create_piece" || operation.action === "update_piece";
}

function canRegeneratePlannerOperation(operation: PlannerOperation) {
  return operation.action === "create_piece" || operation.action === "update_piece";
}

function isPlannerTipoPieza(value: string): value is PlannerTipoPieza {
  return plannerTiposPieza.includes(value as PlannerTipoPieza);
}

function readOrderInput(
  value: string,
  fallback: number | null | undefined,
  emptyValue: number | null | undefined,
) {
  const trimmed = value.trim();

  if (!trimmed) {
    return emptyValue;
  }

  const parsed = Number(trimmed);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readDateInput(
  value: string,
  emptyValue: string | null | undefined,
) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : emptyValue;
}

function describeOperationForPlanner(operation: PlannerOperation) {
  return JSON.stringify(operation, null, 2);
}

function buildOperationRegenerationInstructions(params: {
  baseInstructions: string;
  operation: PlannerOperation;
  specificInstructions: string;
}) {
  return [
    params.baseInstructions.trim()
      ? `Pedido general del plan:\n${params.baseInstructions.trim()}`
      : null,
    "Necesito una nueva variante solo para esta operacion del Planner.",
    "Manten el mismo action de la operacion actual. Si es create_piece, devuelve una sola create_piece con pieceId=null. Si es update_piece, conserva el mismo pieceId.",
    "No propongas cambios para otras piezas del periodo.",
    `Operacion actual:\n${describeOperationForPlanner(params.operation)}`,
    `Pedido especifico:\n${params.specificInstructions.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function pickReplacementOperation(
  currentOperation: PlannerOperation,
  operations: PlannerOperation[],
) {
  if (currentOperation.action === "create_piece") {
    return operations.find((operation) => operation.action === "create_piece") ?? null;
  }

  if (currentOperation.action === "update_piece") {
    return (
      operations.find(
        (operation) =>
          operation.action === "update_piece" &&
          operation.pieceId === currentOperation.pieceId,
      ) ??
      operations.find((operation) => operation.action === "update_piece") ??
      null
    );
  }

  return null;
}

function preservePlanSlot(
  currentOperation: PlannerOperation,
  replacementOperation: PlannerOperation,
): PlannerOperation {
  if (
    currentOperation.action === "create_piece" &&
    replacementOperation.action === "create_piece"
  ) {
    return {
      ...replacementOperation,
      ordenCalendario:
        replacementOperation.ordenCalendario ?? currentOperation.ordenCalendario,
      fechaPlanificada:
        replacementOperation.fechaPlanificada ?? currentOperation.fechaPlanificada,
    };
  }

  return replacementOperation;
}

function updatePlannerOperationField(
  operation: PlannerOperation,
  field: RebuildOperationEditField,
  value: string,
): PlannerOperation {
  switch (operation.action) {
    case "create_piece":
      if (field === "tipoPieza") {
        return isPlannerTipoPieza(value)
          ? { ...operation, tipoPieza: value }
          : operation;
      }

      if (field === "tituloTrabajo") {
        return { ...operation, tituloTrabajo: value };
      }

      if (field === "briefIndicaciones") {
        return {
          ...operation,
          briefIndicaciones: value.trim().length > 0 ? value : null,
        };
      }

      if (field === "ordenCalendario") {
        return {
          ...operation,
          ordenCalendario: readOrderInput(
            value,
            operation.ordenCalendario,
            null,
          ),
        };
      }

      if (field === "fechaPlanificada") {
        return {
          ...operation,
          fechaPlanificada: readDateInput(value, null),
        };
      }

      return { ...operation, reason: value };
    case "update_piece":
      if (field === "tipoPieza") {
        return isPlannerTipoPieza(value)
          ? { ...operation, tipoPieza: value }
          : { ...operation, tipoPieza: undefined };
      }

      if (field === "tituloTrabajo") {
        return {
          ...operation,
          tituloTrabajo: value.trim().length > 0 ? value : undefined,
        };
      }

      if (field === "briefIndicaciones") {
        return {
          ...operation,
          briefIndicaciones: value.trim().length > 0 ? value : undefined,
        };
      }

      if (field === "ordenCalendario") {
        return {
          ...operation,
          ordenCalendario: readOrderInput(
            value,
            operation.ordenCalendario,
            undefined,
          ),
        };
      }

      if (field === "fechaPlanificada") {
        return {
          ...operation,
          fechaPlanificada: readDateInput(value, undefined),
        };
      }

      return { ...operation, reason: value };
    case "mark_rescheduled":
      if (field === "ordenCalendario") {
        return {
          ...operation,
          ordenCalendario: readOrderInput(
            value,
            operation.ordenCalendario,
            null,
          ),
        };
      }

      if (field === "fechaPlanificada") {
        return {
          ...operation,
          fechaPlanificada: readDateInput(value, null),
        };
      }

      if (field === "reason") {
        return { ...operation, reason: value };
      }

      return operation;
    case "mark_discarded":
      return field === "reason" ? { ...operation, reason: value } : operation;
  }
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
  const periodVersion = useRef(0);
  const taskVersion = useRef(0);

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
  const [editingRebuildOperationIndex, setEditingRebuildOperationIndex] =
    useState<number | null>(null);
  const [rebuildOperationPrompt, setRebuildOperationPrompt] = useState("");
  const [rebuildOperationBusyIndex, setRebuildOperationBusyIndex] = useState<
    number | null
  >(null);
  const [rebuildComposerOpen, setRebuildComposerOpen] = useState(false);
  const [rebuildTargetPeriodoId, setRebuildTargetPeriodoId] = useState<
    number | null
  >(null);
  const [pendingPeriodsState, setPendingPeriodsState] =
    useState<PendingReviewPeriodItem[]>(pendingPeriods);
  const [completedPeriodsState, setCompletedPeriodsState] =
    useState<PendingReviewPeriodItem[]>(completedPeriods);
  const initialTask =
    pendingTasks.find((task) => task.periodo.idPeriodo === initialPeriodoId) ??
    initialPiezas.find((piece) => isVisiblePeriodPieceState(piece.estado.estado)) ??
    null;
  const [selectedTaskId, setSelectedTaskId] = useState(initialTask?.idPieza ?? null);
  const [taskForm, setTaskForm] = useState(() => buildTaskForm(initialTask));

  const selectedPeriodo =
    periodosState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ?? null;
  const selectedPendingPeriod =
    pendingPeriodsState.find((periodo) => periodo.idPeriodo === selectedPeriodoId) ??
    null;
  const visiblePiezas = piezas.filter((pieza) =>
    isVisiblePeriodPieceState(pieza.estado.estado),
  );
  const selectedPeriodTasks =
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
  const selectedTask =
    selectedPeriodTasks.find((task) => task.idPieza === selectedTaskId) ?? null;
  const isCreatingPeriodoPlan =
    selectedPeriodo != null && !piecesLoading && visiblePiezas.length === 0;
  const rebuildMode = isCreatingPeriodoPlan ? "initial_plan" : "replan";
  const selectedTaskIndexInPeriod = selectedPeriodTasks.findIndex(
    (task) => task.idPieza === selectedTaskId,
  );
  const previousTaskInPeriod =
    selectedTaskIndexInPeriod > 0
      ? selectedPeriodTasks[selectedTaskIndexInPeriod - 1]
      : null;
  const nextTaskInPeriod =
    selectedTaskIndexInPeriod >= 0
      ? selectedPeriodTasks[selectedTaskIndexInPeriod + 1] ?? null
      : null;

  function selectTask(task: Pick<PendingPiezaTaskItem, "idPieza" | keyof TaskFormState> | null) {
    taskVersion.current += 1;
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
        setEditingRebuildOperationIndex(null);
        setRebuildOperationPrompt("");
        setRebuildOperationBusyIndex(null);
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

  async function refreshReviewSnapshot() {
    const snapshot = await requestJson<PendingReviewSnapshot>(
      "/api/piezas-contenido/pendientes",
    );
    setPendingPeriodsState(snapshot.pendingPeriods);
    setCompletedPeriodsState(snapshot.completedPeriods);
  }

  async function refreshPieces(periodId: number | null) {
    if (periodId == null) {
      setPiezas([]);
      setPiecesLoading(false);
      return [];
    }

    const version = periodVersion.current;
    setPiecesLoading(true);

    try {
      const nextPieces = await requestJson<PiezaContenidoListItem[]>(
        `/api/piezas-contenido?idPeriodo=${periodId}`,
      );
      if (version !== periodVersion.current) return null;
      setPiezas(nextPieces);
      return nextPieces;
    } finally {
      if (version === periodVersion.current) setPiecesLoading(false);
    }
  }

  async function handlePeriodoChange(nextPeriodoId: number | null) {
    const version = ++periodVersion.current;
    setSelectedPeriodoId(nextPeriodoId);
    setPiezas([]);
    setRebuildProposal(null);
    setRebuildStorySelections({});
    setEditingRebuildOperationIndex(null);
    setRebuildOperationPrompt("");
    setRebuildOperationBusyIndex(null);
    setRebuildTargetPeriodoId(null);
    setRebuildComposerOpen(false);
    setRebuildPrompt("");
    setCreatePeriodOpen(false);
    selectTask(null);
    try {
      const nextPieces = await refreshPieces(nextPeriodoId);
      if (!nextPieces || version !== periodVersion.current) return;
      selectTask(
        nextPieces.find((piece) => isPendingReview(piece.estado.estado)) ??
          nextPieces.find((piece) => isVisiblePeriodPieceState(piece.estado.estado)) ??
          null,
      );
    } catch (error) {
      if (version !== periodVersion.current) return;
      setActionOutcome({
        title: "Could not load period content",
        detail: error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    }
  }

  async function handleSelectReviewPeriod(period: PendingReviewPeriodItem) {
    await handlePeriodoChange(period.idPeriodo);
  }

  function handleSelectTaskById(nextTaskId: number) {
    const nextTask = selectedPeriodTasks.find((task) => task.idPieza === nextTaskId);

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

  function toggleRebuildOperationEditor(index: number) {
    setEditingRebuildOperationIndex((current) => (current === index ? null : index));
    setRebuildOperationPrompt("");
  }

  function updateRebuildOperation(
    index: number,
    field: RebuildOperationEditField,
    value: string,
  ) {
    setRebuildProposal((current) => {
      if (!current) {
        return current;
      }

      const operation = current.operations[index];

      if (!operation) {
        return current;
      }

      return {
        ...current,
        operations: current.operations.map((item, itemIndex) =>
          itemIndex === index
            ? updatePlannerOperationField(operation, field, value)
            : item,
        ),
      };
    });
  }

  async function regenerateRebuildOperation(index: number) {
    const targetPeriodoId = rebuildTargetPeriodoId ?? selectedPeriodoId;
    const currentOperation = rebuildProposal?.operations[index] ?? null;

    if (
      actionBusy || regenBusyField ||
      targetPeriodoId == null ||
      rebuildProposal == null ||
      currentOperation == null ||
      !canRegeneratePlannerOperation(currentOperation) ||
      !rebuildOperationPrompt.trim()
    ) {
      return;
    }

    const version = periodVersion.current;
    setActionBusy("rebuild-operation-regenerate");
    setRebuildOperationBusyIndex(index);
    setActionOutcome(null);

    try {
      const body = await requestJson<{ result?: PlannerResult }>("/api/planner/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: rebuildMode,
          idPeriodo: targetPeriodoId,
          persist: false,
          instructions: buildOperationRegenerationInstructions({
            baseInstructions: rebuildPrompt,
            operation: currentOperation,
            specificInstructions: rebuildOperationPrompt,
          }),
        }),
      });

      if (version !== periodVersion.current) return;
      if (!body.result) {
        throw new Error("Planner did not return a usable variation.");
      }

      const replacementOperation = pickReplacementOperation(
        currentOperation,
        body.result.operations,
      );

      if (!replacementOperation) {
        throw new Error(
          "Planner did not return a compatible operation to replace this piece.",
        );
      }

      const nextOperation = preservePlanSlot(currentOperation, replacementOperation);

      setRebuildProposal((current) =>
        current
          ? {
              ...current,
              operations: current.operations.map((operation, operationIndex) =>
                operationIndex === index ? nextOperation : operation,
              ),
            }
          : current,
      );
      setRebuildStorySelections((current) => {
        const nextSelections = { ...current };

        if (canGenerateHistorias(nextOperation)) {
          nextSelections[index] = nextOperation.generateHistorias;
        } else {
          delete nextSelections[index];
        }

        return nextSelections;
      });
      setRebuildOperationPrompt("");
      setActionOutcome({
        title: "Planned piece regenerated",
        detail: body.result.summary,
        tone: "success",
      });
    } catch (error) {
      if (version !== periodVersion.current) return;
      setActionOutcome({
        title: "Could not regenerate planned piece",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
      setRebuildOperationBusyIndex(null);
    }
  }

  async function createPeriodo() {
    if (actionBusy || regenBusyField || createPeriodPlanId == null || !createPeriodStartDate.trim()) {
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
          title: "Invalid quantity",
          detail:
            "Post and reel quantities must be whole numbers of zero or more, with at least one piece in total.",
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
      periodVersion.current += 1;
      setSelectedPeriodoId(periodo.idPeriodo);
      setPiezas([]);
      selectTask(null);
      setRebuildProposal(null);
      setRebuildStorySelections({});
      setEditingRebuildOperationIndex(null);
      setRebuildOperationPrompt("");
      setRebuildOperationBusyIndex(null);
      setRebuildTargetPeriodoId(null);
      setRebuildPrompt("");
      setRebuildComposerOpen(true);
      setCreatePeriodOpen(false);
      setCreatePeriodStartDate("");
      setKeepPlanPieceCount(true);
      syncCustomPieceCountsWithPlan(createPeriodPlanId);
      await refreshPieces(periodo.idPeriodo);

      setActionOutcome({
        title: "Period created",
        detail: keepPlanPieceCount
          ? "The period is ready for plan generation in the editorial workspace."
          : "The period was created with custom post and reel quantities.",
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Could not create period",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function savePendingTask(nextEstado?: "draft" | "lista_interna") {
    if (actionBusy || regenBusyField || !selectedTask) {
      return;
    }

    const isApproval = nextEstado === "lista_interna";
    const selectedPeriodVersion = periodVersion.current;
    const selectedTaskVersion = taskVersion.current;
    setActionBusy(isApproval ? "task-approve" : "task-save");
    setActionOutcome(null);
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

      const [nextPieces] = await Promise.all([
        selectedPeriodVersion === periodVersion.current
          ? refreshPieces(selectedTask.periodo.idPeriodo)
          : null,
        refreshReviewSnapshot(),
      ]);
      if (!nextPieces || selectedPeriodVersion !== periodVersion.current) return;
      const savedIndex = nextPieces.findIndex((piece) => piece.idPieza === selectedTask.idPieza);
      const nextPendingPiece = isApproval
        ? [...nextPieces.slice(savedIndex + 1), ...nextPieces.slice(0, savedIndex + 1)]
            .find((piece) => isPendingReview(piece.estado.estado))
        : undefined;
      const stillSelected = selectedTaskVersion === taskVersion.current;
      if (stillSelected) selectTask(nextPendingPiece ?? nextPieces[savedIndex] ?? null);

      setActionOutcome({
        title: isApproval ? "Task approved internally" : "Task saved",
        detail: isApproval
          ? nextPendingPiece == null
            ? "The piece is ready internally. There are no remaining tasks in this period."
            : stillSelected
              ? "The piece is ready internally. The next task is now selected."
              : "The piece is ready internally."
          : `Saved changes to ${body.tituloTrabajo}.`,
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: isApproval ? "Could not approve task" : "Could not save changes",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function regenerateField(field: RegenerationField) {
    if (actionBusy || regenBusyField || !selectedTask) {
      return;
    }

    const version = taskVersion.current;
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
        if (version !== taskVersion.current) return;
        const nextValue =
          field === "draft" ? body.result?.draft : body.result?.caption;

        if (!nextValue) {
          throw new Error("Regeneration did not return usable content.");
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
        if (version !== taskVersion.current) return;
        const nextValue = body.result?.historias;

        if (!nextValue) {
          throw new Error("Regeneration did not return usable stories.");
        }

        updateTaskField("historias", nextValue);
      }

      setActionOutcome({
        title: `${field === "historias" ? "Stories" : field} regenerated`,
        detail: regenPrompt.trim()
          ? `Applied specific instructions: ${regenPrompt.trim()}`
          : "Generated a new variation without additional instructions.",
        tone: "success",
      });
      closeRegenerationField();
    } catch (error) {
      if (version !== taskVersion.current) return;
      setActionOutcome({
        title: "Could not regenerate content",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setRegenBusyField(null);
    }
  }

  async function recreatePiece() {
    if (actionBusy || regenBusyField || !selectedTask || !recreatePiecePrompt.trim()) {
      return;
    }

    const instructions = recreatePiecePrompt.trim();
    const version = taskVersion.current;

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

      if (version !== taskVersion.current) return;
      const nextDraft = draftBody.result?.draft;
      const nextCaption = captionBody.result?.caption;
      const nextHistorias = storyBody.result?.historias;

      if (!nextDraft || !nextCaption || !nextHistorias) {
        throw new Error("Recreation did not return a complete piece.");
      }

      setTaskForm((current) => ({
        ...current,
        draft: nextDraft,
        caption: nextCaption,
        historias: nextHistorias,
      }));
      closeRecreatePieceComposer();
      setActionOutcome({
        title: "Piece recreated",
        detail: `Generated a complete new version using these instructions: ${instructions}`,
        tone: "success",
      });
    } catch (error) {
      if (version !== taskVersion.current) return;
      setActionOutcome({
        title: "Could not recreate piece",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function previewRebuildPeriodo() {
    if (actionBusy || regenBusyField || selectedPeriodoId == null || !rebuildPrompt.trim()) {
      return;
    }

    const version = periodVersion.current;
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

      if (version !== periodVersion.current) return;
      if (!body.result) {
        throw new Error("Could not generate a proposal for this period.");
      }

      setRebuildProposal(body.result);
      setRebuildStorySelections(buildStorySelections(body.result));
      setEditingRebuildOperationIndex(null);
      setRebuildOperationPrompt("");
      setRebuildTargetPeriodoId(selectedPeriodoId);
      setActionOutcome({
        title: isCreatingPeriodoPlan
          ? "Plan proposal ready"
          : "Period proposal ready",
        detail: body.result.summary,
        tone: "success",
      });
    } catch (error) {
      if (version !== periodVersion.current) return;
      setActionOutcome({
        title: "Could not generate proposal",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function applyRebuildPeriodo() {
    if (
      actionBusy || regenBusyField ||
      rebuildProposal == null ||
      rebuildTargetPeriodoId == null ||
      rebuildPrompt.trim().length === 0
    ) {
      return;
    }

    const version = periodVersion.current;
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

      const [, nextPieces] = await Promise.all([
        refreshReviewSnapshot(),
        version === periodVersion.current ? refreshPieces(rebuildTargetPeriodoId) : null,
      ]);
      if (!nextPieces || version !== periodVersion.current) return;
      const previousIds = new Set(piezas.map((piece) => piece.idPieza));
      const affectedIds = new Set(execution.pieces.map((piece) => piece.idPieza));
      const visible = nextPieces.filter((piece) => isVisiblePeriodPieceState(piece.estado.estado));
      selectTask(
        visible.find((piece) => affectedIds.has(piece.idPieza) && !previousIds.has(piece.idPieza)) ??
          visible.find((piece) => affectedIds.has(piece.idPieza)) ??
          visible.find((piece) => piece.idPieza === selectedTaskId) ??
          visible[0] ??
          null,
      );
      setRebuildProposal(null);
      setRebuildStorySelections({});
      setEditingRebuildOperationIndex(null);
      setRebuildOperationPrompt("");
      setRebuildOperationBusyIndex(null);
      setRebuildTargetPeriodoId(null);
      setRebuildComposerOpen(false);
      setRebuildPrompt("");

      const hydratedPieces =
        execution.writerRuns?.filter((run) => run.success).length ??
        execution.pieces.filter((piece) => isHydratedPieceState(piece.estado)).length;
      const generatedStories =
        execution.storyAdapterRuns?.filter((run) => run.success).length ?? 0;
      const failedRuns = [
        ...(execution.writerRuns ?? []),
        ...(execution.storyAdapterRuns ?? []),
      ].filter((run) => !run.success);

      if (failedRuns.length > 0) {
        const error = failedRuns.find((run) => run.error)?.error;
        setActionOutcome({
          title: "Plan saved with generation errors",
          detail: `Content generated for ${hydratedPieces} pieces. Stories generated: ${generatedStories}. Failed runs: ${failedRuns.length}.${error ? `\n${error}` : ""}`,
          tone: "danger",
        });
        return;
      }

      setActionOutcome({
        title: isCreatingPeriodoPlan ? "Plan created" : "Period replanned",
        detail:
          hydratedPieces > 0
            ? `Applied the proposal and regenerated content for ${hydratedPieces} pieces. Stories: ${generatedStories}.`
            : "The period proposal was applied.",
        tone: "success",
      });
    } catch (error) {
      if (version !== periodVersion.current) return;
      setActionOutcome({
        title: "Could not apply proposal",
        detail:
          error instanceof Error ? error.message : "An unexpected error occurred.",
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
    editingRebuildOperationIndex,
    rebuildOperationPrompt,
    rebuildOperationBusyIndex,
    rebuildComposerOpen,
    actionBusy,
    actionOutcome,
    setRebuildPrompt,
    setRebuildOperationPrompt,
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
    toggleRebuildOperationEditor,
    updateRebuildOperation,
    regenerateRebuildOperation,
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
