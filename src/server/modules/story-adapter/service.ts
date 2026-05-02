import {
  getOpenAIClient,
  normalizeOpenAIError,
  OpenAIConfigurationError,
} from "@/lib/openai";
import {
  buildStoryConfiguracionInstructions,
  getConfiguracionEditorial,
} from "@/server/modules/configuracion-editorial";
import { prisma } from "@/server/shared";

import type { ConfiguracionEditorialItem } from "@/server/modules/configuracion-editorial";
import type {
  RunStoryAdapterOptions,
  StoryAdapterBatchExecutionResult,
  StoryAdapterBatchItem,
  StoryAdapterBatchResult,
  StoryAdapterExecutionResult,
  StoryAdapterMode,
  StoryAdapterPersistedPiece,
  StoryAdapterProvider,
  StoryAdapterResult,
  StoryAdapterRunInput,
  StoryAdapterSingleExecutionResult,
  StoryAdapterSingleResult,
} from "./types";

type StoryAdapterContext = Awaited<ReturnType<typeof loadSinglePieceContext>>;

const storyAdapterReasoningEfforts = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const;

export class StoryAdapterContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoryAdapterContractError";
  }
}

export class StoryAdapterProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoryAdapterProviderError";
  }
}

function readRecord(value: unknown, fieldName: string) {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new StoryAdapterContractError(
      `El campo '${fieldName}' debe ser un objeto.`,
    );
  }

  return value as Record<string, unknown>;
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new StoryAdapterContractError(
      `El campo '${fieldName}' debe ser un entero positivo.`,
    );
  }

  return value;
}

function readOptionalNullablePositiveInt(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value == null) {
    return null;
  }

  return readRequiredPositiveInt(value, fieldName);
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new StoryAdapterContractError(`El campo '${fieldName}' es obligatorio.`);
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
    throw new StoryAdapterContractError(`El campo '${fieldName}' debe ser texto.`);
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseStoryAdapterMode(
  value: unknown,
  fieldName: string,
): StoryAdapterMode {
  if (value !== "single_piece" && value !== "batch_period") {
    throw new StoryAdapterContractError(
      `El campo '${fieldName}' debe ser 'single_piece' o 'batch_period'.`,
    );
  }

  return value;
}

export function parseStoryAdapterRunInput(raw: unknown): StoryAdapterRunInput {
  const input = readRecord(raw, "body");
  const mode = parseStoryAdapterMode(input.mode, "mode");
  const idPieza = readOptionalNullablePositiveInt(input.idPieza, "idPieza");
  const idPeriodo = readOptionalNullablePositiveInt(input.idPeriodo, "idPeriodo");
  const instructions = readOptionalNullableString(input.instructions, "instructions");

  if (mode === "single_piece") {
    if (idPieza == null) {
      throw new StoryAdapterContractError(
        "El modo 'single_piece' requiere 'idPieza'.",
      );
    }

    if (idPeriodo !== undefined) {
      throw new StoryAdapterContractError(
        "El campo 'idPeriodo' no aplica para 'single_piece'.",
      );
    }

    return {
      mode,
      idPieza,
      instructions,
    };
  }

  if (idPeriodo == null) {
    throw new StoryAdapterContractError(
      "El modo 'batch_period' requiere 'idPeriodo'.",
    );
  }

  if (idPieza !== undefined) {
    throw new StoryAdapterContractError(
      "El campo 'idPieza' no aplica para 'batch_period'.",
    );
  }

  return {
    mode,
    idPeriodo,
    instructions,
  };
}

function parseStoryAdapterSingleResult(raw: unknown): StoryAdapterSingleResult {
  const result = readRecord(raw, "storyAdapterResult");

  if ("summary" in result || "items" in result) {
    throw new StoryAdapterContractError(
      "El resultado single_piece no debe incluir 'summary' ni 'items'.",
    );
  }

  return {
    historias: readRequiredString(result.historias, "historias"),
  };
}

function parseStoryAdapterBatchItem(
  raw: unknown,
  index: number,
): StoryAdapterBatchItem {
  const item = readRecord(raw, `items[${index}]`);

  return {
    idPieza: readRequiredPositiveInt(item.idPieza, `items[${index}].idPieza`),
    historias: readRequiredString(item.historias, `items[${index}].historias`),
  };
}

