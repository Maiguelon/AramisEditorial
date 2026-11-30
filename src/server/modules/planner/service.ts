import { TipoPieza as PrismaTipoPieza } from "@/generated/prisma/client";
import {
  extractPeriodPieceMixTarget,
  extractPeriodPieceTarget,
} from "@/lib/period-piece-target";
import {
  getOpenAIClient,
  normalizeOpenAIError,
  OpenAIConfigurationError,
} from "@/lib/openai";
import {
  buildPlannerConfiguracionInstructions,
  getConfiguracionEditorial,
} from "@/server/modules/configuracion-editorial";
import { runStoryAdapterAndPersist } from "@/server/modules/story-adapter";
import { runWriterAndPersist } from "@/server/modules/writer";
import { prisma } from "@/server/shared";

import type { ConfiguracionEditorialItem } from "@/server/modules/configuracion-editorial";
import type {
  CreatePieceOperation,
  PlannerExecutionResult,
  MarkDiscardedOperation,
  PlannerProvider,
  PlannerPersistedPiece,
  MarkRescheduledOperation,
  PlannerMode,
  PlannerOperation,
  PlannerResult,
  PlannerRunInput,
  PlannerTipoPieza,
  PlannerStoryAdapterRun,
  PlannerWriterRun,
  RunPlannerOptions,
  UpdatePieceOperation,
} from "./types";

const plannerTiposPieza = ["post", "reel", "story", "carousel"] as const;
const plannerReasoningEfforts = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const;

export class PlannerContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlannerContractError";
  }
}

export class PlannerProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlannerProviderError";
  }
}

export class PlannerExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlannerExecutionError";
  }
}

const closedPieceStates = new Set(["aprobada", "publicada", "descartada"]);
const inactivePieceStates = new Set(["descartada", "reprogramada"]);

function readRecord(value: unknown, fieldName: string) {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new PlannerContractError(`The field '${fieldName}' must be an object.`);
  }

  return value as Record<string, unknown>;
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new PlannerContractError(
      `The field '${fieldName}' must be a positive integer.`,
    );
  }

  return value;
}

function readNullablePositiveInt(value: unknown, fieldName: string) {
  if (value == null) {
    return null;
  }

  return readRequiredPositiveInt(value, fieldName);
}

function readOptionalNullablePositiveInt(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  return readNullablePositiveInt(value, fieldName);
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PlannerContractError(`The field '${fieldName}' is required.`);
  }

  return value.trim();
}

function readOptionalNullableString(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new PlannerContractError(`The field '${fieldName}' must be text.`);
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalBoolean(value: unknown, fieldName: string) {
  if (value === undefined || value == null) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new PlannerContractError(`The field '${fieldName}' must be a boolean.`);
  }

  return value;
}

function readOptionalNullablePositiveOrder(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value == null) {
    return null;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new PlannerContractError(
      `The field '${fieldName}' must be a positive integer or null.`,
    );
  }

  return value;
}

