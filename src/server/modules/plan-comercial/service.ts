import { prisma } from "@/server/shared";

import type {
  CreatePlanComercialInput,
  ListPlanesComercialesFilters,
  PlanComercialListItem,
} from "./types";

type PlanComercialWithCliente = {
  idPlanComercial: number;
  cantidadPosts: number;
  cantidadReels: number;
  incluyePauta: boolean;
  costo: { toString(): string } | null;
  activo: boolean;
  cliente: {
    idCliente: number;
    nombre: string;
  };
};

export class PlanComercialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanComercialValidationError";
  }
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new PlanComercialValidationError(
      `El campo '${fieldName}' debe ser un entero mayor o igual a 0.`,
    );
  }

  return value;
}

function readOptionalBoolean(value: unknown, fieldName: string) {
  if (value == null) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new PlanComercialValidationError(
      `El campo '${fieldName}' debe ser boolean.`,
    );
  }

  return value;
}

function readOptionalCosto(value: unknown) {
  if (value == null) {
    return null;
  }

  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new PlanComercialValidationError(
      "El campo 'costo' debe ser un numero mayor o igual a 0.",
    );
  }

  return value;
}

export function parseCreatePlanComercialInput(
  raw: unknown,
): CreatePlanComercialInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new PlanComercialValidationError("El body debe ser un objeto JSON.");
  }

  const input = raw as Record<string, unknown>;

  return {
    idCliente: readRequiredPositiveInt(input.idCliente, "idCliente"),
    cantidadPosts: readRequiredPositiveInt(
      input.cantidadPosts,
      "cantidadPosts",
    ),
    cantidadReels: readRequiredPositiveInt(
      input.cantidadReels,
      "cantidadReels",
    ),
    incluyePauta: readOptionalBoolean(input.incluyePauta, "incluyePauta"),
    costo: readOptionalCosto(input.costo),
    activo: readOptionalBoolean(input.activo, "activo"),
  };
}

export function parseListPlanesComercialesFilters(
  rawIdCliente: string | null,
): ListPlanesComercialesFilters {
  if (!rawIdCliente) {
    return {};
  }

  const idCliente = Number(rawIdCliente);

  if (!Number.isInteger(idCliente) || idCliente <= 0) {
    throw new PlanComercialValidationError(
      "El query param 'idCliente' debe ser un entero positivo.",
    );
  }

  return { idCliente };
}

function toPlanComercialListItem(
  plan: PlanComercialWithCliente,
): PlanComercialListItem {
  return {
    idPlanComercial: plan.idPlanComercial,
    cantidadPosts: plan.cantidadPosts,
    cantidadReels: plan.cantidadReels,
    incluyePauta: plan.incluyePauta,
    costo: plan.costo ? plan.costo.toString() : null,
    activo: plan.activo,
    cliente: {
      idCliente: plan.cliente.idCliente,
      nombre: plan.cliente.nombre,
    },
  };
}

async function assertClienteExists(idCliente: number) {
  const cliente = await prisma.cliente.findUnique({
    where: { idCliente },
    select: { idCliente: true },
  });

  if (!cliente) {
    throw new PlanComercialValidationError("El cliente indicado no existe.");
  }
}

export async function listPlanesComerciales(
  filters: ListPlanesComercialesFilters = {},
): Promise<PlanComercialListItem[]> {
  const planes = await prisma.planComercial.findMany({
    where: filters.idCliente ? { idCliente: filters.idCliente } : undefined,
    include: {
      cliente: {
        select: {
          idCliente: true,
          nombre: true,
        },
      },
    },
    orderBy: [{ idCliente: "asc" }, { idPlanComercial: "asc" }],
  });

  return planes.map((plan) => toPlanComercialListItem(plan));
}

export async function createPlanComercial(
  input: CreatePlanComercialInput,
): Promise<PlanComercialListItem> {
  await assertClienteExists(input.idCliente);

  const plan = await prisma.$transaction(async (tx) => {
    const nextActivo = input.activo ?? true;

    if (nextActivo) {
      await tx.planComercial.updateMany({
        where: {
          idCliente: input.idCliente,
          activo: true,
        },
        data: {
          activo: false,
        },
      });
    }

    return tx.planComercial.create({
      data: {
        idCliente: input.idCliente,
        cantidadPosts: input.cantidadPosts,
        cantidadReels: input.cantidadReels,
        incluyePauta: input.incluyePauta ?? false,
        costo: input.costo,
        activo: nextActivo,
      },
      include: {
        cliente: {
          select: {
            idCliente: true,
            nombre: true,
          },
        },
      },
    });
  });

  return toPlanComercialListItem(plan);
}
