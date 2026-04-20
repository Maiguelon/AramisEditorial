export type StoryAdapterMode = "single_piece" | "batch_period";

export type StoryAdapterProvider = "stub" | "openai";

export type StoryAdapterRunInput = {
  mode: StoryAdapterMode;
  idPieza?: number | null;
  idPeriodo?: number | null;
  instructions?: string | null;
};

export type RunStoryAdapterOptions = {
  provider?: StoryAdapterProvider;
};

export type StoryAdapterSingleResult = {
  historias: string;
};

export type StoryAdapterBatchItem = {
  idPieza: number;
  historias: string;
};

export type StoryAdapterBatchResult = {
  summary: string;
  items: StoryAdapterBatchItem[];
};

export type StoryAdapterResult =
  | StoryAdapterSingleResult
  | StoryAdapterBatchResult;

export type StoryAdapterPersistedPiece = {
  idPieza: number;
  historias: string | null;
};

export type StoryAdapterSingleExecutionResult = {
  result: StoryAdapterSingleResult;
  piece: StoryAdapterPersistedPiece;
};

export type StoryAdapterBatchExecutionResult = {
  result: StoryAdapterBatchResult;
  pieces: StoryAdapterPersistedPiece[];
};

export type StoryAdapterExecutionResult =
  | StoryAdapterSingleExecutionResult
  | StoryAdapterBatchExecutionResult;