function parseStoryAdapterBatchResult(raw: unknown): StoryAdapterBatchResult {
  const result = readRecord(raw, "storyAdapterResult");

  if (!Array.isArray(result.items)) {
    throw new StoryAdapterContractError("El campo 'items' debe ser un array.");
  }

  return {
    summary: readRequiredString(result.summary, "summary"),
    items: result.items.map((item, index) => parseStoryAdapterBatchItem(item, index)),
  };
}

export function parseStoryAdapterResult(
  raw: unknown,
  mode: StoryAdapterMode,
): StoryAdapterResult {
  if (mode === "single_piece") {
    return parseStoryAdapterSingleResult(raw);
  }

  return parseStoryAdapterBatchResult(raw);
}

function toDateOnlyString(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function firstNonEmpty(...values: Array<string | null | undefined>) {
  return values.find((value) => value != null && value.trim().length > 0) ?? null;
}

function collapseWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeSentence(value: string) {
  const trimmed = value.trim();

  if (trimmed.endsWith(".") || trimmed.endsWith("!") || trimmed.endsWith("?")) {
    return trimmed;
  }

  return `${trimmed}.`;
}

function normalizeMultilineBlock(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");

  return normalized.length > 0 ? normalized : null;
}

function stripStorySourceLabel(value: string) {
  return value.replace(/^(Hook|Tema central|Tono sugerido|Hablarle a|Desarrollo base):\s*/i, "");
}

function extractStorySeed(...values: Array<string | null | undefined>) {
  const source = firstNonEmpty(...values);

  if (!source) {
    return null;
  }

  const compact = collapseWhitespace(source);
  const firstSentence =
    compact.match(/[^.!?]+[.!?]?/)?.[0]?.trim() ?? compact;

  return normalizeSentence(stripStorySourceLabel(firstSentence));
}

function tryParseJsonPayload(value: string) {
  const trimmed = value.trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    const withoutFences = trimmed
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    try {
      return JSON.parse(withoutFences);
    } catch {
      const firstBrace = withoutFences.indexOf("{");
      const lastBrace = withoutFences.lastIndexOf("}");

      if (firstBrace >= 0 && lastBrace > firstBrace) {
        return JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1));
      }

      throw new StoryAdapterProviderError(
        "OpenAI devolvio un payload no parseable como JSON para Story Adapter.",
      );
    }
  }
}

async function loadSinglePieceContext(idPieza: number) {
  const pieza = await prisma.piezaContenido.findUnique({
    where: { idPieza },
    include: {
      tema: true,
      estadoPieza: true,
      periodo: {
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
        },
      },
    },
  });

  if (!pieza) {
    throw new StoryAdapterContractError("La pieza indicada no existe.");
  }

  return { pieza };
}

async function loadBatchPieceIds(idPeriodo: number) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: { idPeriodo },
    select: {
      idPeriodo: true,
      piezas: {
        where: {
          historias: null,
        },
        select: {
          idPieza: true,
        },
        orderBy: [{ ordenCalendario: "asc" }, { idPieza: "asc" }],
      },
    },
  });

  if (!periodo) {
    throw new StoryAdapterContractError("El periodo indicado no existe.");
  }

  return periodo.piezas.map((pieza) => pieza.idPieza);
}

