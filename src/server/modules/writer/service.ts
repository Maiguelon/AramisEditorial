import {
  getOpenAIClient,
  normalizeOpenAIError,
  OpenAIConfigurationError,
} from "@/lib/openai";
import { prisma } from "@/server/shared";

import type {
  WriterCaptionResult,
  WriterDraftResult,
  WriterExecutionResult,
  WriterMode,
  WriterProvider,
  WriterPersistedPiece,
  WriterResult,
  WriterReviseResult,
  WriterRunInput,
  RunWriterOptions,
} from "./types";

type WriterContext = Awaited<ReturnType<typeof loadWriterStubContext>>;

const closedPieceStates = new Set(["aprobada", "publicada", "descartada"]);
const writerReasoningEfforts = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const;

export class WriterContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WriterContractError";
  }
}

export class WriterProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WriterProviderError";
  }
}

function readRecord(value: unknown, fieldName: string) {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new WriterContractError(`El campo '${fieldName}' debe ser un objeto.`);
  }

  return value as Record<string, unknown>;
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new WriterContractError(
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
    throw new WriterContractError(`El campo '${fieldName}' es obligatorio.`);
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
    throw new WriterContractError(`El campo '${fieldName}' debe ser texto.`);
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseWriterMode(value: unknown, fieldName: string): WriterMode {
  if (value !== "draft" && value !== "caption" && value !== "revise") {
    throw new WriterContractError(
      `El campo '${fieldName}' debe ser 'draft', 'caption' o 'revise'.`,
    );
  }

  return value;
}

export function parseWriterRunInput(raw: unknown): WriterRunInput {
  const input = readRecord(raw, "body");

  return {
    mode: parseWriterMode(input.mode, "mode"),
    idPieza: readRequiredPositiveInt(input.idPieza, "idPieza"),
    idInput: readOptionalNullablePositiveInt(input.idInput, "idInput"),
  };
}

function assertFieldsAreAbsent(
  result: Record<string, unknown>,
  forbiddenFields: string[],
) {
  for (const field of forbiddenFields) {
    if (field in result) {
      throw new WriterContractError(`El campo '${field}' no aplica para este modo.`);
    }
  }
}

function parseWriterDraftResult(raw: unknown): WriterDraftResult {
  const result = readRecord(raw, "writerResult");

  assertFieldsAreAbsent(result, ["caption", "revisionSummary"]);

  return {
    draft: readRequiredString(result.draft, "draft"),
  };
}

function parseWriterCaptionResult(raw: unknown): WriterCaptionResult {
  const result = readRecord(raw, "writerResult");

  assertFieldsAreAbsent(result, ["draft", "revisionSummary"]);

  return {
    caption: readRequiredString(result.caption, "caption"),
  };
}

function parseWriterReviseResult(raw: unknown): WriterReviseResult {
  const result = readRecord(raw, "writerResult");
  const draft = readOptionalNullableString(result.draft, "draft");
  const caption = readOptionalNullableString(result.caption, "caption");

  if (draft === undefined && caption === undefined) {
    throw new WriterContractError(
      "El modo 'revise' requiere al menos uno de: draft o caption.",
    );
  }

  return {
    ...(draft !== undefined ? { draft } : {}),
    ...(caption !== undefined ? { caption } : {}),
    revisionSummary: readRequiredString(
      result.revisionSummary,
      "revisionSummary",
    ),
  };
}

export function parseWriterResult(
  raw: unknown,
  mode: WriterMode,
): WriterResult {
  switch (mode) {
    case "draft":
      return parseWriterDraftResult(raw);
    case "caption":
      return parseWriterCaptionResult(raw);
    case "revise":
      return parseWriterReviseResult(raw);
  }
}

function buildPersistedPiece(
  piece: Pick<
    WriterContext["pieza"],
    "idPieza" | "draft" | "caption"
  >,
): WriterPersistedPiece {
  return {
    idPieza: piece.idPieza,
    draft: piece.draft,
    caption: piece.caption,
  };
}

function toDateOnlyString(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function tipoPiezaToApiValue(tipoPieza: string) {
  return tipoPieza.trim().toLowerCase();
}

function firstNonEmpty(...values: Array<string | null | undefined>) {
  return values.find((value) => value != null && value.trim().length > 0) ?? null;
}

function collapseWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function ensureSentence(value: string) {
  const trimmed = value.trim();

  if (
    trimmed.endsWith(".") ||
    trimmed.endsWith("!") ||
    trimmed.endsWith("?")
  ) {
    return trimmed;
  }

  return `${trimmed}.`;
}

function stripStubLabel(value: string) {
  return value.replace(/^(Hook|Tema central|Tono sugerido|Hablarle a|Desarrollo base):\s*/i, "");
}

function extractCaptionSeed(
  ...values: Array<string | null | undefined>
) {
  const source = firstNonEmpty(...values);

  if (!source) {
    return null;
  }

  const compact = collapseWhitespace(source);
  const firstSentence =
    compact.match(/[^.!?]+[.!?]?/)?.[0]?.trim() ?? compact;

  return ensureSentence(stripStubLabel(firstSentence));
}

function summarizeLine(value: string | null | undefined, fallback: string) {
  const normalized = firstNonEmpty(value);

  if (!normalized) {
    return fallback;
  }

  return normalized;
}

function buildHookByPieceType(tipoPieza: string, title: string) {
  switch (tipoPiezaToApiValue(tipoPieza)) {
    case "reel":
      return `Hook: ${title}. Abrir con una frase corta que haga frenar el scroll.`;
    case "story":
      return `Secuencia base: ${title}. Resolver una sola idea por pantalla y cerrar con CTA.`;
    case "carousel":
      return `Apertura de carrusel: ${title}. Prometer una utilidad concreta desde la primera placa.`;
    default:
      return `Idea de apertura: ${title}. Entrar directo al problema o deseo principal del cliente ideal.`;
  }
}

function buildConversionCta(context: WriterContext) {
  const rubro = context.pieza.periodo.planComercial.cliente.rubro.rubro;

  if (rubro === "desarrollo_inmobiliario") {
    return "CTA sugerido: invitar a pedir brochure o agendar una visita.";
  }

  return "CTA sugerido: invitar a consulta, diagnostico o primer contacto.";
}

function buildWriterContextPayload(
  context: WriterContext,
  mode: WriterMode,
) {
  const { pieza, inputManual, piezasSimilares } = context;
  const cliente = pieza.periodo.planComercial.cliente;

  return {
    mode,
    pieza: {
      idPieza: pieza.idPieza,
      tipoPieza: tipoPiezaToApiValue(pieza.tipoPieza),
      tituloTrabajo: pieza.tituloTrabajo,
      briefIndicaciones: pieza.briefIndicaciones,
      draft: pieza.draft,
      caption: pieza.caption,
      historias: pieza.historias,
      ordenCalendario: pieza.ordenCalendario,
      fechaPlanificada: toDateOnlyString(pieza.fechaPlanificada),
      feedbackCliente: pieza.feedbackCliente,
      fechaFeedbackCliente: toDateOnlyString(pieza.fechaFeedbackCliente),
      notasInternas: pieza.notasInternas,
      estado: pieza.estadoPieza.estado,
      tema: pieza.tema
        ? {
            idTema: pieza.tema.idTema,
            tema: pieza.tema.tema,
          }
        : null,
    },
    periodo: {
      idPeriodo: pieza.periodo.idPeriodo,
      fechaInicio: toDateOnlyString(pieza.periodo.fechaInicio),
      estado: pieza.periodo.estadoPeriodo.estado,
      observaciones: pieza.periodo.observaciones,
    },
    planComercial: {
      idPlanComercial: pieza.periodo.planComercial.idPlanComercial,
      cantidadPosts: pieza.periodo.planComercial.cantidadPosts,
      cantidadReels: pieza.periodo.planComercial.cantidadReels,
      incluyePauta: pieza.periodo.planComercial.incluyePauta,
      activo: pieza.periodo.planComercial.activo,
    },
    cliente: {
      idCliente: cliente.idCliente,
      nombre: cliente.nombre,
      rubro: cliente.rubro.rubro,
      notasGenerales: cliente.notasGenerales,
      notasEstrategicas: cliente.notasEstrategicas,
      lineamiento: cliente.lineamiento
        ? {
            tono: cliente.lineamiento.tono,
            temas: cliente.lineamiento.temas,
            audiencia: cliente.lineamiento.audiencia,
            aEvitar: cliente.lineamiento.aEvitar,
          }
        : null,
    },
    inputManual: inputManual
      ? {
          idInput: inputManual.idInput,
          tipoInput: inputManual.tipoInput,
          detalle: inputManual.detalle,
          origen: inputManual.origen,
          fechaInput: toDateOnlyString(inputManual.fechaInput),
          aplicado: inputManual.aplicado,
        }
      : null,
    piezasSimilares: piezasSimilares.map((similar) => ({
      idPieza: similar.idPieza,
      tituloTrabajo: similar.tituloTrabajo,
      tema: similar.tema?.tema ?? null,
      draft: similar.draft,
      caption: similar.caption,
      notasInternas: similar.notasInternas,
      fechaPeriodo: toDateOnlyString(similar.periodo.fechaInicio),
    })),
  };
}

function readWriterModel() {
  const model = process.env.OPENAI_MODEL_WRITER?.trim();
  return model && model.length > 0 ? model : "gpt-5.4-mini";
}

function readWriterReasoningEffort() {
  const value = process.env.OPENAI_REASONING_EFFORT_WRITER?.trim().toLowerCase();

  if (!value) {
    return "medium";
  }

  if (
    writerReasoningEfforts.includes(
      value as (typeof writerReasoningEfforts)[number],
    )
  ) {
    return value as (typeof writerReasoningEfforts)[number];
  }

  throw new WriterProviderError(
    "OPENAI_REASONING_EFFORT_WRITER debe ser none, minimal, low, medium, high o xhigh.",
  );
}

function resolveWriterProvider(provider?: WriterProvider): WriterProvider {
  if (provider) {
    return provider;
  }

  const envProvider = process.env.WRITER_PROVIDER?.trim().toLowerCase();

  if (envProvider === "openai") {
    return "openai";
  }

  return "stub";
}

function buildWriterResponseSchema(mode: WriterMode) {
  if (mode === "draft") {
    return {
      type: "object",
      additionalProperties: false,
      required: ["draft"],
      properties: {
        draft: {
          type: "string",
        },
      },
    };
  }

  if (mode === "caption") {
    return {
      type: "object",
      additionalProperties: false,
      required: ["caption"],
      properties: {
        caption: {
          type: "string",
        },
      },
    };
  }

  return {
    type: "object",
    additionalProperties: false,
    required: ["revisionSummary"],
    properties: {
      draft: {
        anyOf: [{ type: "string" }, { type: "null" }],
      },
      caption: {
        anyOf: [{ type: "string" }, { type: "null" }],
      },
      revisionSummary: {
        type: "string",
      },
    },
  };
}

function buildWriterDeveloperInstructions(input: WriterRunInput) {
  const modeSpecificRules =
    input.mode === "draft"
      ? [
          "- Devolve solo el campo draft.",
          "- El draft debe ser usable por el equipo editorial y alineado al tipo de pieza.",
        ]
      : input.mode === "caption"
        ? [
            "- Devolve solo el campo caption.",
            "- Si existe draft, usalo como contexto principal para escribir el caption.",
          ]
        : [
            "- Devolve revisionSummary y solo los campos que realmente deban cambiar.",
            "- Si draft no necesita cambios, omiti draft.",
            "- Si caption no necesita cambios, omiti caption.",
          ];

  return [
    "Sos Writer del MVP editorial de una agencia de marketing digital.",
    "Tu tarea es devolver SOLO JSON valido que respete el schema indicado.",
    `Modo actual: ${input.mode}.`,
    "Reglas duras:",
    "- Nunca escribas fuera del JSON.",
    "- Mantene consistencia con rubro, lineamientos, tema y objetivo comercial.",
    "- No inventes promociones, precios ni datos factuales no presentes en el contexto.",
    "- Evita repetir demasiado literal piezas similares previas.",
    "- Cuando aplique, inclui un CTA claro pero natural.",
    "- Si hay input manual, priorizalo como instruccion vigente.",
    ...modeSpecificRules,
  ].join("\n");
}

async function loadWriterStubContext(input: WriterRunInput) {
  const pieza = await prisma.piezaContenido.findUnique({
    where: { idPieza: input.idPieza },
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
    throw new WriterContractError("La pieza indicada no existe.");
  }

  const inputManual =
    input.idInput == null
      ? null
      : await prisma.inputManual.findUnique({
          where: { idInput: input.idInput },
          include: {
            periodo: {
              select: {
                idPeriodo: true,
              },
            },
          },
        });

  if (input.idInput != null && !inputManual) {
    throw new WriterContractError("El input manual indicado no existe.");
  }

  if (inputManual && inputManual.idCliente !== pieza.periodo.planComercial.idCliente) {
    throw new WriterContractError(
      "El input manual indicado no pertenece al cliente de la pieza.",
    );
  }

  if (
    inputManual?.periodo?.idPeriodo != null &&
    inputManual.periodo.idPeriodo !== pieza.idPeriodo
  ) {
    throw new WriterContractError(
      "El input manual indicado pertenece a otro periodo editorial.",
    );
  }

  const similarFilters: Array<
    { tipoPieza: typeof pieza.tipoPieza } | { idTema: number }
  > = [{ tipoPieza: pieza.tipoPieza }];

  if (pieza.idTema != null) {
    similarFilters.unshift({ idTema: pieza.idTema });
  }

  const piezasSimilares = await prisma.piezaContenido.findMany({
    where: {
      idPieza: { not: pieza.idPieza },
      periodo: {
        planComercial: {
          idCliente: pieza.periodo.planComercial.idCliente,
        },
      },
      OR: similarFilters,
    },
    select: {
      idPieza: true,
      tituloTrabajo: true,
      draft: true,
      caption: true,
      notasInternas: true,
      tema: {
        select: {
          tema: true,
        },
      },
      periodo: {
        select: {
          fechaInicio: true,
        },
      },
    },
    orderBy: [{ periodo: { fechaInicio: "desc" } }, { idPieza: "desc" }],
    take: 5,
  });

  return {
    pieza,
    inputManual,
    piezasSimilares,
  };
}

function buildDraftStub(context: WriterContext) {
  const { pieza, inputManual, piezasSimilares } = context;
  const cliente = pieza.periodo.planComercial.cliente;
  const tone = summarizeLine(
    cliente.lineamiento?.tono,
    "claro, util y consistente con la marca",
  );
  const audience = summarizeLine(
    cliente.lineamiento?.audiencia,
    "la audiencia principal definida por el cliente",
  );
  const theme = pieza.tema?.tema ?? "tema general del periodo";
  const brief = summarizeLine(
    pieza.briefIndicaciones,
    "desarrollar una pieza concreta, accionable y facil de aprobar",
  );
  const similarReference =
    piezasSimilares[0]?.tituloTrabajo != null
      ? `Antecedente cercano a no repetir literal: ${piezasSimilares[0].tituloTrabajo}.`
      : "No hay antecedente similar cargado como referencia inmediata.";
  const revisionLine = inputManual
    ? `Ajuste puntual solicitado: ${inputManual.detalle}.`
    : null;
  const mutableWarning = closedPieceStates.has(pieza.estadoPieza.estado)
    ? "La pieza ya esta cerrada, asi que este stub solo sirve como referencia y no como instruccion de edicion automatica."
    : null;

  return [
    buildHookByPieceType(pieza.tipoPieza, pieza.tituloTrabajo),
    `Tema central: ${theme}.`,
    `Tono sugerido: ${tone}.`,
    `Hablarle a: ${audience}.`,
    `Desarrollo base: ${brief}.`,
    similarReference,
    revisionLine,
    buildConversionCta(context),
    mutableWarning,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n\n");
}

function buildCaptionStub(context: WriterContext) {
  const { pieza, inputManual } = context;
  const cliente = pieza.periodo.planComercial.cliente;
  const opening =
    extractCaptionSeed(pieza.caption, pieza.draft, pieza.briefIndicaciones) ??
    ensureSentence(pieza.tituloTrabajo);
  const support =
    extractCaptionSeed(pieza.briefIndicaciones, pieza.notasInternas) ??
    `Contenido alineado a ${pieza.tema?.tema ?? "la propuesta del periodo"}.`;
  const tone = summarizeLine(
    cliente.lineamiento?.tono,
    "cercano y profesional",
  );
  const inputSuffix = inputManual
    ? ` Ajuste pedido: ${ensureSentence(collapseWhitespace(inputManual.detalle))}`
    : "";

  return [
    opening,
    support,
    `Bajado a caption con tono ${tone}.`,
    `${buildConversionCta(context)}${inputSuffix}`,
  ].join(" ");
}

function buildReviseStub(context: WriterContext): WriterReviseResult {
  const { pieza, inputManual } = context;
  const requestedChange = inputManual?.detalle ?? "Revisar claridad, foco y CTA final.";
  const draft =
    pieza.draft != null && pieza.draft.trim().length > 0
      ? `${pieza.draft}\n\nAjuste incorporado en stub: ${requestedChange}.`
      : buildDraftStub(context);
  const caption =
    pieza.caption != null && pieza.caption.trim().length > 0
      ? `${pieza.caption}\n\nAjuste incorporado en stub: ${requestedChange}.`
      : undefined;

  return {
    draft,
    ...(caption !== undefined ? { caption } : {}),
    revisionSummary: `Stub revise: se preparo una version ajustada de la pieza ${pieza.idPieza} a partir de la solicitud vigente.`,
  };
}

export async function runWriterStub(
  input: WriterRunInput,
): Promise<WriterResult> {
  const normalizedInput = parseWriterRunInput(input);
  const context = await loadWriterStubContext(normalizedInput);

  switch (normalizedInput.mode) {
    case "draft":
      return parseWriterResult(
        {
          draft: buildDraftStub(context),
        },
        "draft",
      );
    case "caption":
      return parseWriterResult(
        {
          caption: buildCaptionStub(context),
        },
        "caption",
      );
    case "revise":
      return parseWriterResult(buildReviseStub(context), "revise");
  }
}

export async function runWriter(
  input: WriterRunInput,
  options: RunWriterOptions = {},
): Promise<WriterResult> {
  const provider = resolveWriterProvider(options.provider);

  if (provider === "openai") {
    return runWriterWithOpenAI(input);
  }

  return runWriterStub(input);
}

export async function runWriterWithOpenAI(
  input: WriterRunInput,
): Promise<WriterResult> {
  const normalizedInput = parseWriterRunInput(input);
  const context = await loadWriterStubContext(normalizedInput);
  const payload = buildWriterContextPayload(context, normalizedInput.mode);

  let client;

  try {
    client = getOpenAIClient();
  } catch (error) {
    if (error instanceof OpenAIConfigurationError) {
      throw new WriterProviderError(error.message);
    }

    throw error;
  }

  let response;

  try {
    response = await client.responses.create({
      model: readWriterModel(),
      reasoning: {
        effort: readWriterReasoningEffort(),
      },
      max_output_tokens: 2500,
      input: [
        {
          role: "developer",
          content: buildWriterDeveloperInstructions(normalizedInput),
        },
        {
          role: "user",
          content: JSON.stringify(payload, null, 2),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: `writer_result_${normalizedInput.mode}`,
          strict: true,
          schema: buildWriterResponseSchema(normalizedInput.mode),
        },
      },
    });
  } catch (error) {
    throw new WriterProviderError(normalizeOpenAIError(error, "Writer"));
  }

  if (response.error) {
    throw new WriterProviderError(response.error.message);
  }

  if (!response.output_text || response.output_text.trim().length === 0) {
    throw new WriterProviderError(
      "OpenAI devolvio una respuesta vacia para Writer.",
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(response.output_text);
  } catch {
    throw new WriterProviderError(
      "OpenAI devolvio un payload no parseable como JSON para Writer.",
    );
  }

  return parseWriterResult(parsedResponse, normalizedInput.mode);
}

export async function runWriterAndPersist(
  input: WriterRunInput,
  options: RunWriterOptions = {},
): Promise<WriterExecutionResult> {
  const normalizedInput = parseWriterRunInput(input);
  const context = await loadWriterStubContext(normalizedInput);

  if (closedPieceStates.has(context.pieza.estadoPieza.estado)) {
    throw new WriterContractError(
      "La pieza indicada esta en un estado cerrado y Writer no puede persistir cambios sobre ella.",
    );
  }

  const result = await runWriter(normalizedInput, options);
  const data: {
    draft?: string | null;
    caption?: string | null;
  } = {};

  if ("draft" in result && typeof result.draft === "string") {
    data.draft = result.draft;
  }

  if ("caption" in result && typeof result.caption === "string") {
    data.caption = result.caption;
  }

  const updatedPiece = await prisma.$transaction(async (tx) => {
    const piece = await tx.piezaContenido.update({
      where: {
        idPieza: normalizedInput.idPieza,
      },
      data,
      select: {
        idPieza: true,
        draft: true,
        caption: true,
      },
    });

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

    return piece;
  });

  return {
    result,
    piece: buildPersistedPiece(updatedPiece),
    appliedInputId: normalizedInput.idInput ?? null,
  };
}
