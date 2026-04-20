export type WriterMode = "draft" | "caption" | "revise";

export type WriterProvider = "stub" | "openai";

export type WriterRunInput = {
  mode: WriterMode;
  idPieza: number;
  idInput?: number | null;
  instructions?: string | null;
};

export type RunWriterOptions = {
  provider?: WriterProvider;
};

export type WriterDraftResult = {
  draft: string;
};

export type WriterCaptionResult = {
  caption: string;
};

export type WriterReviseResult = {
  draft?: string | null;
  caption?: string | null;
  revisionSummary: string;
};

export type WriterResult =
  | WriterDraftResult
  | WriterCaptionResult
  | WriterReviseResult;

export type WriterPersistedPiece = {
  idPieza: number;
  draft: string | null;
  caption: string | null;
};

export type WriterExecutionResult = {
  result: WriterResult;
  piece: WriterPersistedPiece;
  appliedInputId: number | null;
};
