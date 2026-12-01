import type { InputManualListItem } from "@/server/modules/input-manual";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";
import type { PlannerOperation } from "@/server/modules/planner";
import type { PeriodoEditorialListItem } from "@/server/modules/periodo-editorial";
import type {
  PendingPiezaTaskItem,
  PendingReviewPeriodItem,
  PiezaContenidoListItem,
} from "@/server/modules/pieza-contenido";

export type EditorialCabinaProps = {
  periodos: PeriodoEditorialListItem[];
  inputs: InputManualListItem[];
  activePlans: PlanComercialListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
  pendingTasks: PendingPiezaTaskItem[];
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
};

export type ActionOutcome = {
  title: string;
  detail: string;
  tone: "neutral" | "success" | "danger";
};

export type RegenerationField = "draft" | "caption" | "historias";

export type RebuildOperationEditField =
  | "tipoPieza"
  | "tituloTrabajo"
  | "briefIndicaciones"
  | "ordenCalendario"
  | "fechaPlanificada"
  | "reason";

export type RebuildProposalOperationItem = {
  index: number;
  action: string;
  reason: string;
  label: string;
  canEdit: boolean;
  canRegenerate: boolean;
  canGenerateHistorias: boolean;
  generateHistorias: boolean;
  tipoPieza: string | null;
  tituloTrabajo: string | null;
  briefIndicaciones: string | null;
  ordenCalendario: string;
  fechaPlanificada: string;
};

export type TaskFormState = {
  tituloTrabajo: string;
  briefIndicaciones: string;
  draft: string;
  caption: string;
  historias: string;
  notasInternas: string;
};

export function formatDate(value: string | null) {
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

export function truncate(value: string | null | undefined, max = 120) {
  if (!value) {
    return "No details provided.";
  }

  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max).trim()}...`;
}

export function summarizePayload(payload: unknown) {
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(payload);
  }
}

export function buildTaskForm(
  task: Pick<PendingPiezaTaskItem, keyof TaskFormState> | null,
): TaskFormState {
  return {
    tituloTrabajo: task?.tituloTrabajo ?? "",
    briefIndicaciones: task?.briefIndicaciones ?? "",
    draft: task?.draft ?? "",
    caption: task?.caption ?? "",
    historias: task?.historias ?? "",
    notasInternas: task?.notasInternas ?? "",
  };
}

export function formatReviewPeriodLabel(period: PendingReviewPeriodItem) {
  const startYear = new Date(period.fechaInicio).getUTCFullYear();
  const endYear = period.fechaCierre ? new Date(period.fechaCierre).getUTCFullYear() : startYear;
  return endYear === startYear ? `${period.etiquetaPeriodo} ${startYear}` : period.etiquetaPeriodo;
}

export function getTaskDisplayLabel(task: PendingPiezaTaskItem, index: number) {
  const piecePrefix = task.tipoPieza === "reel" ? "R" : "P";
  return `${piecePrefix}${index + 1}: ${truncate(task.tituloTrabajo, 54)}`;
}

export function describePlannerOperation(operation: PlannerOperation) {
  switch (operation.action) {
    case "create_piece":
      return `Create ${operation.tipoPieza}: ${operation.tituloTrabajo}`;
    case "update_piece":
      return `Update piece #${operation.pieceId}${operation.tituloTrabajo ? `: ${operation.tituloTrabajo}` : ""}`;
    case "mark_discarded":
      return `Discard piece #${operation.pieceId}`;
    case "mark_rescheduled":
      return `Reschedule piece #${operation.pieceId}`;
  }
}
