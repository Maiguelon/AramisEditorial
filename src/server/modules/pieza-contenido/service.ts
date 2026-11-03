import { TipoPieza as PrismaTipoPieza } from "@/generated/prisma/client";
import { prisma } from "@/server/shared";

import type {
  CreatePiezaContenidoInput,
  ListPiezasContenidoFilters,
  PendingReviewPeriodItem,
  PendingReviewSnapshot,
  PendingPiezaTaskItem,
  PiezaContenidoListItem,
  PiezaContenidoTipo,
  UpdatePiezaContenidoInput,
} from "./types";

type PiezaContenidoWithRelations = {
  idPieza: number;
  tipoPieza: PrismaTipoPieza;
  tituloTrabajo: string;
  briefIndicaciones: string | null;
  draft: string | null;
  caption: string | null;
  historias: string | null;
  ordenCalendario: number | null;
  fechaPlanificada: Date | null;
  feedbackCliente: string | null;
  fechaFeedbackCliente: Date | null;
  fechaPublicacion: Date | null;
  resultadoPublicacion: string | null;
  notasInternas: string | null;
  estadoPieza: {
    idEstadoPieza: number;
    estado: string;
  };
  tema: {
    idTema: number;
    tema: string;
  } | null;
};

type PendingPiezaWithRelations = {
  idPieza: number;
  tipoPieza: PrismaTipoPieza;
  tituloTrabajo: string;
  briefIndicaciones: string | null;
  draft: string | null;
  caption: string | null;
  historias: string | null;
  notasInternas: string | null;
  fechaPlanificada: Date | null;
  estadoPieza: {
    idEstadoPieza: number;
    estado: string;
  };
  periodo: {
    idPeriodo: number;
    fechaInicio: Date;
    planComercial: {
      cliente: {
        idCliente: number;
        nombre: string;
      };
    };
  };
};

const prismaToApiTipoPieza: Record<PrismaTipoPieza, PiezaContenidoTipo> = {
  [PrismaTipoPieza.POST]: "post",
  [PrismaTipoPieza.REEL]: "reel",
  [PrismaTipoPieza.STORY]: "story",
  [PrismaTipoPieza.CAROUSEL]: "carousel",
};

const apiToPrismaTipoPieza: Record<PiezaContenidoTipo, PrismaTipoPieza> = {
  post: PrismaTipoPieza.POST,
  reel: PrismaTipoPieza.REEL,
  story: PrismaTipoPieza.STORY,
  carousel: PrismaTipoPieza.CAROUSEL,
};

export class PiezaContenidoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PiezaContenidoValidationError";
  }
}

function toOptionalIsoString(value: Date | null) {
  return value ? value.toISOString() : null;
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be a positive integer.`,
    );
  }

  return value;
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PiezaContenidoValidationError(`The field '${fieldName}' is required.`);
  }

  return value.trim();
}

function readOptionalString(value: unknown, fieldName: string) {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be text.`,
    );
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalEditableString(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  return readOptionalString(value, fieldName);
}

