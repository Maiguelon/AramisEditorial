import {
  getOpenAIClient,
  normalizeOpenAIError,
  OpenAIConfigurationError,
} from "@/lib/openai";
import {
  buildWriterConfiguracionInstructions,
  getConfiguracionEditorial,
} from "@/server/modules/configuracion-editorial";
import { prisma } from "@/server/shared";

import type { ConfiguracionEditorialItem } from "@/server/modules/configuracion-editorial";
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
    throw new WriterContractError(`The field '${fieldName}' must be an object.`);
  }

  return value as Record<string, unknown>;
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new WriterContractError(
      `The field '${fieldName}' must be a positive integer.`,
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
    throw new WriterContractError(`The field '${fieldName}' is required.`);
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
    throw new WriterContractError(`The field '${fieldName}' must be text.`);
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseWriterMode(value: unknown, fieldName: string): WriterMode {
  if (value !== "draft" && value !== "caption" && value !== "revise") {
    throw new WriterContractError(
      `The field '${fieldName}' must be 'draft', 'caption' or 'revise'.`,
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
    instructions: readOptionalNullableString(input.instructions, "instructions"),
  };
}

function assertFieldsAreAbsent(
  result: Record<string, unknown>,
  forbiddenFields: string[],
) {
  for (const field of forbiddenFields) {
    if (field in result) {
      throw new WriterContractError(`The field '${field}' does not apply to this mode.`);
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

  if (draft == null && caption == null) {
    throw new WriterContractError(
      "The mode 'revise' requires a non-empty draft or caption.",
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

function summarizeLine(value: string | null | undefined, fallback: string) {
  const compact = firstNonEmpty(value, fallback);

  if (!compact) {
    return fallback;
  }

  const collapsed = collapseWhitespace(compact);
  const firstSentence = collapsed.match(/[^.!?]+[.!?]?/)?.[0]?.trim();

  return firstSentence && firstSentence.length > 0 ? firstSentence : fallback;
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

function buildConversionCta(context: WriterContext) {
  const rubro = context.pieza.periodo.planComercial.cliente.rubro.rubro;

  if (rubro === "desarrollo_inmobiliario") {
    return "Invita a pedir brochure o agendar una visita.";
  }

  return "Invita a consulta, diagnostico o primer contacto.";
}

function buildDraftFormatPrefix(context: WriterContext) {
  const tipoPieza = tipoPiezaToApiValue(context.pieza.tipoPieza);

  if (tipoPieza === "carousel") {
    return "carrousel";
  }

  if (tipoPieza === "post") {
    return "una sola página";
  }

  return null;
}

function normalizeDraftFormatPrefix(draft: string, context: WriterContext) {
  const prefix = buildDraftFormatPrefix(context);

  if (!prefix) {
    return draft;
  }

  const contentLines = draft
    .split(/\r?\n/)
    .map((line) => line.trimEnd());

  while (contentLines.length > 0) {
    const firstLine = contentLines[0].trim();

    if (!firstLine) {
      contentLines.shift();
      continue;
    }

    const shouldRemove = (() => {
      const normalized = firstLine
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "");

      return (
        normalized === "carrousel" ||
        normalized === "carousel" ||
        normalized === "una sola pagina"
      );
    })();

    if (shouldRemove) {
      contentLines.shift();
    } else {
      break;
    }
  }

  return [prefix, ...contentLines].join("\n").trim();
}

function withDraftFormatPrefix(
  result: WriterResult,
  context: WriterContext,
): WriterResult {
  if (!("draft" in result) || typeof result.draft !== "string") {
    return result;
  }

  return {
    ...result,
    draft: normalizeDraftFormatPrefix(result.draft, context),
  };
}

function buildCaptionClosingBlock(context: WriterContext) {
  const cliente = context.pieza.periodo.planComercial.cliente;

  return normalizeMultilineBlock(
    firstNonEmpty(cliente.bloqueCierreCaption, cliente.datosContacto),
  );
}

function buildWriterContextPayload(
  context: WriterContext,
  input: WriterRunInput,
) {
  const { pieza, inputManual, piezasSimilares } = context;
  const cliente = pieza.periodo.planComercial.cliente;

  return {
    mode: input.mode,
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
      especificacionesContenido: cliente.especificacionesContenido,
      bloqueCierreCaption: cliente.bloqueCierreCaption,
      datosContacto: cliente.datosContacto,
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
    requestedInstructions: input.instructions ?? null,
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

function readWriterModel(mode: WriterMode) {
  const modeSpecificModel =
    mode === "draft"
      ? process.env.OPENAI_MODEL_WRITER_DRAFT?.trim()
      : mode === "caption"
        ? process.env.OPENAI_MODEL_WRITER_CAPTION?.trim()
        : process.env.OPENAI_MODEL_WRITER_REVISE?.trim();
  const genericModel = process.env.OPENAI_MODEL_WRITER?.trim();
  const fallbackModel =
    mode === "draft" ? "gpt-5.4" : "gpt-5.4-mini";

  return modeSpecificModel && modeSpecificModel.length > 0
    ? modeSpecificModel
    : genericModel && genericModel.length > 0
      ? genericModel
      : fallbackModel;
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
    "OPENAI_REASONING_EFFORT_WRITER must be none, minimal, low, medium, high or xhigh.",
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

function getWriterMaxOutputTokens(mode: WriterMode) {
  switch (mode) {
    case "draft":
      return 900;
    case "caption":
      return 700;
    case "revise":
      return 1400;
  }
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
    required: ["draft", "caption", "revisionSummary"],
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

function buildWriterDeveloperInstructions(
  input: WriterRunInput,
  editorialConfig?: ConfiguracionEditorialItem,
) {
  const modeSpecificRules =
    input.mode === "draft"
      ? [
          "- Devolve solo el campo draft.",
          "- El draft debe ser texto pelado, usable para lectura directa o teleprompter.",
          "- El formateo fijo por tipo de pieza tiene prioridad sobre la configuracion editorial de base de datos, salvo que requestedInstructions lo contradiga explicitamente.",
          "- Para piezas tipo carousel, la primera linea del draft debe ser exactamente \"carrousel\" antes de todo el contenido.",
          "- En piezas tipo carousel, despues de la linea \"carrousel\", estructura cada placa como \"Slide 1\" en una linea, el contenido del slide en la linea siguiente, y dos saltos de linea antes del siguiente slide.",
          "- En piezas tipo carousel, usa labels Slide 1, Slide 2, Slide 3, etc. No uses bullets si el contenido puede escribirse como frases breves de slide.",
          "- Para piezas tipo post, la primera linea del draft debe ser exactamente \"una sola página\" antes de todo el contenido.",
          "- En piezas tipo post, no uses labels de slide salvo que requestedInstructions pida convertirlo en carousel.",
          "- En piezas tipo reel, separa cada frase, beat o bloque oral con dos saltos de linea. No uses labels de slide.",
          "- Esa marca de formato solo va en draft: no la repitas en caption, historias, titulo ni notas.",
          "- La primera frase debe funcionar como hook y frenar el scroll.",
          "- Prioriza piezas cortas: apunta a 5-8 frases y menos de 40 segundos cuando aplique.",
          "- Desarrolla una sola idea central con un insight concreto; evita sonar como articulo generico de salud o brochure institucional.",
          "- Usa voseo rioplatense/norte argentino cuando el cliente o audiencia sea de Argentina, Jujuy o Tucuman.",
          "- En rubros medicos o esteticos, habla de evaluacion, criterio profesional y acompanamiento; no sugieras resultados garantizados.",
          "- Evita abusar de condicionales defensivos como 'podria' o 'puede que': usalos cuando cuidan precision medica, no en cada frase.",
          "- No incluyas indicaciones de camara, edicion, tono, acotaciones, otros labels, emojis ni encabezados tipo 'Hook:'.",
          "- No escribas cierre comercial fijo, direccion ni firma en el draft salvo que el brief lo pida de forma explicita.",
        ]
      : input.mode === "caption"
        ? [
            "- Devolve solo el campo caption.",
            "- Si existe draft, usalo como contexto principal para escribir el caption.",
            "- El caption debe complementar al draft y no repetir lo mismo con otras palabras.",
            "- Busca otro angulo: emocion, contexto, objecion, insight o CTA, segun la pieza.",
            "- Mantenelo compacto: 1-2 parrafos breves, CTA claro y luego bloque fijo si corresponde.",
            "- Evita reexplicar paso a paso lo mismo que ya dice el draft.",
            "- Si el draft es educativo, el caption debe abrir conversacion o resolver una objecion concreta.",
            "- Si cliente.bloqueCierreCaption existe, copialo textual al final del caption.",
            "- Si cliente.bloqueCierreCaption no existe pero cliente.datosContacto si, puedes usarlo solo si suma al cierre.",
          ]
        : [
            "- Devolve revisionSummary, draft y caption. Al menos uno entre draft y caption debe contener la revision.",
            "- Si draft no necesita cambios, devolve null en draft.",
            "- Si caption no necesita cambios, devolve null en caption.",
            "- Si ajustas draft, mantenelo corto y teleprompter-friendly.",
            "- Si ajustas draft, respeta el formateo fijo por tipo de pieza: carousel con Slide 1/2 y dos saltos entre slides; reel con frases separadas por dos saltos; post sin slides.",
            "- Si ajustas caption, evita redundancia con el draft y respeta el bloque de cierre si existe.",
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
    "- Respeta cliente.especificacionesContenido como regla operativa prioritaria cuando exista.",
    "- Cuando aplique, inclui un CTA claro pero natural.",
    "- Escribi para aprobacion interna de agencia: concreto, editable y con voz de marca, no como texto neutro de blog.",
    "- Si hay input manual, priorizalo como instruccion vigente.",
    "- Si requestedInstructions viene informado, priorizalo como ajuste puntual por encima del stub previo.",
    ...(editorialConfig
      ? [buildWriterConfiguracionInstructions(editorialConfig)]
      : []),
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
    throw new WriterContractError("The selected content piece does not exist.");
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
    throw new WriterContractError("The selected manual input does not exist.");
  }

  if (inputManual && inputManual.idCliente !== pieza.periodo.planComercial.idCliente) {
    throw new WriterContractError(
      "The manual input does not belong to the client for this piece.",
    );
  }

  if (
    inputManual?.periodo?.idPeriodo != null &&
    inputManual.periodo.idPeriodo !== pieza.idPeriodo
  ) {
    throw new WriterContractError(
      "The manual input belongs to a different editorial period.",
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

function buildDraftStub(context: WriterContext, instructions?: string | null) {
  const { pieza, inputManual, piezasSimilares } = context;
  const theme = pieza.tema?.tema ?? pieza.tituloTrabajo;
  const tipoPieza = tipoPiezaToApiValue(pieza.tipoPieza);
  const formatPrefix = buildDraftFormatPrefix(context);
  const brief = summarizeLine(
    pieza.briefIndicaciones,
    "desarrollar una pieza concreta, accionable y facil de aprobar",
  );
  const hook = ensureSentence(
    extractCaptionSeed(pieza.tituloTrabajo, pieza.briefIndicaciones) ??
      pieza.tituloTrabajo,
  );
  const body = ensureSentence(brief);
  const support = ensureSentence(
    firstNonEmpty(
      inputManual?.detalle,
      instructions,
      piezasSimilares[0]?.notasInternas,
      `Explica una sola idea fuerte sobre ${theme}`,
    ) ?? `Explica una sola idea fuerte sobre ${theme}`,
  );
  const close = ensureSentence(
    firstNonEmpty(
      "Cierra con una invitacion simple a consultar.",
      buildConversionCta(context),
    ) ?? "Cierra con una invitacion simple a consultar.",
  );

  if (tipoPieza === "carousel") {
    return [
      formatPrefix,
      ["Slide 1", hook].join("\n"),
      ["Slide 2", body].join("\n"),
      ["Slide 3", support].join("\n"),
      ["Slide 4", close].join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (tipoPieza === "reel") {
    return [hook, body, support, close].join("\n\n");
  }

  return [formatPrefix, hook, body, support, close].filter(Boolean).join("\n");
}

function buildCaptionStub(context: WriterContext, instructions?: string | null) {
  const { pieza, inputManual } = context;
  const cliente = pieza.periodo.planComercial.cliente;
  const theme = pieza.tema?.tema ?? pieza.tituloTrabajo;
  const emotionalAngle = ensureSentence(
    firstNonEmpty(
      inputManual?.detalle,
      instructions,
      `No todo pasa por lo visible: ${theme} tambien necesita contexto, criterio profesional y seguimiento.`,
    ) ??
      `No todo pasa por lo visible: ${theme} tambien necesita contexto, criterio profesional y seguimiento.`,
  );
  const support = ensureSentence(
    firstNonEmpty(
      pieza.notasInternas,
      cliente.notasEstrategicas,
      `La idea es abrir conversacion y llevar a una consulta o primer contacto desde un angulo complementario al draft.`,
    ) ??
      "La idea es abrir conversacion y llevar a una consulta o primer contacto desde un angulo complementario al draft.",
  );
  const cta = ensureSentence(buildConversionCta(context));
  const closingBlock = buildCaptionClosingBlock(context);

  return [emotionalAngle, support, cta, closingBlock].filter(Boolean).join("\n\n");
}

function buildReviseStub(
  context: WriterContext,
  instructions?: string | null,
): WriterReviseResult {
  const { pieza, inputManual } = context;
  const requestedChange =
    instructions ??
    inputManual?.detalle ??
    "Revisar claridad, foco y CTA final.";
  const draft =
    pieza.draft != null && pieza.draft.trim().length > 0
      ? `${pieza.draft}\n${ensureSentence(`Ajuste incorporado: ${requestedChange}`)}`
      : buildDraftStub(context, requestedChange);
  const caption =
    pieza.caption != null && pieza.caption.trim().length > 0
      ? [pieza.caption, ensureSentence(`Ajuste incorporado: ${requestedChange}`)]
          .filter(Boolean)
          .join("\n\n")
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
      return withDraftFormatPrefix(
        parseWriterResult(
          {
            draft: buildDraftStub(context, normalizedInput.instructions),
          },
          "draft",
        ),
        context,
      );
    case "caption":
      return parseWriterResult(
        {
          caption: buildCaptionStub(context, normalizedInput.instructions),
        },
        "caption",
      );
    case "revise":
      return withDraftFormatPrefix(
        parseWriterResult(
          buildReviseStub(context, normalizedInput.instructions),
          "revise",
        ),
        context,
      );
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
  const editorialConfig = await getConfiguracionEditorial();
  const payload = buildWriterContextPayload(context, normalizedInput);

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
      model: readWriterModel(normalizedInput.mode),
      reasoning: {
        effort: readWriterReasoningEffort(),
      },
      max_output_tokens: getWriterMaxOutputTokens(normalizedInput.mode),
      input: [
        {
          role: "developer",
          content: buildWriterDeveloperInstructions(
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
      "OpenAI returned an empty response for Writer.",
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(response.output_text);
  } catch {
    throw new WriterProviderError(
      "OpenAI returned invalid JSON for Writer.",
    );
  }

  return withDraftFormatPrefix(
    parseWriterResult(parsedResponse, normalizedInput.mode),
    context,
  );
}

export async function runWriterAndPersist(
  input: WriterRunInput,
  options: RunWriterOptions = {},
): Promise<WriterExecutionResult> {
  const normalizedInput = parseWriterRunInput(input);
  const context = await loadWriterStubContext(normalizedInput);

  if (closedPieceStates.has(context.pieza.estadoPieza.estado)) {
    throw new WriterContractError(
      "This piece is closed. Writer cannot save changes to it.",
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
