import { TipoPieza as PrismaTipoPieza } from "@/generated/prisma/client";
import { prisma } from "@/server/shared";

import type {
  ListPiezasContenidoFilters,
  PiezaContenidoListItem,
  PiezaContenidoTipo,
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

const prismaToApiTipoPieza: Record<PrismaTipoPieza, PiezaContenidoTipo> = {
  [PrismaTipoPieza.POST]: "post",
  [PrismaTipoPieza.REEL]: "reel",
  [PrismaTipoPieza.STORY]: "story",
  [PrismaTipoPieza.CAROUSEL]: "carousel",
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

export function parseListPiezasContenidoFilters(
  rawIdPeriodo: string | null,
): ListPiezasContenidoFilters {
  if (!rawIdPeriodo) {
    throw new PiezaContenidoValidationError(
      "El query param 'idPeriodo' es obligatorio.",
    );
  }

  const idPeriodo = Number(rawIdPeriodo);

  if (!Number.isInteger(idPeriodo) || idPeriodo <= 0) {
    throw new PiezaContenidoValidationError(
      "El query param 'idPeriodo' debe ser un entero positivo.",
    );
  }

  return { idPeriodo };
}

async function assertPeriodoExists(idPeriodo: number) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: { idPeriodo },
    select: { idPeriodo: true },
  });

  if (!periodo) {
    throw new PiezaContenidoValidationError(
      "El periodo editorial indicado no existe.",
    );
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