function normalizeDateOnlyString(value: string, fieldName: string) {
  const trimmed = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new PlannerContractError(
      `The field '${fieldName}' must use YYYY-MM-DD format.`,
    );
  }

  const parsed = new Date(`${trimmed}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new PlannerContractError(
      `The field '${fieldName}' must be a valid date.`,
    );
  }

  return trimmed;
}

function readOptionalNullableDateOnly(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new PlannerContractError(
      `The field '${fieldName}' must be text in YYYY-MM-DD format.`,
    );
  }

  return normalizeDateOnlyString(value, fieldName);
}

function parsePlannerMode(value: unknown, fieldName: string): PlannerMode {
  if (value !== "initial_plan" && value !== "replan") {
    throw new PlannerContractError(
      `The field '${fieldName}' must be 'initial_plan' or 'replan'.`,
    );
  }

  return value;
}

function parsePlannerTipoPieza(
  value: unknown,
  fieldName: string,
): PlannerTipoPieza {
  if (typeof value !== "string") {
    throw new PlannerContractError(`The field '${fieldName}' is required.`);
  }

  const normalized = value.trim().toLowerCase();

  if (!plannerTiposPieza.includes(normalized as PlannerTipoPieza)) {
    throw new PlannerContractError(
      `The field '${fieldName}' must be one of: post, reel, story, carousel.`,
    );
  }

  return normalized as PlannerTipoPieza;
}

function shouldRecommendHistorias(params: {
  tipoPieza?: PlannerTipoPieza | null;
  tituloTrabajo?: string | null;
  briefIndicaciones?: string | null;
  reason?: string | null;
  emphasizeConversion?: boolean;
}) {
  if (params.tipoPieza === "story") {
    return false;
  }

  if (params.emphasizeConversion) {
    return true;
  }

  const primaryText = [params.tituloTrabajo, params.briefIndicaciones]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const storyFriendlyTerms = [
    "antes",
    "despues",
    "después",
    "caso",
    "testimonio",
    "recorrido",
    "avance",
    "obra",
    "evento",
    "jornada",
    "visita",
    "consulta",
    "duda",
    "mito",
    "paso",
    "proceso",
    "conversion",
    "conversión",
    "cta",
    "promocion",
    "promoción",
  ];

  if (storyFriendlyTerms.some((term) => primaryText.includes(term))) {
    return true;
  }

  return params.tipoPieza === "reel";
}

function readRequiredNull(value: unknown, fieldName: string) {
  if (value !== null) {
    throw new PlannerContractError(`The field '${fieldName}' must be null.`);
  }

  return null;
}

function assertFieldsAreAbsent(
  operation: Record<string, unknown>,
  fieldPrefix: string,
  forbiddenFields: string[],
) {
  for (const field of forbiddenFields) {
    if (field in operation) {
      throw new PlannerContractError(
        `The field '${fieldPrefix}.${field}' does not apply to this action.`,
      );
    }
  }
}

function parseCreatePieceOperation(
  raw: Record<string, unknown>,
  index: number,
): CreatePieceOperation {
  const prefix = `operations[${index}]`;
  const tipoPieza = parsePlannerTipoPieza(raw.tipoPieza, `${prefix}.tipoPieza`);
  const tituloTrabajo = readRequiredString(
    raw.tituloTrabajo,
    `${prefix}.tituloTrabajo`,
  );
  const briefIndicaciones = readOptionalNullableString(
    raw.briefIndicaciones,
    `${prefix}.briefIndicaciones`,
  );
  const reason = readRequiredString(raw.reason, `${prefix}.reason`);

  return {
    action: "create_piece",
    pieceId: "pieceId" in raw ? readRequiredNull(raw.pieceId, `${prefix}.pieceId`) : null,
    replacementForPieceId: readOptionalNullablePositiveInt(
      raw.replacementForPieceId,
      `${prefix}.replacementForPieceId`,
    ),
    tipoPieza,
    idTema: readOptionalNullablePositiveInt(raw.idTema, `${prefix}.idTema`),
    tituloTrabajo,
    briefIndicaciones,
    ordenCalendario: readOptionalNullablePositiveOrder(
      raw.ordenCalendario,
      `${prefix}.ordenCalendario`,
    ),
    fechaPlanificada: readOptionalNullableDateOnly(
      raw.fechaPlanificada,
      `${prefix}.fechaPlanificada`,
    ),
    generateHistorias:
      readOptionalBoolean(raw.generateHistorias, `${prefix}.generateHistorias`) ??
      shouldRecommendHistorias({
        tipoPieza,
        tituloTrabajo,
        briefIndicaciones,
        reason,
      }),
    reason,
  };
}

function parseUpdatePieceOperation(
  raw: Record<string, unknown>,
  index: number,
): UpdatePieceOperation {
  const prefix = `operations[${index}]`;
  const reason = readRequiredString(raw.reason, `${prefix}.reason`);
  const operation: UpdatePieceOperation = {
    action: "update_piece",
    pieceId: readRequiredPositiveInt(raw.pieceId, `${prefix}.pieceId`),
    replacementForPieceId:
      raw.replacementForPieceId === undefined
        ? undefined
        : readRequiredNull(raw.replacementForPieceId, `${prefix}.replacementForPieceId`),
    tipoPieza:
      raw.tipoPieza == null
        ? undefined
        : parsePlannerTipoPieza(raw.tipoPieza, `${prefix}.tipoPieza`),
    idTema: readOptionalNullablePositiveInt(raw.idTema, `${prefix}.idTema`),
    tituloTrabajo:
      raw.tituloTrabajo == null
        ? undefined
        : readRequiredString(raw.tituloTrabajo, `${prefix}.tituloTrabajo`),
    briefIndicaciones: readOptionalNullableString(
      raw.briefIndicaciones,
      `${prefix}.briefIndicaciones`,
    ),
    ordenCalendario: readOptionalNullablePositiveOrder(
      raw.ordenCalendario,
      `${prefix}.ordenCalendario`,
    ),
    fechaPlanificada: readOptionalNullableDateOnly(
      raw.fechaPlanificada,
      `${prefix}.fechaPlanificada`,
    ),
    generateHistorias:
      readOptionalBoolean(raw.generateHistorias, `${prefix}.generateHistorias`) ??
      shouldRecommendHistorias({
        tipoPieza:
          raw.tipoPieza == null
            ? null
            : parsePlannerTipoPieza(raw.tipoPieza, `${prefix}.tipoPieza`),
        tituloTrabajo:
          typeof raw.tituloTrabajo === "string" ? raw.tituloTrabajo : null,
        briefIndicaciones:
          typeof raw.briefIndicaciones === "string"
            ? raw.briefIndicaciones
            : null,
        reason,
      }),
    reason,
  };

  const hasMutableField =
    operation.tipoPieza !== undefined ||
    operation.idTema !== undefined ||
    operation.tituloTrabajo !== undefined ||
    operation.briefIndicaciones !== undefined ||
    operation.ordenCalendario !== undefined ||
    operation.fechaPlanificada !== undefined;

  if (!hasMutableField) {
    throw new PlannerContractError(
      `The action '${prefix}.action' = 'update_piece' requires at least one editable field.`,
    );
  }

  return operation;
}

function parseMarkDiscardedOperation(
  raw: Record<string, unknown>,
  index: number,
): MarkDiscardedOperation {
  const prefix = `operations[${index}]`;

  assertFieldsAreAbsent(raw, prefix, [
    "tipoPieza",
    "idTema",
    "tituloTrabajo",
    "briefIndicaciones",
    "ordenCalendario",
    "fechaPlanificada",
  ]);

  return {
    action: "mark_discarded",
    pieceId: readRequiredPositiveInt(raw.pieceId, `${prefix}.pieceId`),
    replacementForPieceId:
      raw.replacementForPieceId === undefined
        ? undefined
        : readRequiredNull(raw.replacementForPieceId, `${prefix}.replacementForPieceId`),
    reason: readRequiredString(raw.reason, `${prefix}.reason`),
  };
}

function parseMarkRescheduledOperation(
  raw: Record<string, unknown>,
  index: number,
): MarkRescheduledOperation {
  const prefix = `operations[${index}]`;

  assertFieldsAreAbsent(raw, prefix, [
    "tipoPieza",
    "idTema",
    "tituloTrabajo",
    "briefIndicaciones",
  ]);

  const operation: MarkRescheduledOperation = {
    action: "mark_rescheduled",
    pieceId: readRequiredPositiveInt(raw.pieceId, `${prefix}.pieceId`),
    replacementForPieceId:
      raw.replacementForPieceId === undefined
        ? undefined
        : readRequiredNull(raw.replacementForPieceId, `${prefix}.replacementForPieceId`),
    ordenCalendario: readOptionalNullablePositiveOrder(
      raw.ordenCalendario,
      `${prefix}.ordenCalendario`,
    ),
    fechaPlanificada: readOptionalNullableDateOnly(
      raw.fechaPlanificada,
      `${prefix}.fechaPlanificada`,
    ),
    reason: readRequiredString(raw.reason, `${prefix}.reason`),
  };

  if (
    operation.ordenCalendario == null &&
    operation.fechaPlanificada == null
  ) {
    throw new PlannerContractError(
      `The action '${prefix}.action' = 'mark_rescheduled' requires 'ordenCalendario' or 'fechaPlanificada'.`,
    );
  }

  return operation;
}

function parsePlannerOperation(
  raw: unknown,
  index: number,
  nullMeansUnchanged: boolean,
): PlannerOperation {
  const operation = readRecord(raw, `operations[${index}]`);

  switch (operation.action) {
    case "create_piece":
      return parseCreatePieceOperation(operation, index);
    case "update_piece":
      return parseUpdatePieceOperation(
        nullMeansUnchanged
          ? {
              ...operation,
              idTema: operation.idTema ?? undefined,
              briefIndicaciones: operation.briefIndicaciones ?? undefined,
              ordenCalendario: operation.ordenCalendario ?? undefined,
              fechaPlanificada: operation.fechaPlanificada ?? undefined,
            }
          : operation,
        index,
      );
    case "mark_discarded":
      return parseMarkDiscardedOperation(operation, index);
    case "mark_rescheduled":
      return parseMarkRescheduledOperation(
        nullMeansUnchanged
          ? {
              ...operation,
              ordenCalendario: operation.ordenCalendario ?? undefined,
              fechaPlanificada: operation.fechaPlanificada ?? undefined,
            }
          : operation,
        index,
      );
    default:
      throw new PlannerContractError(
        `The field 'operations[${index}].action' must be a valid Planner action.`,
      );
  }
}

export function parsePlannerRunInput(raw: unknown): PlannerRunInput {
  const input = readRecord(raw, "body");

  return {
    mode: parsePlannerMode(input.mode, "mode"),
    idPeriodo: readRequiredPositiveInt(input.idPeriodo, "idPeriodo"),
    idInput: readOptionalNullablePositiveInt(input.idInput, "idInput"),
    instructions: readOptionalNullableString(input.instructions, "instructions"),
  };
}

export function parsePlannerResult(
  raw: unknown,
  { nullMeansUnchanged = false } = {},
): PlannerResult {
  const result = readRecord(raw, "plannerResult");

  if (!Array.isArray(result.operations)) {
    throw new PlannerContractError("The field 'operations' must be an array.");
  }

  return {
    summary: readRequiredString(result.summary, "summary"),
    operations: result.operations.map((operation, index) =>
      parsePlannerOperation(operation, index, nullMeansUnchanged),
    ),
  };
}

function toDateOnlyString(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseOptionalDateOnlyToUtc(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  return new Date(`${value}T00:00:00.000Z`);
}

function plannerTipoToPrisma(tipo: PlannerTipoPieza): PrismaTipoPieza {
  switch (tipo) {
    case "post":
      return PrismaTipoPieza.POST;
    case "reel":
      return PrismaTipoPieza.REEL;
    case "story":
      return PrismaTipoPieza.STORY;
    case "carousel":
      return PrismaTipoPieza.CAROUSEL;
  }
}

function prismaTipoToPlanner(tipo: PrismaTipoPieza): PlannerTipoPieza {
  switch (tipo) {
    case PrismaTipoPieza.POST:
      return "post";
    case PrismaTipoPieza.REEL:
      return "reel";
    case PrismaTipoPieza.STORY:
      return "story";
    case PrismaTipoPieza.CAROUSEL:
      return "carousel";
  }
}

function toPlannerPersistedPiece(piece: {
  idPieza: number;
  tipoPieza: PrismaTipoPieza;
  tituloTrabajo: string;
  ordenCalendario: number | null;
  fechaPlanificada: Date | null;
  estadoPieza: {
    estado: string;
  };
}): PlannerPersistedPiece {
  return {
    idPieza: piece.idPieza,
    tipoPieza: prismaTipoToPlanner(piece.tipoPieza),
    tituloTrabajo: piece.tituloTrabajo,
    estado: piece.estadoPieza.estado,
    ordenCalendario: piece.ordenCalendario,
    fechaPlanificada: piece.fechaPlanificada
      ? toDateOnlyString(piece.fechaPlanificada)
      : null,
  };
}

function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function nextOrderFromPieces(
  piezas: Array<{ ordenCalendario: number | null }>,
  fallback = 1,
) {
  const maxOrder = piezas.reduce((currentMax, pieza) => {
    return pieza.ordenCalendario && pieza.ordenCalendario > currentMax
      ? pieza.ordenCalendario
      : currentMax;
  }, 0);

  return maxOrder > 0 ? maxOrder + 1 : fallback;
}

function nextPlannedDateFromPieces(
  pieces: Array<{ fechaPlanificada: Date | null }>,
  periodStart: Date,
) {
  const latestPlanned = pieces.reduce<Date | null>((latest, piece) => {
    if (!piece.fechaPlanificada) {
      return latest;
    }

    if (!latest || piece.fechaPlanificada > latest) {
      return piece.fechaPlanificada;
    }

    return latest;
  }, null);

  return latestPlanned ? addDays(latestPlanned, 3) : addDays(periodStart, 3);
}

function chooseNextTipoPieza(
  piezas: Array<{ tipoPieza: string }>,
  cantidadPosts: number,
  cantidadReels: number,
): PlannerTipoPieza {
  const counts = piezas.reduce(
    (acc, pieza) => {
      const tipo = pieza.tipoPieza.toLowerCase();

      if (tipo === "post" || tipo === "carousel") {
        acc.post += 1;
      }

      if (tipo === "reel") {
        acc.reel += 1;
      }

      return acc;
    },
    { post: 0, reel: 0 },
  );

  if (counts.post < cantidadPosts) {
    return "post";
  }

  if (counts.reel < cantidadReels) {
    return "reel";
  }

  return counts.post <= counts.reel ? "post" : "reel";
}

function resolvePiecePlanTargets(periodo: {
  observaciones: string | null;
  planComercial: {
    cantidadPosts: number;
    cantidadReels: number;
  };
}) {
  const basePosts = Math.max(periodo.planComercial.cantidadPosts, 0);
  const baseReels = Math.max(periodo.planComercial.cantidadReels, 0);
  const baseTotal = basePosts + baseReels;
  const customMix = extractPeriodPieceMixTarget(periodo.observaciones);
  const customTotal = extractPeriodPieceTarget(periodo.observaciones);

  if (customMix != null) {
    return {
      total: customMix.total,
      posts: customMix.posts,
      reels: customMix.reels,
      customTotal: customMix.total,
    };
  }

  if (customTotal == null) {
    return {
      total: baseTotal,
      posts: basePosts,
      reels: baseReels,
      customTotal: null,
    };
  }

  if (baseTotal === 0) {
    return {
      total: customTotal,
      posts: customTotal,
      reels: 0,
      customTotal,
    };
  }

  const weightedTargets = [
    {
      key: "post" as const,
      base: basePosts,
      exact: (customTotal * basePosts) / baseTotal,
      count: 0,
    },
    {
      key: "reel" as const,
      base: baseReels,
      exact: (customTotal * baseReels) / baseTotal,
      count: 0,
    },
  ];

  let assigned = 0;

  for (const target of weightedTargets) {
    if (target.base <= 0) {
      target.count = 0;
      continue;
    }

    target.count = Math.floor(target.exact);
    assigned += target.count;
  }

  const positiveTargets = weightedTargets.filter((target) => target.base > 0);

  if (customTotal >= positiveTargets.length) {
    for (const target of positiveTargets) {
      if (target.count === 0) {
        target.count = 1;
        assigned += 1;
      }
    }
  }

  while (assigned > customTotal) {
    const reducibleTarget = [...weightedTargets]
      .sort((left, right) => right.count - left.count)
      .find((target) => target.count > (customTotal >= positiveTargets.length && target.base > 0 ? 1 : 0));

    if (!reducibleTarget) {
      break;
    }

    reducibleTarget.count -= 1;
    assigned -= 1;
  }

  while (assigned < customTotal) {
    const nextTarget = [...weightedTargets]
      .sort((left, right) => {
        const remainderDiff =
          right.exact - right.count - (left.exact - left.count);

        if (remainderDiff !== 0) {
          return remainderDiff;
        }

        return right.base - left.base;
      })[0];

    nextTarget.count += 1;
    assigned += 1;
  }

  const posts = weightedTargets.find((target) => target.key === "post")?.count ?? 0;
  const reels = weightedTargets.find((target) => target.key === "reel")?.count ?? 0;

  return {
    total: customTotal,
    posts,
    reels,
    customTotal,
  };
}

function chooseNextTema(
  temas: Array<{ idTema: number; tema: string }>,
  currentPieces: Array<{ idTema: number | null }>,
  recentPieces: Array<{ idTema: number | null }>,
) {
  const currentThemeIds = new Set(
    currentPieces
      .map((piece) => piece.idTema)
      .filter((id): id is number => id != null),
  );

  const recentThemeIds = new Set(
    recentPieces
      .map((piece) => piece.idTema)
      .filter((id): id is number => id != null),
  );

  return (
    temas.find((tema) => !currentThemeIds.has(tema.idTema)) ??
    temas.find((tema) => !recentThemeIds.has(tema.idTema)) ??
    temas[0] ??
    null
  );
}

function buildStubCreateOperation(params: {
  tipoPieza: PlannerTipoPieza;
  tema: { idTema: number; tema: string } | null;
  ordenCalendario: number;
  fechaPlanificada: string;
  titlePrefix: string;
  reason: string;
  replacementForPieceId?: number | null;
  emphasizeConversion?: boolean;
  generateHistorias?: boolean;
}): CreatePieceOperation {
  const conversionSuffix = params.emphasizeConversion
    ? " Incluir CTA claro a conversion."
    : "";
  const tituloTrabajo = params.tema
    ? `${params.titlePrefix}: ${params.tema.tema}`
    : params.titlePrefix;
  const briefIndicaciones = params.tema
    ? `Stub deterministico para ${params.tema.tema}.${conversionSuffix}`
    : `Stub deterministico del Planner.${conversionSuffix}`;

  return {
    action: "create_piece",
    pieceId: null,
    replacementForPieceId: params.replacementForPieceId,
    tipoPieza: params.tipoPieza,
    idTema: params.tema?.idTema ?? null,
    tituloTrabajo,
    briefIndicaciones,
    ordenCalendario: params.ordenCalendario,
    fechaPlanificada: params.fechaPlanificada,
    generateHistorias:
      params.generateHistorias ??
      shouldRecommendHistorias({
        tipoPieza: params.tipoPieza,
        tituloTrabajo,
        briefIndicaciones,
        reason: params.reason,
        emphasizeConversion: params.emphasizeConversion,
      }),
    reason: params.reason,
  };
}

function selectMutablePiece<
  T extends {
    idPieza: number;
    estadoPieza: { estado: string };
    ordenCalendario: number | null;
    fechaPlanificada: Date | null;
  },
>(pieces: T[]) {
  return (
    pieces.find((piece) => !closedPieceStates.has(piece.estadoPieza.estado)) ?? null
  );
}

function periodoMutablePieces<
  T extends {
    idPieza: number;
    tipoPieza: string;
    estadoPieza: { estado: string };
    ordenCalendario: number | null;
    fechaPlanificada: Date | null;
  },
>(pieces: T[]) {
  return pieces.filter((piece) => !closedPieceStates.has(piece.estadoPieza.estado));
}

function detectTipoPiezaFromInstructions(
  instructions: string,
): PlannerTipoPieza | null {
  const normalized = instructions.toLowerCase();

  if (
    normalized.includes("carousel") ||
    normalized.includes("carrousel") ||
    normalized.includes("carrusel")
  ) {
    return "carousel";
  }

  if (normalized.includes("story") || normalized.includes("histor")) {
    return "story";
  }

  if (normalized.includes("reel")) {
    return "reel";
  }

  if (normalized.includes("post")) {
    return "post";
  }

  return null;
}

function looksLikeFullRebuildInstruction(instructions: string) {
  const normalized = instructions.toLowerCase();

  return (
    normalized.includes("rehacer todo") ||
    normalized.includes("recrear todo") ||
    normalized.includes("rehacer el mes") ||
    normalized.includes("recrear el mes") ||
    normalized.includes("replantea") ||
    normalized.includes("plantea de nuevo")
  );
}

function looksLikeExtraPieceInstruction(instructions: string) {
  const normalized = instructions.toLowerCase();

  return (
    normalized.includes("pieza extra") ||
    normalized.includes("piezas extras") ||
    normalized.includes("agrega") ||
    normalized.includes("suma")
  );
}

function looksLikeReplacementInstruction(instructions: string) {
  const normalized = instructions.toLowerCase();

  return (
    normalized.includes("reemplaza") ||
    normalized.includes("cambia") ||
    normalized.includes("reemplazar")
  );
}

async function loadPlannerManualInput(
  db: Pick<typeof prisma, "inputManual">,
  input: PlannerRunInput,
  idCliente: number,
) {
  if (input.idInput == null) {
    return null;
  }

  const inputManual = await db.inputManual.findUnique({
    where: { idInput: input.idInput },
  });

  if (!inputManual) {
    throw new PlannerContractError("The selected manual input does not exist.");
  }

  if (inputManual.idCliente !== idCliente) {
    throw new PlannerContractError(
      "The manual input does not belong to the client for this period.",
    );
  }

  if (inputManual.idPeriodo != null && inputManual.idPeriodo !== input.idPeriodo) {
    throw new PlannerContractError(
      "The manual input belongs to a different editorial period.",
    );
  }

  return inputManual;
}

async function loadPlannerStubContext(input: PlannerRunInput) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: { idPeriodo: input.idPeriodo },
    include: {
      estadoPeriodo: true,
      planComercial: {
        include: {
          cliente: {
            include: {
              rubro: true,
              lineamiento: true,
            },
          },
        },
      },
      piezas: {
        include: {
          estadoPieza: true,
          tema: true,
        },
        orderBy: [{ ordenCalendario: "asc" }, { idPieza: "asc" }],
      },
    },
  });

  if (!periodo) {
    throw new PlannerContractError("The selected period does not exist.");
  }

  const plannerInput = await loadPlannerManualInput(
    prisma,
    input,
    periodo.planComercial.idCliente,
  );

  const recentPieces = await prisma.piezaContenido.findMany({
    where: {
      periodo: {
        idPeriodo: { not: periodo.idPeriodo },
        planComercial: {
          idCliente: periodo.planComercial.idCliente,
        },
        fechaInicio: {
          gte: addDays(periodo.fechaInicio, -120),
          lte: periodo.fechaInicio,
        },
      },
    },
    select: {
      idPieza: true,
      idTema: true,
      tituloTrabajo: true,
    },
    orderBy: [{ periodo: { fechaInicio: "desc" } }, { idPieza: "desc" }],
  });

  const temas = await prisma.tema.findMany({
    where: {
      OR: [
        { idRubro: periodo.planComercial.cliente.idRubro },
        { idRubro: null },
      ],
    },
    orderBy: [{ idRubro: "desc" }, { tema: "asc" }],
  });

  return {
    periodo,
    plannerInput,
    recentPieces,
    temas,
  };
}

function buildPlannerContextPayload(
  context: Awaited<ReturnType<typeof loadPlannerStubContext>>,
  input: PlannerRunInput,
) {
  const { periodo, plannerInput, recentPieces, temas } = context;
  const pieceTargets = resolvePiecePlanTargets(periodo);

  return {
    periodo: {
      idPeriodo: periodo.idPeriodo,
      fechaInicio: toDateOnlyString(periodo.fechaInicio),
      estado: periodo.estadoPeriodo.estado,
      observaciones: periodo.observaciones,
      fechaGeneracion: periodo.fechaGeneracion?.toISOString() ?? null,
    },
    planComercial: {
      idPlanComercial: periodo.planComercial.idPlanComercial,
      cantidadPosts: pieceTargets.posts,
      cantidadReels: pieceTargets.reels,
      cantidadPostsBase: periodo.planComercial.cantidadPosts,
      cantidadReelsBase: periodo.planComercial.cantidadReels,
      cantidadPiezasObjetivo: pieceTargets.total,
      cantidadPiezasOverride: pieceTargets.customTotal,
      incluyePauta: periodo.planComercial.incluyePauta,
      activo: periodo.planComercial.activo,
    },
    cliente: {
      idCliente: periodo.planComercial.cliente.idCliente,
      nombre: periodo.planComercial.cliente.nombre,
      rubro: periodo.planComercial.cliente.rubro.rubro,
      notasGenerales: periodo.planComercial.cliente.notasGenerales,
      notasEstrategicas: periodo.planComercial.cliente.notasEstrategicas,
      lineamiento: periodo.planComercial.cliente.lineamiento
        ? {
            tono: periodo.planComercial.cliente.lineamiento.tono,
            temas: periodo.planComercial.cliente.lineamiento.temas,
            audiencia: periodo.planComercial.cliente.lineamiento.audiencia,
            aEvitar: periodo.planComercial.cliente.lineamiento.aEvitar,
          }
        : null,
    },
    inputManual: plannerInput
      ? {
          idInput: plannerInput.idInput,
          tipoInput: plannerInput.tipoInput,
          detalle: plannerInput.detalle,
          origen: plannerInput.origen,
          fechaInput: toDateOnlyString(plannerInput.fechaInput),
          aplicado: plannerInput.aplicado,
        }
      : null,
    requestedInstructions: input.instructions ?? null,
    piezasPeriodoActual: periodo.piezas.map((pieza) => ({
      idPieza: pieza.idPieza,
      tipoPieza: pieza.tipoPieza.toLowerCase(),
      tituloTrabajo: pieza.tituloTrabajo,
      idTema: pieza.idTema,
      tema: pieza.tema?.tema ?? null,
      estado: pieza.estadoPieza.estado,
      ordenCalendario: pieza.ordenCalendario,
      fechaPlanificada: pieza.fechaPlanificada
        ? toDateOnlyString(pieza.fechaPlanificada)
        : null,
      notasInternas: pieza.notasInternas,
    })),
    piezasUltimos4Meses: recentPieces.map((pieza) => ({
      idPieza: pieza.idPieza,
      idTema: pieza.idTema,
      tituloTrabajo: pieza.tituloTrabajo,
    })),
    temasDisponibles: temas.map((tema) => ({
      idTema: tema.idTema,
      tema: tema.tema,
      idRubro: tema.idRubro,
    })),
  };
}

function readPlannerModel() {
  const model = process.env.OPENAI_MODEL_PLANNER?.trim();
  return model && model.length > 0 ? model : "gpt-5.4";
}

function readPlannerReasoningEffort() {
  const value = process.env.OPENAI_REASONING_EFFORT_PLANNER?.trim().toLowerCase();

  if (!value) {
    return "medium";
  }

  if (
    plannerReasoningEfforts.includes(
      value as (typeof plannerReasoningEfforts)[number],
    )
  ) {
    return value as (typeof plannerReasoningEfforts)[number];
  }

  throw new PlannerProviderError(
    "OPENAI_REASONING_EFFORT_PLANNER must be none, minimal, low, medium, high or xhigh.",
  );
}

function resolvePlannerProvider(provider?: PlannerProvider): PlannerProvider {
  if (provider) {
    return provider;
  }

  const envProvider = process.env.PLANNER_PROVIDER?.trim().toLowerCase();

  if (envProvider === "openai") {
    return "openai";
  }

  return "stub";
}

function buildPlannerResponseSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["summary", "operations"],
    properties: {
      summary: {
        type: "string",
      },
      operations: {
        type: "array",
        items: {
          anyOf: [
            {
              type: "object",
              additionalProperties: false,
              required: [
                "action",
                "pieceId",
                "replacementForPieceId",
                "tipoPieza",
                "idTema",
                "tituloTrabajo",
                "briefIndicaciones",
                "ordenCalendario",
                "fechaPlanificada",
                "generateHistorias",
                "reason",
              ],
              properties: {
                action: {
                  type: "string",
                  const: "create_piece",
                },
                pieceId: {
                  type: "null",
                },
                replacementForPieceId: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                tipoPieza: {
                  type: "string",
                  enum: ["post", "reel", "story", "carousel"],
                },
                idTema: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                tituloTrabajo: {
                  type: "string",
                },
                briefIndicaciones: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                ordenCalendario: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                fechaPlanificada: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                generateHistorias: {
                  type: "boolean",
                },
                reason: {
                  type: "string",
                },
              },
            },
            {
              type: "object",
              additionalProperties: false,
              required: [
                "action",
                "pieceId",
                "replacementForPieceId",
                "tipoPieza",
                "idTema",
                "tituloTrabajo",
                "briefIndicaciones",
                "ordenCalendario",
                "fechaPlanificada",
                "generateHistorias",
                "reason",
              ],
              properties: {
                action: {
                  type: "string",
                  const: "update_piece",
                },
                pieceId: {
                  type: "integer",
                },
                replacementForPieceId: {
                  type: "null",
                },
                tipoPieza: {
                  anyOf: [
                    { type: "string", enum: ["post", "reel", "story", "carousel"] },
                    { type: "null" },
                  ],
                },
                idTema: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                tituloTrabajo: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                briefIndicaciones: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                ordenCalendario: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                fechaPlanificada: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                generateHistorias: {
                  type: "boolean",
                },
                reason: {
                  type: "string",
                },
              },
            },
            {
              type: "object",
              additionalProperties: false,
              required: [
                "action",
                "pieceId",
                "replacementForPieceId",
                "reason",
              ],
              properties: {
                action: {
                  type: "string",
                  const: "mark_discarded",
                },
                pieceId: {
                  type: "integer",
                },
                replacementForPieceId: {
                  type: "null",
                },
                reason: {
                  type: "string",
                },
              },
            },
            {
              type: "object",
              additionalProperties: false,
              required: [
                "action",
                "pieceId",
                "replacementForPieceId",
                "ordenCalendario",
                "fechaPlanificada",
                "reason",
              ],
              properties: {
                action: {
                  type: "string",
                  const: "mark_rescheduled",
                },
                pieceId: {
                  type: "integer",
                },
                replacementForPieceId: {
                  type: "null",
                },
                ordenCalendario: {
                  anyOf: [{ type: "integer" }, { type: "null" }],
                },
                fechaPlanificada: {
                  anyOf: [{ type: "string" }, { type: "null" }],
                },
                reason: {
                  type: "string",
                },
              },
            },
          ],
        },
      },
    },
  };
}

function buildPlannerDeveloperInstructions(
  input: PlannerRunInput,
  editorialConfig?: ConfiguracionEditorialItem,
) {
  return [
    "Sos Planner del MVP editorial de una agencia de marketing digital.",
    "Tu tarea es devolver SOLO JSON valido que respete el schema indicado.",
    `Modo actual: ${input.mode}.`,
    "Reglas duras:",
    "- Nunca escribas fuera del JSON.",
    "- Usa solo acciones: create_piece, update_piece, mark_discarded, mark_rescheduled.",
    "- No toques piezas con estado aprobada o publicada salvo instruccion explicita.",
    "- En replan prioriza piezas no aprobadas.",
    "- Si el input implica reemplazo, marca la anterior y crea una nueva.",
    "- Si requestedInstructions usa verbos como agregar, sumar, incluir, extra o nueva pieza, crea una pieza adicional sin descartar ni reemplazar piezas existentes, salvo que tambien pida explicitamente reemplazar, sacar o descartar.",
    "- Es valido exceder momentaneamente el volumen del plan comercial cuando la instruccion pide una pieza extra o una excepcion puntual.",
    "- Solo uses mark_discarded cuando la instruccion pida reemplazar/sacar/descartar o cuando una pieza contradiga claramente la instruccion.",
    "- Si requestedInstructions viene informado, usalo como instruccion operativa principal del replan.",
    "- Salvo instruccion en contrario, al menos una pieza del periodo debe apuntar a conversion.",
    "- Si no hay cambios necesarios, devolve operations como array vacio.",
    "- Cuando un campo opcional no aplique, devolvelo como null en lugar de omitirlo. En update_piece y mark_rescheduled, null conserva el valor existente.",
    "- Para create_piece y update_piece, generateHistorias debe indicar si esa pieza merece adaptacion a historias.",
    "- Marcá generateHistorias=true solo en piezas con buen potencial narrativo, comercial o de prueba social; no lo marques en todas por defecto.",
    "- Evitá generateHistorias=true para piezas tipo story, porque ya nacen como historias.",
    "- fechaPlanificada debe usar YYYY-MM-DD cuando exista.",
    "- tipoPieza debe ser post, reel, story o carousel.",
    "- Usa tipoPieza=carousel cuando una pieza estatica de feed necesite varias placas: pasos, lista, comparativa, proceso, mitos, antes/despues o desarrollo por etapas.",
    "- Usa tipoPieza=post cuando una pieza estatica de feed funcione como una sola placa con una idea unica y directa.",
    "- No escribas la marca 'carrousel' ni 'una sola página' en tituloTrabajo ni briefIndicaciones; Writer la agregara al comienzo del draft segun tipoPieza.",
    ...(editorialConfig
      ? [buildPlannerConfiguracionInstructions(editorialConfig)]
      : []),
  ].join("\n");
}

function buildInitialPlanStubResult(context: Awaited<ReturnType<typeof loadPlannerStubContext>>) {
  const { periodo, recentPieces, temas } = context;
  const hasActivePieces = periodo.piezas.some(
    (piece) => !inactivePieceStates.has(piece.estadoPieza.estado),
  );
  const pieceTargets = resolvePiecePlanTargets(periodo);

  if (hasActivePieces) {
    return parsePlannerResult({
      summary:
        "Stub deterministico: el periodo ya tiene piezas cargadas, no se proponen nuevas operaciones.",
      operations: [],
    });
  }

  const targetOperations: PlannerOperation[] = [];
  const totalToCreate = pieceTargets.total;

  for (let index = 0; index < totalToCreate; index += 1) {
    const tipoPieza = chooseNextTipoPieza(
      targetOperations
        .filter(
          (
            operation,
          ): operation is CreatePieceOperation => operation.action === "create_piece",
        )
        .map((operation) => ({ tipoPieza: operation.tipoPieza })),
      pieceTargets.posts,
      pieceTargets.reels,
    );
    const tema = chooseNextTema(
      temas,
      targetOperations
        .filter(
          (
            operation,
          ): operation is CreatePieceOperation => operation.action === "create_piece",
        )
        .map((operation) => ({ idTema: operation.idTema ?? null })),
      recentPieces,
    );

    targetOperations.push(
      buildStubCreateOperation({
        tipoPieza,
        tema,
        ordenCalendario: index + 1,
        fechaPlanificada: toDateOnlyString(addDays(periodo.fechaInicio, 3 * (index + 1))),
        titlePrefix:
          index === 0
            ? "Pieza de conversion del periodo"
            : `Pieza planificada ${index + 1}`,
        reason:
          "Stub initial_plan: se completa el volumen base segun el plan comercial vigente.",
        emphasizeConversion: index === 0,
      }),
    );
  }

  return parsePlannerResult({
    summary:
      "Stub deterministico: se generaron operaciones base para completar el plan del periodo.",
    operations: targetOperations,
  });
}

function buildInitialPlanStubOperationsFromExisting(
  context: Awaited<ReturnType<typeof loadPlannerStubContext>>,
  reason: string,
) {
  const { periodo, recentPieces, temas } = context;
  const targetOperations: PlannerOperation[] = [];
  const pieceTargets = resolvePiecePlanTargets(periodo);
  const totalToCreate = pieceTargets.total;

  for (let index = 0; index < totalToCreate; index += 1) {
    const tipoPieza = chooseNextTipoPieza(
      targetOperations
        .filter(
          (
            operation,
          ): operation is CreatePieceOperation => operation.action === "create_piece",
        )
        .map((operation) => ({ tipoPieza: operation.tipoPieza })),
      pieceTargets.posts,
      pieceTargets.reels,
    );
    const tema = chooseNextTema(
      temas,
      targetOperations
        .filter(
          (
            operation,
          ): operation is CreatePieceOperation => operation.action === "create_piece",
        )
        .map((operation) => ({ idTema: operation.idTema ?? null })),
      recentPieces,
    );

    targetOperations.push(
      buildStubCreateOperation({
        tipoPieza,
        tema,
        ordenCalendario: index + 1,
        fechaPlanificada: toDateOnlyString(addDays(periodo.fechaInicio, 3 * (index + 1))),
        titlePrefix:
          index === 0
            ? "Pieza de conversion replanteada"
            : `Pieza replanteada ${index + 1}`,
        reason,
        emphasizeConversion: index === 0,
      }),
    );
  }

  return targetOperations;
}

function buildReplanStubResult(context: Awaited<ReturnType<typeof loadPlannerStubContext>>) {
  const { periodo, plannerInput, recentPieces, temas } = context;
  const pieceTargets = resolvePiecePlanTargets(periodo);
  const mutablePiece = selectMutablePiece(periodo.piezas);
  const selectedTheme = chooseNextTema(temas, periodo.piezas, recentPieces);
  const nextOrder = nextOrderFromPieces(periodo.piezas);
  const nextDate = toDateOnlyString(
    nextPlannedDateFromPieces(periodo.piezas, periodo.fechaInicio),
  );

  if (!plannerInput) {
    return parsePlannerResult({
      summary:
        "Stub deterministico: replan sin input especifico, no se proponen cambios.",
      operations: [],
    });
  }

  switch (plannerInput.tipoInput) {
    case "AGREGAR":
      return parsePlannerResult({
        summary:
          "Stub deterministico: se propone una pieza nueva por input manual de agregado.",
        operations: [
          buildStubCreateOperation({
            tipoPieza: chooseNextTipoPieza(
              periodo.piezas,
              pieceTargets.posts,
              pieceTargets.reels,
            ),
            tema: selectedTheme,
            ordenCalendario: nextOrder,
            fechaPlanificada: nextDate,
            titlePrefix: "Nueva pieza por input manual",
            reason: plannerInput.detalle,
            emphasizeConversion: true,
          }),
        ],
      });
    case "MODIFICAR":
      return parsePlannerResult({
        summary:
          mutablePiece == null
            ? "Stub deterministico: no hay piezas editables para modificar."
            : "Stub deterministico: se propone actualizar la primera pieza editable del periodo.",
        operations:
          mutablePiece == null
            ? []
            : [
                {
                  action: "update_piece",
                  pieceId: mutablePiece.idPieza,
                  tituloTrabajo: `${mutablePiece.tituloTrabajo} [ajuste stub]`,
                  briefIndicaciones: plannerInput.detalle,
                  generateHistorias: shouldRecommendHistorias({
                    tipoPieza:
                      mutablePiece.tipoPieza.toLowerCase() as PlannerTipoPieza,
                    tituloTrabajo: mutablePiece.tituloTrabajo,
                    briefIndicaciones: plannerInput.detalle,
                    reason: plannerInput.detalle,
                  }),
                  reason: plannerInput.detalle,
                },
              ],
      });
    case "REEMPLAZAR":
      return parsePlannerResult({
        summary:
          mutablePiece == null
            ? "Stub deterministico: no hay piezas editables para reemplazar."
            : "Stub deterministico: se descarta una pieza editable y se crea una reemplazante.",
        operations:
          mutablePiece == null
            ? []
            : [
                {
                  action: "mark_discarded",
                  pieceId: mutablePiece.idPieza,
                  reason: plannerInput.detalle,
                },
                buildStubCreateOperation({
                  tipoPieza: mutablePiece.tipoPieza.toLowerCase() as PlannerTipoPieza,
                  tema: selectedTheme,
                  ordenCalendario: mutablePiece.ordenCalendario ?? nextOrder,
                  fechaPlanificada:
                    mutablePiece.fechaPlanificada != null
                      ? toDateOnlyString(mutablePiece.fechaPlanificada)
                      : nextDate,
                  titlePrefix: "Pieza reemplazo",
                  reason: plannerInput.detalle,
                  replacementForPieceId: mutablePiece.idPieza,
                }),
              ],
      });
    case "BLOQUEAR":
      return parsePlannerResult({
        summary:
          mutablePiece == null
            ? "Stub deterministico: no hay piezas editables para reprogramar."
            : "Stub deterministico: se reprograma la primera pieza editable del periodo.",
        operations:
          mutablePiece == null
            ? []
            : [
                {
                  action: "mark_rescheduled",
                  pieceId: mutablePiece.idPieza,
                  ordenCalendario:
                    mutablePiece.ordenCalendario != null
                      ? mutablePiece.ordenCalendario + 1
                      : nextOrder,
                  fechaPlanificada: toDateOnlyString(
                    addDays(
                      mutablePiece.fechaPlanificada ?? addDays(periodo.fechaInicio, 7),
                      7,
                    ),
                  ),
                  reason: plannerInput.detalle,
                },
              ],
      });
    default:
      throw new PlannerContractError("This manual input type is not supported in demo mode.");
  }
}

export async function runPlannerStub(
  input: PlannerRunInput,
): Promise<PlannerResult> {
  const normalizedInput = parsePlannerRunInput(input);
  const context = await loadPlannerStubContext(normalizedInput);

  if (normalizedInput.mode === "initial_plan") {
    return buildInitialPlanStubResult(context);
  }

  if (normalizedInput.instructions) {
    const { periodo, recentPieces, temas } = context;
    const pieceTargets = resolvePiecePlanTargets(periodo);
    const mutablePieces = periodoMutablePieces(periodo.piezas);
    const requestedType = detectTipoPiezaFromInstructions(normalizedInput.instructions);
    const instruction = normalizedInput.instructions;

    if (looksLikeFullRebuildInstruction(instruction)) {
      const discardOperations = mutablePieces.map((piece) => ({
        action: "mark_discarded" as const,
        pieceId: piece.idPieza,
        reason: instruction,
      }));

      return parsePlannerResult({
        summary:
          "Stub deterministico: se propuso rehacer el periodo completo antes de reescribir contenido.",
        operations: [
          ...discardOperations,
          ...buildInitialPlanStubOperationsFromExisting(context, instruction),
        ],
      });
    }

    if (looksLikeExtraPieceInstruction(instruction)) {
      const selectedTheme = chooseNextTema(temas, periodo.piezas, recentPieces);
      const tipoPieza =
        requestedType ??
        chooseNextTipoPieza(
          periodo.piezas,
          pieceTargets.posts,
          pieceTargets.reels,
        );

      return parsePlannerResult({
        summary:
          "Stub deterministico: se propuso una excepcion puntual con piezas extra para este periodo.",
        operations: [
          buildStubCreateOperation({
            tipoPieza,
            tema: selectedTheme,
            ordenCalendario: nextOrderFromPieces(periodo.piezas),
            fechaPlanificada: toDateOnlyString(
              nextPlannedDateFromPieces(periodo.piezas, periodo.fechaInicio),
            ),
            titlePrefix: "Pieza extra del periodo",
            reason: instruction,
            emphasizeConversion: true,
          }),
        ],
      });
    }

    if (looksLikeReplacementInstruction(instruction)) {
      const mutableTarget =
        mutablePieces.find((piece) =>
          requestedType
            ? piece.tipoPieza.toLowerCase() === requestedType
            : true,
        ) ?? null;
      const selectedTheme = chooseNextTema(temas, periodo.piezas, recentPieces);

      return parsePlannerResult({
        summary:
          mutableTarget == null
            ? "Stub deterministico: no hay piezas editables para reemplazar en este periodo."
            : "Stub deterministico: se propuso reemplazar una pieza puntual del periodo.",
        operations:
          mutableTarget == null
            ? []
            : [
                {
                  action: "mark_discarded",
                  pieceId: mutableTarget.idPieza,
                  reason: instruction,
                },
                buildStubCreateOperation({
                  tipoPieza:
                    requestedType ??
                    (mutableTarget.tipoPieza.toLowerCase() as PlannerTipoPieza),
                  tema: selectedTheme,
                  ordenCalendario:
                    mutableTarget.ordenCalendario ??
                    nextOrderFromPieces(periodo.piezas),
                  fechaPlanificada:
                    mutableTarget.fechaPlanificada != null
                      ? toDateOnlyString(mutableTarget.fechaPlanificada)
                      : toDateOnlyString(
                          nextPlannedDateFromPieces(periodo.piezas, periodo.fechaInicio),
                        ),
                  titlePrefix: "Pieza reemplazo del periodo",
                  reason: instruction,
                  replacementForPieceId: mutableTarget.idPieza,
                }),
              ],
      });
    }

    const mutableTarget = selectMutablePiece(periodo.piezas);

    return parsePlannerResult({
      summary:
        mutableTarget == null
          ? "Stub deterministico: no hay piezas editables para ajustar con esa instruccion."
          : "Stub deterministico: se propuso ajustar una pieza existente segun la instruccion del periodo.",
      operations:
        mutableTarget == null
          ? []
          : [
              {
                action: "update_piece",
                pieceId: mutableTarget.idPieza,
                tituloTrabajo: `${mutableTarget.tituloTrabajo} [ajuste periodo]`,
                briefIndicaciones: instruction,
                generateHistorias: shouldRecommendHistorias({
                  tipoPieza:
                    mutableTarget.tipoPieza.toLowerCase() as PlannerTipoPieza,
                  tituloTrabajo: mutableTarget.tituloTrabajo,
                  briefIndicaciones: instruction,
                  reason: instruction,
                }),
                reason: instruction,
              },
            ],
    });
  }

  return buildReplanStubResult(context);
}

export async function runPlannerWithOpenAI(
  input: PlannerRunInput,
): Promise<PlannerResult> {
  const normalizedInput = parsePlannerRunInput(input);
  const context = await loadPlannerStubContext(normalizedInput);
  const editorialConfig = await getConfiguracionEditorial();
  const payload = buildPlannerContextPayload(context, normalizedInput);

  let client;

  try {
    client = getOpenAIClient();
  } catch (error) {
    if (error instanceof OpenAIConfigurationError) {
      throw new PlannerProviderError(error.message);
    }

    throw error;
  }

  let response;

  try {
    response = await client.responses.create({
      model: readPlannerModel(),
      reasoning: {
        effort: readPlannerReasoningEffort(),
      },
      max_output_tokens: 3000,
      input: [
        {
          role: "developer",
          content: buildPlannerDeveloperInstructions(
            normalizedInput,
            editorialConfig,
          ),
        },
        {
          role: "user",
          content: JSON.stringify(payload, null, 2),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "planner_result",
          strict: true,
          schema: buildPlannerResponseSchema(),
        },
      },
    });
  } catch (error) {
    throw new PlannerProviderError(normalizeOpenAIError(error, "Planner"));
  }

  if (response.error) {
    throw new PlannerProviderError(response.error.message);
  }

  if (!response.output_text || response.output_text.trim().length === 0) {
    throw new PlannerProviderError(
      "OpenAI returned an empty response for Planner.",
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(response.output_text);
  } catch {
    throw new PlannerProviderError(
      "OpenAI returned invalid JSON for Planner.",
    );
  }

  return parsePlannerResult(parsedResponse, { nullMeansUnchanged: true });
}

export async function runPlanner(
  input: PlannerRunInput,
  options: RunPlannerOptions = {},
): Promise<PlannerResult> {
  const provider = resolvePlannerProvider(options.provider);

  if (provider === "openai") {
    return runPlannerWithOpenAI(input);
  }

  return runPlannerStub(input);
}

export async function applyPlannerResult(
  input: PlannerRunInput,
  result: PlannerResult,
): Promise<PlannerExecutionResult> {
  const normalizedInput = parsePlannerRunInput(input);
  const normalizedResult = parsePlannerResult(result);

  const stateRows = await prisma.estadoPieza.findMany({
    where: {
      estado: {
        in: ["draft", "descartada", "reprogramada"],
      },
    },
    select: {
      idEstadoPieza: true,
      estado: true,
    },
  });

  const stateMap = new Map(stateRows.map((row) => [row.estado, row.idEstadoPieza]));
  const draftStateId = stateMap.get("draft");
  const discardedStateId = stateMap.get("descartada");
  const rescheduledStateId = stateMap.get("reprogramada");

  if (!draftStateId || !discardedStateId || !rescheduledStateId) {
    throw new PlannerExecutionError(
      "Required content statuses are missing; the Planner proposal cannot be applied.",
    );
  }

  const { touchedPieceIds, storyTargetPieceIds } = await prisma.$transaction(async (tx) => {
    // Keep the find-or-create check consistent across concurrent applies for this period.
    const [periodo] = await tx.$queryRaw<{ idCliente: number }[]>`
      SELECT pc.id_cliente AS "idCliente"
      FROM periodo_editorial AS p
      JOIN plan_comercial AS pc ON pc.id_plan_comercial = p.id_plan_comercial
      WHERE p.id_periodo = ${normalizedInput.idPeriodo}
      FOR UPDATE OF p
    `;

    if (!periodo) {
      throw new PlannerExecutionError("The selected period does not exist.");
    }

    await loadPlannerManualInput(tx, normalizedInput, periodo.idCliente);

    const referencedPieceIds = new Set<number>();
    const retiringPieceIds: number[] = [];
    for (const operation of normalizedResult.operations) {
      const id =
        operation.action === "create_piece"
          ? operation.replacementForPieceId
          : operation.pieceId;
      if (id != null) {
        referencedPieceIds.add(id);
      }
      if (operation.action === "mark_discarded" || operation.action === "mark_rescheduled") {
        retiringPieceIds.push(operation.pieceId);
      }
    }

    if (referencedPieceIds.size > 0) {
      const matchingPieceCount = await tx.piezaContenido.count({
        where: {
          idPieza: { in: [...referencedPieceIds] },
          idPeriodo: normalizedInput.idPeriodo,
        },
      });

      if (matchingPieceCount !== referencedPieceIds.size) {
        throw new PlannerExecutionError(
          "A piece in the proposal does not belong to the selected period.",
        );
      }
    }

    const ids = new Set<number>();
    const storyIds = new Set<number>();

    for (const operation of normalizedResult.operations) {
      switch (operation.action) {
        case "create_piece": {
          const existingPiece = await tx.piezaContenido.findFirst({
            where: {
              idPeriodo: normalizedInput.idPeriodo,
              tituloTrabajo: operation.tituloTrabajo,
              idPieza: { notIn: retiringPieceIds },
              idEstadoPieza: { notIn: [discardedStateId, rescheduledStateId] },
            },
            select: {
              idPieza: true,
            },
          });

          if (existingPiece) {
            ids.add(existingPiece.idPieza);
            if (operation.generateHistorias) {
              storyIds.add(existingPiece.idPieza);
            }
            break;
          }

          const createdPiece = await tx.piezaContenido.create({
            data: {
              idPeriodo: normalizedInput.idPeriodo,
              idTema: operation.idTema ?? null,
              idEstadoPieza: draftStateId,
              tipoPieza: plannerTipoToPrisma(operation.tipoPieza),
              tituloTrabajo: operation.tituloTrabajo,
              briefIndicaciones: operation.briefIndicaciones ?? null,
              ordenCalendario: operation.ordenCalendario ?? null,
              fechaPlanificada: parseOptionalDateOnlyToUtc(
                operation.fechaPlanificada,
              ),
              notasInternas: operation.reason,
            },
            select: {
              idPieza: true,
            },
          });

          ids.add(createdPiece.idPieza);
          if (operation.generateHistorias) {
            storyIds.add(createdPiece.idPieza);
          }
          break;
        }
        case "update_piece": {
          const updatedPiece = await tx.piezaContenido.update({
            where: {
              idPieza: operation.pieceId,
            },
            data: {
              ...(operation.tipoPieza !== undefined
                ? { tipoPieza: plannerTipoToPrisma(operation.tipoPieza) }
                : {}),
              ...(operation.idTema !== undefined ? { idTema: operation.idTema } : {}),
              ...(operation.tituloTrabajo !== undefined
                ? { tituloTrabajo: operation.tituloTrabajo }
                : {}),
              ...(operation.briefIndicaciones !== undefined
                ? { briefIndicaciones: operation.briefIndicaciones }
                : {}),
              ...(operation.ordenCalendario !== undefined
                ? { ordenCalendario: operation.ordenCalendario }
                : {}),
              ...(operation.fechaPlanificada !== undefined
                ? {
                    fechaPlanificada: parseOptionalDateOnlyToUtc(
                      operation.fechaPlanificada,
                    ),
                  }
                : {}),
              notasInternas: operation.reason,
            },
            select: {
              idPieza: true,
            },
          });

          ids.add(updatedPiece.idPieza);
          if (operation.generateHistorias) {
            storyIds.add(updatedPiece.idPieza);
          }
          break;
        }
        case "mark_discarded": {
          const updatedPiece = await tx.piezaContenido.update({
            where: {
              idPieza: operation.pieceId,
            },
            data: {
              idEstadoPieza: discardedStateId,
              notasInternas: operation.reason,
            },
            select: {
              idPieza: true,
            },
          });

          ids.add(updatedPiece.idPieza);
          break;
        }
        case "mark_rescheduled": {
          const updatedPiece = await tx.piezaContenido.update({
            where: {
              idPieza: operation.pieceId,
            },
            data: {
              idEstadoPieza: rescheduledStateId,
              ...(operation.ordenCalendario !== undefined
                ? { ordenCalendario: operation.ordenCalendario }
                : {}),
              ...(operation.fechaPlanificada !== undefined
                ? {
                    fechaPlanificada: parseOptionalDateOnlyToUtc(
                      operation.fechaPlanificada,
                    ),
                  }
                : {}),
              notasInternas: operation.reason,
            },
            select: {
              idPieza: true,
            },
          });

          ids.add(updatedPiece.idPieza);
          break;
        }
      }
    }

    if (normalizedInput.idInput != null) {
      await tx.inputManual.update({
        where: {
          idInput: normalizedInput.idInput,
        },
        data: {
          aplicado: true,
        },
      });
    }

    return {
      touchedPieceIds: Array.from(ids),
      storyTargetPieceIds: Array.from(storyIds),
    };
  });

  const pieces =
    touchedPieceIds.length === 0
      ? []
      : await prisma.piezaContenido.findMany({
          where: {
            idPieza: {
              in: touchedPieceIds,
            },
          },
          include: {
            estadoPieza: {
              select: {
                estado: true,
              },
            },
          },
          orderBy: [{ ordenCalendario: "asc" }, { idPieza: "asc" }],
        });

  return {
    result: normalizedResult,
    pieces: pieces.map((piece) => toPlannerPersistedPiece(piece)),
    appliedInputId: normalizedInput.idInput ?? null,
    storyTargetPieceIds,
  };
}

const nonHydratablePieceStates = new Set([
  ...inactivePieceStates,
  "lista_interna",
  "aprobada",
  "publicada",
]);

async function hydratePlannerExecution(
  execution: PlannerExecutionResult,
  options: Pick<RunPlannerOptions, "writerProvider" | "storyAdapterProvider"> = {},
): Promise<PlannerExecutionResult> {
  const writablePieces = execution.pieces.filter(
    (piece) => !nonHydratablePieceStates.has(piece.estado),
  );
  const storyTargetIds = new Set(execution.storyTargetPieceIds ?? []);
  const storyWritablePieces = writablePieces.filter((piece) =>
    storyTargetIds.has(piece.idPieza),
  );
  const writerRuns: PlannerWriterRun[] = [];
  const storyAdapterRuns: PlannerStoryAdapterRun[] = [];

  for (const piece of writablePieces) {
    try {
      await runWriterAndPersist(
        {
          mode: "draft",
          idPieza: piece.idPieza,
        },
        {
          provider: options.writerProvider,
        },
      );
      await runWriterAndPersist(
        {
          mode: "caption",
          idPieza: piece.idPieza,
        },
        {
          provider: options.writerProvider,
        },
      );

      writerRuns.push({
        idPieza: piece.idPieza,
        ranModes: ["draft", "caption"],
        success: true,
        error: null,
      });
    } catch (error) {
      writerRuns.push({
        idPieza: piece.idPieza,
        ranModes: ["draft", "caption"],
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Writer could not generate content for the planned piece.",
      });
    }
  }

  for (const piece of storyWritablePieces) {
    try {
      await runStoryAdapterAndPersist(
        {
          mode: "single_piece",
          idPieza: piece.idPieza,
        },
        {
          provider: options.storyAdapterProvider,
        },
      );

      storyAdapterRuns.push({
        idPieza: piece.idPieza,
        success: true,
        error: null,
      });
    } catch (error) {
      storyAdapterRuns.push({
        idPieza: piece.idPieza,
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Story Adapter could not generate stories for the planned piece.",
      });
    }
  }

  return {
    ...execution,
    writerRuns,
    storyAdapterRuns,
  };
}

export async function runPlannerAndPersist(
  input: PlannerRunInput,
  options: RunPlannerOptions = {},
): Promise<PlannerExecutionResult> {
  const result = await runPlanner(input, options);
  const execution = await applyPlannerResult(input, result);
  return hydratePlannerExecution(execution, options);
}

export async function applyPlannerResultAndHydrate(
  input: PlannerRunInput,
  result: PlannerResult,
  options: Pick<RunPlannerOptions, "writerProvider" | "storyAdapterProvider"> = {},
): Promise<PlannerExecutionResult> {
  const execution = await applyPlannerResult(input, result);
  return hydratePlannerExecution(execution, options);
}
