import { prisma } from "@/server/shared";

import type {
  CreatePeriodoEditorialInput,
  ListPeriodosEditorialesFilters,
  PeriodoEditorialListItem,
} from "./types";

type PeriodoWithRelations = {
  idPeriodo: number;
  fechaInicio: Date;
  observaciones: string | null;
  fechaGeneracion: Date | null;
  estadoPeriodo: {
    idEstadoPeriodo: number;
    estado: string;
  };
  planComercial: {
    idPlanComercial: number;
    cantidadPosts: number;
    cantidadReels: number;
    incluyePauta: boolean;
    activo: boolean;
    cliente: {
      idCliente: number;
      nombre: string;
    };
  };
};

export class PeriodoEditorialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PeriodoEditorialValidationError";
  }
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new PeriodoEditorialValidationError(
      `El campo '${fieldName}' debe ser un entero positivo.`,
    );
  }

  return value;
}

function readOptionalString(value: unknown, fieldName: string) {
  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new PeriodoEditorialValidationError(
      `El campo '${fieldName}' debe ser texto.`,
    );
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseDateString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PeriodoEditorialValidationError(
      `El campo '${fieldName}' es obligatorio y debe ser una fecha ISO.`,
    );
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new PeriodoEditorialValidationError(
      `El campo '${fieldName}' debe ser una fecha valida.`,
    );
  }

  return parsed;
}

function parseOptionalDateString(value: unknown, fieldName: string) {
  if (value == null || value === "") {
    return null;
  }

  return parseDateString(value, fieldName);
}

function normalizeDateOnly(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function toPeriodoEditorialListItem(
  periodo: PeriodoWithRelations,
): PeriodoEditorialListItem {
  return {
    idPeriodo: periodo.idPeriodo,
    fechaInicio: periodo.fechaInicio.toISOString(),
    observaciones: periodo.observaciones,
    fechaGeneracion: periodo.fechaGeneracion
      ? periodo.fechaGeneracion.toISOString()
      : null,
    estado: {
      idEstadoPeriodo: periodo.estadoPeriodo.idEstadoPeriodo,
      estado: periodo.estadoPeriodo.estado,
    },
    planComercial: {
      idPlanComercial: periodo.planComercial.idPlanComercial,
      cantidadPosts: periodo.planComercial.cantidadPosts,
      cantidadReels: periodo.planComercial.cantidadReels,
      incluyePauta: periodo.planComercial.incluyePauta,
      activo: periodo.planComercial.activo,
      cliente: {
        idCliente: periodo.planComercial.cliente.idCliente,
        nombre: periodo.planComercial.cliente.nombre,
      },
    },
  };
}

export function parseCreatePeriodoEditorialInput(
  raw: unknown,
): CreatePeriodoEditorialInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new PeriodoEditorialValidationError(
      "El body debe ser un objeto JSON.",
    );
  }

  const input = raw as Record<string, unknown>;

  return {
    idPlanComercial: readRequiredPositiveInt(
      input.idPlanComercial,
      "idPlanComercial",
    ),
    fechaInicio:
      typeof input.fechaInicio === "string" ? input.fechaInicio : "",
    estado:
      typeof input.estado === "string" && input.estado.trim().length > 0
        ? input.estado.trim()
        : "borrador",
    observaciones: readOptionalString(input.observaciones, "observaciones"),
    fechaGeneracion:
      typeof input.fechaGeneracion === "string" ? input.fechaGeneracion : null,
  };
}

export function parseListPeriodosEditorialesFilters(
  rawIdPlanComercial: string | null,
  rawIdCliente: string | null,
): ListPeriodosEditorialesFilters {
  const filters: ListPeriodosEditorialesFilters = {};

  if (rawIdPlanComercial) {
    const idPlanComercial = Number(rawIdPlanComercial);

    if (!Number.isInteger(idPlanComercial) || idPlanComercial <= 0) {
      throw new PeriodoEditorialValidationError(
        "El query param 'idPlanComercial' debe ser un entero positivo.",
      );
    }

    filters.idPlanComercial = idPlanComercial;
  }

  if (rawIdCliente) {
    const idCliente = Number(rawIdCliente);

    if (!Number.isInteger(idCliente) || idCliente <= 0) {
      throw new PeriodoEditorialValidationError(
        "El query param 'idCliente' debe ser un entero positivo.",
      );
    }

    filters.idCliente = idCliente;
  }

  return filters;
}

async function assertPlanComercialExists(idPlanComercial: number) {
  const plan = await prisma.planComercial.findUnique({
    where: { idPlanComercial },
    select: { idPlanComercial: true },
  });

  if (!plan) {
    throw new PeriodoEditorialValidationError(
      "El plan comercial indicado no existe.",
    );
  }
}

async function findEstadoPeriodoByNombre(estado: string) {
  const estadoPeriodo = await prisma.estadoPeriodo.findUnique({
    where: { estado },
  });

  if (!estadoPeriodo) {
    throw new PeriodoEditorialValidationError(
      `El estado de periodo '${estado}' no existe.`,
    );
  }

  return estadoPeriodo;
}

async function assertPeriodoDoesNotExist(
  idPlanComercial: number,
  fechaInicio: Date,
) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: {
      idPlanComercial_fechaInicio: {
        idPlanComercial,
        fechaInicio,
      },
    },
    select: { idPeriodo: true },
  });

  if (periodo) {
    throw new PeriodoEditorialValidationError(
      "Ya existe un periodo editorial para ese plan comercial y esa fecha de inicio.",
    );
  }
}

export async function listPeriodosEditoriales(
  filters: ListPeriodosEditorialesFilters = {},
): Promise<PeriodoEditorialListItem[]> {
  const periodos = await prisma.periodoEditorial.findMany({
    where: {
      ...(filters.idPlanComercial
        ? { idPlanComercial: filters.idPlanComercial }
        : {}),
      ...(filters.idCliente
        ? {
            planComercial: {
              idCliente: filters.idCliente,
            },
          }
        : {}),
    },
    include: {
      estadoPeriodo: true,
      planComercial: {
        include: {
          cliente: {
            select: {
              idCliente: true,
              nombre: true,
            },
          },
        },
      },
    },
    orderBy: [{ fechaInicio: "desc" }, { idPeriodo: "desc" }],
  });

  return periodos.map((periodo) => toPeriodoEditorialListItem(periodo));
}

export async function createPeriodoEditorial(
  input: CreatePeriodoEditorialInput,
): Promise<PeriodoEditorialListItem> {
  const fechaInicio = normalizeDateOnly(
    parseDateString(input.fechaInicio, "fechaInicio"),
  );
  const fechaGeneracion = parseOptionalDateString(
    input.fechaGeneracion,
    "fechaGeneracion",
  );

  await assertPlanComercialExists(input.idPlanComercial);
  const estadoPeriodo = await findEstadoPeriodoByNombre(input.estado ?? "borrador");
  await assertPeriodoDoesNotExist(input.idPlanComercial, fechaInicio);

  const periodo = await prisma.periodoEditorial.create({
    data: {
      idPlanComercial: input.idPlanComercial,
      fechaInicio,
      idEstadoPeriodo: estadoPeriodo.idEstadoPeriodo,
      observaciones: input.observaciones,
      fechaGeneracion,
    },
    include: {
      estadoPeriodo: true,
      planComercial: {
        include: {
          cliente: {
            select: {
              idCliente: true,
              nombre: true,
            },
          },
        },
      },
    },
  });

  return toPeriodoEditorialListItem(periodo);
}