function readOptionalPositiveInt(value: unknown, fieldName: string) {
  if (value == null) {
    return null;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be a positive integer or null.`,
    );
  }

  return value;
}

function readOptionalDate(value: unknown, fieldName: string) {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be an ISO date or null.`,
    );
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be a valid date.`,
    );
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()),
  );
}

function parseTipoPieza(value: unknown, fieldName: string): PiezaContenidoTipo {
  if (
    value !== "post" &&
    value !== "reel" &&
    value !== "story" &&
    value !== "carousel"
  ) {
    throw new PiezaContenidoValidationError(
      `The field '${fieldName}' must be 'post', 'reel', 'story' or 'carousel'.`,
    );
  }

  return value;
}

function parseEditableEstado(
  value: unknown,
  fieldName: string,
): UpdatePiezaContenidoInput["estado"] {
  if (value === undefined) {
    return undefined;
  }

  if (value === "draft" || value === "lista_interna" || value === "con_cambios") {
    return value;
  }

  throw new PiezaContenidoValidationError(
    `The field '${fieldName}' must be 'draft', 'lista_interna' or 'con_cambios'.`,
  );
}

function toPiezaContenidoListItem(
  pieza: PiezaContenidoWithRelations,
): PiezaContenidoListItem {
  return {
    idPieza: pieza.idPieza,
    tipoPieza: prismaToApiTipoPieza[pieza.tipoPieza],
    tituloTrabajo: pieza.tituloTrabajo,
    briefIndicaciones: pieza.briefIndicaciones,
    draft: pieza.draft,
    caption: pieza.caption,
    historias: pieza.historias,
    ordenCalendario: pieza.ordenCalendario,
    fechaPlanificada: toOptionalIsoString(pieza.fechaPlanificada),
    feedbackCliente: pieza.feedbackCliente,
    fechaFeedbackCliente: toOptionalIsoString(pieza.fechaFeedbackCliente),
    fechaPublicacion: toOptionalIsoString(pieza.fechaPublicacion),
    resultadoPublicacion: pieza.resultadoPublicacion,
    notasInternas: pieza.notasInternas,
    estado: {
      idEstadoPieza: pieza.estadoPieza.idEstadoPieza,
      estado: pieza.estadoPieza.estado,
    },
    tema: pieza.tema
      ? {
          idTema: pieza.tema.idTema,
          tema: pieza.tema.tema,
        }
      : null,
  };
}

function toPendingPiezaTaskItem(
  pieza: PendingPiezaWithRelations,
): PendingPiezaTaskItem {
  return {
    idPieza: pieza.idPieza,
    tipoPieza: prismaToApiTipoPieza[pieza.tipoPieza],
    tituloTrabajo: pieza.tituloTrabajo,
    briefIndicaciones: pieza.briefIndicaciones,
    draft: pieza.draft,
    caption: pieza.caption,
    historias: pieza.historias,
    notasInternas: pieza.notasInternas,
    fechaPlanificada: toOptionalIsoString(pieza.fechaPlanificada),
    estado: {
      idEstadoPieza: pieza.estadoPieza.idEstadoPieza,
      estado: pieza.estadoPieza.estado,
    },
    periodo: {
      idPeriodo: pieza.periodo.idPeriodo,
      fechaInicio: pieza.periodo.fechaInicio.toISOString(),
    },
    cliente: {
      idCliente: pieza.periodo.planComercial.cliente.idCliente,
      nombre: pieza.periodo.planComercial.cliente.nombre,
    },
  };
}

function capitalize(value: string) {
  return value.length > 0 ? value[0].toUpperCase() + value.slice(1) : value;
}

function formatMonthLabel(value: Date) {
  return capitalize(
    new Intl.DateTimeFormat("en-US", {
      month: "long",
      timeZone: "UTC",
    }).format(value),
  );
}

function formatPeriodLabel(fechaInicio: Date, fechaCierre: Date | null) {
  if (!fechaCierre) {
    return formatMonthLabel(fechaInicio);
  }

  const sameYear = fechaInicio.getUTCFullYear() === fechaCierre.getUTCFullYear();
  const sameMonth = sameYear && fechaInicio.getUTCMonth() === fechaCierre.getUTCMonth();

  if (sameMonth) {
    return formatMonthLabel(fechaInicio);
  }

  if (sameYear) {
    return `${formatMonthLabel(fechaInicio)}-${formatMonthLabel(fechaCierre)}`;
  }

  return `${formatMonthLabel(fechaInicio)} ${fechaInicio.getUTCFullYear()}-${formatMonthLabel(
    fechaCierre,
  )} ${fechaCierre.getUTCFullYear()}`;
}

function toPendingReviewPeriodItem(
  piezaGroup: PendingPiezaWithRelations[],
): PendingReviewPeriodItem {
  const firstPiece = piezaGroup[0];
  const fechas = piezaGroup
    .map((pieza) => pieza.fechaPlanificada)
    .filter((fecha): fecha is Date => fecha !== null);
  const fechaCierre =
    fechas.length > 0
      ? fechas.reduce((latest, current) =>
          current.getTime() > latest.getTime() ? current : latest,
        )
      : null;
  const piezasRevisadas = piezaGroup.filter(
    (pieza) => pieza.estadoPieza.estado === "lista_interna",
  ).length;
  const piezasPendientes = piezaGroup.filter((pieza) =>
    ["draft", "con_cambios"].includes(pieza.estadoPieza.estado),
  ).length;
  const firstPendingTask =
    piezaGroup.find((pieza) => ["draft", "con_cambios"].includes(pieza.estadoPieza.estado)) ??
    null;

  return {
    idPeriodo: firstPiece.periodo.idPeriodo,
    fechaInicio: firstPiece.periodo.fechaInicio.toISOString(),
    fechaCierre: toOptionalIsoString(fechaCierre),
    etiquetaPeriodo: formatPeriodLabel(firstPiece.periodo.fechaInicio, fechaCierre),
    totalPiezas: piezaGroup.length,
    piezasRevisadas,
    piezasPendientes,
    firstPendingTaskId: firstPendingTask?.idPieza ?? null,
    cliente: {
      idCliente: firstPiece.periodo.planComercial.cliente.idCliente,
      nombre: firstPiece.periodo.planComercial.cliente.nombre,
    },
  };
}

async function listReviewablePiezas() {
  return prisma.piezaContenido.findMany({
    where: {
      estadoPieza: {
        estado: {
          in: ["draft", "con_cambios", "lista_interna"],
        },
      },
    },
    include: {
      estadoPieza: {
        select: {
          idEstadoPieza: true,
          estado: true,
        },
      },
      periodo: {
        select: {
          idPeriodo: true,
          fechaInicio: true,
          planComercial: {
            select: {
              cliente: {
                select: {
                  idCliente: true,
                  nombre: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [
      { periodo: { fechaInicio: "desc" } },
      { ordenCalendario: "asc" },
      { idPieza: "asc" },
    ],
  });
}

export function parseListPiezasContenidoFilters(
  rawIdPeriodo: string | null,
): ListPiezasContenidoFilters {
  if (!rawIdPeriodo) {
    throw new PiezaContenidoValidationError(
      "The query parameter 'idPeriodo' is required.",
    );
  }

  const idPeriodo = Number(rawIdPeriodo);

  if (!Number.isInteger(idPeriodo) || idPeriodo <= 0) {
    throw new PiezaContenidoValidationError(
      "The query parameter 'idPeriodo' must be a positive integer.",
    );
  }

  return { idPeriodo };
}

export function parseCreatePiezaContenidoInput(
  raw: unknown,
): CreatePiezaContenidoInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new PiezaContenidoValidationError("The request body must be a JSON object.");
  }

  const input = raw as Record<string, unknown>;

  return {
    idPeriodo: readRequiredPositiveInt(input.idPeriodo, "idPeriodo"),
    tipoPieza: parseTipoPieza(input.tipoPieza, "tipoPieza"),
    tituloTrabajo: readRequiredString(input.tituloTrabajo, "tituloTrabajo"),
    briefIndicaciones: readOptionalString(
      input.briefIndicaciones,
      "briefIndicaciones",
    ),
    draft: readOptionalString(input.draft, "draft"),
    caption: readOptionalString(input.caption, "caption"),
    historias: readOptionalString(input.historias, "historias"),
    ordenCalendario: readOptionalPositiveInt(
      input.ordenCalendario,
      "ordenCalendario",
    ),
    fechaPlanificada: input.fechaPlanificada as string | null | undefined,
    notasInternas: readOptionalString(input.notasInternas, "notasInternas"),
  };
}

export function parseUpdatePiezaContenidoInput(
  raw: unknown,
): UpdatePiezaContenidoInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new PiezaContenidoValidationError("The request body must be a JSON object.");
  }

  const input = raw as Record<string, unknown>;
  const parsed: UpdatePiezaContenidoInput = {
    ...(input.tituloTrabajo !== undefined
      ? { tituloTrabajo: readRequiredString(input.tituloTrabajo, "tituloTrabajo") }
      : {}),
    ...(input.briefIndicaciones !== undefined
      ? {
          briefIndicaciones: readOptionalEditableString(
            input.briefIndicaciones,
            "briefIndicaciones",
          ),
        }
      : {}),
    ...(input.draft !== undefined
      ? { draft: readOptionalEditableString(input.draft, "draft") }
      : {}),
    ...(input.caption !== undefined
      ? { caption: readOptionalEditableString(input.caption, "caption") }
      : {}),
    ...(input.historias !== undefined
      ? { historias: readOptionalEditableString(input.historias, "historias") }
      : {}),
    ...(input.notasInternas !== undefined
      ? {
          notasInternas: readOptionalEditableString(
            input.notasInternas,
            "notasInternas",
          ),
        }
      : {}),
    ...(input.estado !== undefined
      ? { estado: parseEditableEstado(input.estado, "estado") }
      : {}),
  };

  if (Object.keys(parsed).length === 0) {
    throw new PiezaContenidoValidationError(
      "Provide at least one editable field to update the piece.",
    );
  }

  return parsed;
}

async function assertPeriodoExists(idPeriodo: number) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: { idPeriodo },
    select: { idPeriodo: true },
  });

  if (!periodo) {
    throw new PiezaContenidoValidationError(
      "The selected editorial period does not exist.",
    );
  }
}

async function assertPiezaExists(idPieza: number) {
  const pieza = await prisma.piezaContenido.findUnique({
    where: { idPieza },
    select: { idPieza: true },
  });

  if (!pieza) {
    throw new PiezaContenidoValidationError("The selected content piece does not exist.");
  }
}

export async function listPiezasContenidoByPeriodo(
  filters: ListPiezasContenidoFilters,
): Promise<PiezaContenidoListItem[]> {
  await assertPeriodoExists(filters.idPeriodo);

  const piezas = await prisma.piezaContenido.findMany({
    where: {
      idPeriodo: filters.idPeriodo,
    },
    include: {
      estadoPieza: {
        select: {
          idEstadoPieza: true,
          estado: true,
        },
      },
      tema: {
        select: {
          idTema: true,
          tema: true,
        },
      },
    },
    orderBy: [
      { ordenCalendario: "asc" },
      { fechaPlanificada: "asc" },
      { idPieza: "asc" },
    ],
  });

  return piezas.map((pieza) => toPiezaContenidoListItem(pieza));
}

export async function listPendingPiezasForReview(): Promise<PendingPiezaTaskItem[]> {
  const snapshot = await listPendingReviewSnapshot();
  return snapshot.pendingTasks;
}

export async function listPendingReviewSnapshot(): Promise<PendingReviewSnapshot> {
  const piezas = await listReviewablePiezas();
  const pendingTasks = piezas
    .filter((pieza) => ["draft", "con_cambios"].includes(pieza.estadoPieza.estado))
    .map((pieza) => toPendingPiezaTaskItem(pieza));

  const piecesByPeriodo = new Map<number, PendingPiezaWithRelations[]>();

  for (const pieza of piezas) {
    const current = piecesByPeriodo.get(pieza.periodo.idPeriodo) ?? [];
    current.push(pieza);
    piecesByPeriodo.set(pieza.periodo.idPeriodo, current);
  }

  const periodItems = Array.from(piecesByPeriodo.values())
    .map((piezaGroup) => toPendingReviewPeriodItem(piezaGroup))
    .sort(
      (left, right) =>
        new Date(right.fechaInicio).getTime() - new Date(left.fechaInicio).getTime(),
    );

  return {
    pendingTasks,
    pendingPeriods: periodItems.filter((periodo) => periodo.piezasPendientes > 0),
    completedPeriods: periodItems.filter(
      (periodo) => periodo.piezasPendientes === 0 && periodo.piezasRevisadas > 0,
    ),
  };
}

async function findDraftStateId() {
  const estado = await prisma.estadoPieza.findUnique({
    where: {
      estado: "draft",
    },
    select: {
      idEstadoPieza: true,
    },
  });

  if (!estado) {
    throw new PiezaContenidoValidationError(
      "The base status 'draft' is missing for content creation.",
    );
  }

  return estado.idEstadoPieza;
}

async function findEstadoPiezaId(estado: NonNullable<UpdatePiezaContenidoInput["estado"]>) {
  const row = await prisma.estadoPieza.findUnique({
    where: {
      estado,
    },
    select: {
      idEstadoPieza: true,
    },
  });

  if (!row) {
    throw new PiezaContenidoValidationError(
      `Missing base status '${estado}' for updating content.`,
    );
  }

  return row.idEstadoPieza;
}

async function resolveNextOrder(idPeriodo: number) {
  const result = await prisma.piezaContenido.aggregate({
    where: {
      idPeriodo,
    },
    _max: {
      ordenCalendario: true,
    },
  });

  return (result._max.ordenCalendario ?? 0) + 1;
}

export async function createPiezaContenido(
  input: CreatePiezaContenidoInput,
): Promise<PiezaContenidoListItem> {
  await assertPeriodoExists(input.idPeriodo);
  const draftStateId = await findDraftStateId();
  const nextOrder =
    input.ordenCalendario == null
      ? await resolveNextOrder(input.idPeriodo)
      : input.ordenCalendario;

  const pieza = await prisma.piezaContenido.create({
    data: {
      idPeriodo: input.idPeriodo,
      idEstadoPieza: draftStateId,
      tipoPieza: apiToPrismaTipoPieza[input.tipoPieza],
      tituloTrabajo: input.tituloTrabajo,
      briefIndicaciones: input.briefIndicaciones ?? null,
      draft: input.draft ?? null,
      caption: input.caption ?? null,
      historias: input.historias ?? null,
      ordenCalendario: nextOrder,
      fechaPlanificada: readOptionalDate(
        input.fechaPlanificada,
        "fechaPlanificada",
      ),
      notasInternas: input.notasInternas ?? null,
    },
    include: {
      estadoPieza: {
        select: {
          idEstadoPieza: true,
          estado: true,
        },
      },
      tema: {
        select: {
          idTema: true,
          tema: true,
        },
      },
    },
  });

  return toPiezaContenidoListItem(pieza);
}

export async function updatePiezaContenido(
  idPieza: number,
  input: UpdatePiezaContenidoInput,
): Promise<PendingPiezaTaskItem> {
  await assertPiezaExists(idPieza);

  const idEstadoPieza =
    input.estado === undefined ? undefined : await findEstadoPiezaId(input.estado);

  const pieza = await prisma.piezaContenido.update({
    where: {
      idPieza,
    },
    data: {
      ...(input.tituloTrabajo !== undefined
        ? { tituloTrabajo: input.tituloTrabajo }
        : {}),
      ...(input.briefIndicaciones !== undefined
        ? { briefIndicaciones: input.briefIndicaciones }
        : {}),
      ...(input.draft !== undefined ? { draft: input.draft } : {}),
      ...(input.caption !== undefined ? { caption: input.caption } : {}),
      ...(input.historias !== undefined ? { historias: input.historias } : {}),
      ...(input.notasInternas !== undefined
        ? { notasInternas: input.notasInternas }
        : {}),
      ...(idEstadoPieza !== undefined ? { idEstadoPieza } : {}),
    },
    include: {
      estadoPieza: {
        select: {
          idEstadoPieza: true,
          estado: true,
        },
      },
      periodo: {
        select: {
          idPeriodo: true,
          fechaInicio: true,
          planComercial: {
            select: {
              cliente: {
                select: {
                  idCliente: true,
                  nombre: true,
                },
              },
            },
          },
        },
      },
    },
  });

  return toPendingPiezaTaskItem(pieza);
}
