import type { StoryAdapterProvider } from "@/server/modules/story-adapter";
import type { WriterProvider } from "@/server/modules/writer";

export type PlannerMode = "initial_plan" | "replan";

export type PlannerTipoPieza = "post" | "reel" | "story" | "carousel";

export type PlannerProvider = "stub" | "openai";

export type PlannerRunInput = {
  mode: PlannerMode;
  idPeriodo: number;
  idInput?: number | null;
  instructions?: string | null;
};

export type RunPlannerOptions = {
  provider?: PlannerProvider;
  writerProvider?: WriterProvider;
  storyAdapterProvider?: StoryAdapterProvider;
};

export type CreatePieceOperation = {
  action: "create_piece";
  pieceId: null;
  replacementForPieceId?: number | null;
  tipoPieza: PlannerTipoPieza;
  idTema?: number | null;
  tituloTrabajo: string;
  briefIndicaciones?: string | null;
  ordenCalendario?: number | null;
  fechaPlanificada?: string | null;
  generateHistorias: boolean;
  reason: string;
};

export type UpdatePieceOperation = {
  action: "update_piece";
  pieceId: number;
  replacementForPieceId?: null;
  tipoPieza?: PlannerTipoPieza;
  idTema?: number | null;
  tituloTrabajo?: string;
  briefIndicaciones?: string | null;
  ordenCalendario?: number | null;
  fechaPlanificada?: string | null;
  generateHistorias: boolean;
  reason: string;
};

export type MarkDiscardedOperation = {
  action: "mark_discarded";
  pieceId: number;
  replacementForPieceId?: null;
  reason: string;
};

export type MarkRescheduledOperation = {
  action: "mark_rescheduled";
  pieceId: number;
  replacementForPieceId?: null;
  ordenCalendario?: number | null;
  fechaPlanificada?: string | null;
  reason: string;
};

export type PlannerOperation =
  | CreatePieceOperation
  | UpdatePieceOperation
  | MarkDiscardedOperation
  | MarkRescheduledOperation;

export type PlannerResult = {
  summary: string;
  operations: PlannerOperation[];
};

export type PlannerPersistedPiece = {
  idPieza: number;
  tipoPieza: PlannerTipoPieza;
  tituloTrabajo: string;
  estado: string;
  ordenCalendario: number | null;
  fechaPlanificada: string | null;
};

export type PlannerExecutionResult = {
  result: PlannerResult;
  pieces: PlannerPersistedPiece[];
  appliedInputId: number | null;
  storyTargetPieceIds?: number[];
  writerRuns?: PlannerWriterRun[];
  storyAdapterRuns?: PlannerStoryAdapterRun[];
};

export type PlannerWriterRun = {
  idPieza: number;
  ranModes: Array<"draft" | "caption">;
  success: boolean;
  error: string | null;
};

export type PlannerStoryAdapterRun = {
  idPieza: number;
  success: boolean;
  error: string | null;
};