function buildStoryAdapterContextPayload(context: StoryAdapterContext) {
  const { pieza } = context;
  const cliente = pieza.periodo.planComercial.cliente;

  return {
    pieza: {
      idPieza: pieza.idPieza,
      tipoPieza: pieza.tipoPieza.toLowerCase(),
      tituloTrabajo: pieza.tituloTrabajo,
      briefIndicaciones: pieza.briefIndicaciones,
      draft: pieza.draft,
      caption: pieza.caption,
      historiasActuales: pieza.historias,
      ordenCalendario: pieza.ordenCalendario,
      fechaPlanificada: toDateOnlyString(pieza.fechaPlanificada),
      estado: pieza.estadoPieza.estado,
      tema: pieza.tema
        ? {
            idTema: pieza.tema.idTema,
            tema: pieza.tema.tema,
          }
        : null,
      notasInternas: pieza.notasInternas,
    },
    cliente: {
      idCliente: cliente.idCliente,
      nombre: cliente.nombre,
      rubro: cliente.rubro.rubro,
      notasGenerales: cliente.notasGenerales,
      notasEstrategicas: cliente.notasEstrategicas,
      especificacionesContenido: cliente.especificacionesContenido,
      bloqueCierreCaption: cliente.bloqueCierreCaption,
      datosContacto: normalizeMultilineBlock(cliente.datosContacto),
      lineamiento: cliente.lineamiento
        ? {
            tono: cliente.lineamiento.tono,
            temas: cliente.lineamiento.temas,
            audiencia: cliente.lineamiento.audiencia,
            aEvitar: cliente.lineamiento.aEvitar,
          }
        : null,
    },
    periodo: {
      idPeriodo: pieza.periodo.idPeriodo,
      fechaInicio: toDateOnlyString(pieza.periodo.fechaInicio),
      estado: pieza.periodo.estadoPeriodo.estado,
      observaciones: pieza.periodo.observaciones,
    },
  };
}

function buildStoryAdapterPayload(
  context: StoryAdapterContext,
  instructions?: string | null,
) {
  return {
    ...buildStoryAdapterContextPayload(context),
    requestedInstructions: instructions ?? null,
  };
}

function buildStubStories(
  context: StoryAdapterContext,
  instructions?: string | null,
) {
  const { pieza } = context;
  const cliente = pieza.periodo.planComercial.cliente;
  const theme = pieza.tema?.tema ?? pieza.tituloTrabajo;
  const hookSource = extractStorySeed(
    pieza.draft,
    pieza.caption,
    pieza.tituloTrabajo,
  );
  const detailSource = extractStorySeed(
    pieza.briefIndicaciones,
    pieza.notasInternas,
    cliente.notasEstrategicas,
  );
  const takeaway = extractStorySeed(
    pieza.caption,
    cliente.notasGenerales,
    `Idea central sobre ${theme}`,
  );
  const cta =
    cliente.rubro.rubro === "desarrollo_inmobiliario"
      ? "Pedi brochure o agenda visita."
      : "Escribinos y agenda consulta.";
  const extraInstruction = instructions
    ? `Story 4: ${normalizeSentence(instructions)}`
    : null;

  return [
    `Story 1: ${normalizeSentence(
      firstNonEmpty(hookSource, pieza.tituloTrabajo) ?? pieza.tituloTrabajo,
    )}`,
    `Story 2: ${normalizeSentence(
      firstNonEmpty(detailSource, `Punto clave sobre ${theme}`) ??
        `Punto clave sobre ${theme}`,
    )}`,
    `Story 3: ${normalizeSentence(
      firstNonEmpty(takeaway, `Idea central sobre ${theme}`) ??
        `Idea central sobre ${theme}`,
    )}`,
    extraInstruction ?? `Story 4: ${normalizeSentence(cta)}`,
  ].join("\n\n");
}

function readStoryAdapterModel() {
  const model = process.env.OPENAI_MODEL_STORY_ADAPTER?.trim();
  return model && model.length > 0 ? model : "gpt-5.4-mini";
}

function readStoryAdapterReasoningEffort() {
  const value = process.env.OPENAI_REASONING_EFFORT_STORY_ADAPTER
    ?.trim()
    .toLowerCase();

  if (!value) {
    return "medium";
  }

  if (
    storyAdapterReasoningEfforts.includes(
      value as (typeof storyAdapterReasoningEfforts)[number],
    )
  ) {
    return value as (typeof storyAdapterReasoningEfforts)[number];
  }

  throw new StoryAdapterProviderError(
    "OPENAI_REASONING_EFFORT_STORY_ADAPTER debe ser none, minimal, low, medium, high o xhigh.",
  );
}

function resolveStoryAdapterProvider(
  provider?: StoryAdapterProvider,
): StoryAdapterProvider {
  if (provider) {
    return provider;
  }

  const envProvider = process.env.STORY_ADAPTER_PROVIDER?.trim().toLowerCase();

  if (envProvider === "openai") {
    return "openai";
  }

  return "stub";
}

function buildStoryAdapterResponseSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["historias"],
    properties: {
      historias: {
        type: "string",
      },
    },
  };
}

function buildStoryAdapterDeveloperInstructions(
  editorialConfig?: ConfiguracionEditorialItem,
) {
  return [
    "Sos Story Adapter del MVP editorial de una agencia de marketing digital.",
    "Tu tarea es devolver SOLO JSON valido que respete el schema indicado.",
    "Reglas duras:",
    "- Nunca escribas fuera del JSON.",
    "- Devolve solo el campo historias.",
    "- Adaptá la pieza a formato historias, no copies linealmente draft o caption.",
    "- Si existen draft o caption, usalos como base principal.",
    "- La salida debe ser breve, escaneable y pensada para una secuencia de 3 a 5 historias.",
    "- Usa separadores claros en espanol: Historia 1 / Historia 2 / Historia 3. No uses labels en ingles.",
    "- Cada historia debe tener 1 idea y 1-3 lineas cortas; evita bloques con muchas vinetas.",
    "- Cuando sume, inclui un micro-CTA o pregunta simple en la ultima historia.",
    "- Mantene el tono del cliente y cerrá con CTA cuando tenga sentido.",
    ...(editorialConfig
      ? [buildStoryConfiguracionInstructions(editorialConfig)]
      : []),
  ].join("\n");
}

async function runSingleStoryAdapterStub(
  idPieza: number,
  instructions?: string | null,
): Promise<StoryAdapterSingleResult> {
  const context = await loadSinglePieceContext(idPieza);

  return parseStoryAdapterResult(
    {
      historias: buildStubStories(context, instructions),
    },
    "single_piece",
  ) as StoryAdapterSingleResult;
}

async function runSingleStoryAdapterWithOpenAI(
  idPieza: number,
  instructions?: string | null,
): Promise<StoryAdapterSingleResult> {
  const context = await loadSinglePieceContext(idPieza);
  const editorialConfig = await getConfiguracionEditorial();
  const payload = buildStoryAdapterPayload(context, instructions);

  let client;

  try {
    client = getOpenAIClient();
  } catch (error) {
    if (error instanceof OpenAIConfigurationError) {
      throw new StoryAdapterProviderError(error.message);
    }

    throw error;
  }

  let response;

  try {
    response = await client.responses.create({
      model: readStoryAdapterModel(),
      reasoning: {
        effort: readStoryAdapterReasoningEffort(),
      },
      max_output_tokens: 900,
      input: [
        {
          role: "developer",
          content: [
            buildStoryAdapterDeveloperInstructions(editorialConfig),
            "- Usa draft como base principal cuando exista. Caption y brief son apoyo secundario.",
            "- Respeta cliente.especificacionesContenido como regla operativa cuando exista.",
            "- Devuelve entre 3 y 5 slides maximo.",
            "- Cada slide debe ser MUY corto, idealmente menos de 14 palabras por linea.",
            "- Deja una linea en blanco entre slides.",
            "- Evita parrafos largos y bloques de contacto extensos.",
          ].join("\n"),
        },
        {
          role: "user",
          content: JSON.stringify(payload, null, 2),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "story_adapter_result",
          strict: true,
          schema: buildStoryAdapterResponseSchema(),
        },
      },
    });
  } catch (error) {
    throw new StoryAdapterProviderError(
      normalizeOpenAIError(error, "Story Adapter"),
    );
  }

  if (response.error) {
    throw new StoryAdapterProviderError(response.error.message);
  }

  if (!response.output_text || response.output_text.trim().length === 0) {
    throw new StoryAdapterProviderError(
      "OpenAI devolvio una respuesta vacia para Story Adapter.",
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = tryParseJsonPayload(response.output_text);
  } catch (error) {
    if (error instanceof StoryAdapterProviderError) {
      throw error;
    }

    throw new StoryAdapterProviderError(
      "OpenAI devolvio un payload no parseable como JSON para Story Adapter.",
    );
  }

  return parseStoryAdapterResult(
    parsedResponse,
    "single_piece",
  ) as StoryAdapterSingleResult;
}

async function runSingleStoryAdapter(
  idPieza: number,
  provider: StoryAdapterProvider,
  instructions?: string | null,
) {
  if (provider === "openai") {
    return runSingleStoryAdapterWithOpenAI(idPieza, instructions);
  }

  return runSingleStoryAdapterStub(idPieza, instructions);
}

function buildPersistedPiece(
  piece: {
    idPieza: number;
    historias: string | null;
  },
): StoryAdapterPersistedPiece {
  return {
    idPieza: piece.idPieza,
    historias: piece.historias,
  };
}

export async function runStoryAdapter(
  input: StoryAdapterRunInput,
  options: RunStoryAdapterOptions = {},
): Promise<StoryAdapterResult> {
  const normalizedInput = parseStoryAdapterRunInput(input);
  const provider = resolveStoryAdapterProvider(options.provider);

  if (normalizedInput.mode === "single_piece") {
    const idPieza = normalizedInput.idPieza as number;
    return runSingleStoryAdapter(idPieza, provider, normalizedInput.instructions);
  }

  const idPeriodo = normalizedInput.idPeriodo as number;
  const pieceIds = await loadBatchPieceIds(idPeriodo);
  const items: StoryAdapterBatchItem[] = [];

  for (const idPieza of pieceIds) {
    const result = await runSingleStoryAdapter(
      idPieza,
      provider,
      normalizedInput.instructions,
    );

    items.push({
      idPieza,
      historias: result.historias,
    });
  }

  return parseStoryAdapterResult(
    {
      summary:
        items.length === 0
          ? "No habia piezas pendientes de historias en el periodo."
          : `Se adaptaron ${items.length} piezas del periodo a formato historias.`,
      items,
    },
    "batch_period",
  );
}

export async function runStoryAdapterAndPersist(
  input: StoryAdapterRunInput,
  options: RunStoryAdapterOptions = {},
): Promise<StoryAdapterExecutionResult> {
  const normalizedInput = parseStoryAdapterRunInput(input);
  const provider = resolveStoryAdapterProvider(options.provider);

  if (normalizedInput.mode === "single_piece") {
    const idPieza = normalizedInput.idPieza as number;
    const result = await runSingleStoryAdapter(
      idPieza,
      provider,
      normalizedInput.instructions,
    );
    const updatedPiece = await prisma.piezaContenido.update({
      where: {
        idPieza,
      },
      data: {
        historias: result.historias,
      },
      select: {
        idPieza: true,
        historias: true,
      },
    });

    const executionResult: StoryAdapterSingleExecutionResult = {
      result,
      piece: buildPersistedPiece(updatedPiece),
    };

    return executionResult;
  }

  const idPeriodo = normalizedInput.idPeriodo as number;
  const pieceIds = await loadBatchPieceIds(idPeriodo);

  if (pieceIds.length === 0) {
    const emptyResult: StoryAdapterBatchExecutionResult = {
      result: {
        summary: "No habia piezas pendientes de historias en el periodo.",
        items: [],
      },
      pieces: [],
    };

    return emptyResult;
  }

  const items: StoryAdapterBatchItem[] = [];

  for (const idPieza of pieceIds) {
    const result = await runSingleStoryAdapter(
      idPieza,
      provider,
      normalizedInput.instructions,
    );

    items.push({
      idPieza,
      historias: result.historias,
    });
  }

  const pieces = await prisma.$transaction(async (tx) => {
    const updatedPieces: StoryAdapterPersistedPiece[] = [];

    for (const item of items) {
      const updatedPiece = await tx.piezaContenido.update({
        where: {
          idPieza: item.idPieza,
        },
        data: {
          historias: item.historias,
        },
        select: {
          idPieza: true,
          historias: true,
        },
      });

      updatedPieces.push(buildPersistedPiece(updatedPiece));
    }

    return updatedPieces;
  });

  const executionResult: StoryAdapterBatchExecutionResult = {
    result: {
      summary: `Se adaptaron ${items.length} piezas del periodo a formato historias.`,
      items,
    },
    pieces,
  };

  return executionResult;
}
