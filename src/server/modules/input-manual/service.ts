import { TipoInput as PrismaTipoInput } from "@/generated/prisma/client";
import { prisma } from "@/server/shared";

import type {
  CreateInputManualInput,
  InputManualListItem,
  InputManualTipo,
  ListInputsManualesFilters,
} from "./types";

type InputManualWithRelations = {
  idInput: number;
  tipoInput: PrismaTipoInput;
  detalle: string;
  origen: string;
  fechaInput: Date;
  aplicado: boolean;
  cliente: {
    idCliente: number;
    nombre: string;
  };
  periodo: {
    idPeriodo: number;
    fechaInicio: Date;
  } | null;
};

const apiToPrismaTipoInput: Record<InputManualTipo, PrismaTipoInput> = {
  agregar: PrismaTipoInput.AGREGAR,
  modificar: PrismaTipoInput.MODIFICAR,
  reemplazar: PrismaTipoInput.REEMPLAZAR,
  bloquear: PrismaTipoInput.BLOQUEAR,
};

const prismaToApiTipoInput: Record<PrismaTipoInput, InputManualTipo> = {
  [PrismaTipoInput.AGREGAR]: "agregar",
  [PrismaTipoInput.MODIFICAR]: "modificar",
  [PrismaTipoInput.REEMPLAZAR]: "reemplazar",
  [PrismaTipoInput.BLOQUEAR]: "bloquear",
};

export class InputManualValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputManualValidationError";
  }
}

function readRequiredPositiveInt(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new InputManualValidationError(
      `The field '${fieldName}' must be a positive integer.`,
    );
  }

  return value;
}

function readOptionalPositiveInt(value: unknown, fieldName: string) {
  if (value == null) {
    return null;
  }

  return readRequiredPositiveInt(value, fieldName);
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new InputManualValidationError(`The field '${fieldName}' is required.`);
  }

  return value.trim();
}

function readOptionalBoolean(value: unknown, fieldName: string) {
  if (value == null) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new InputManualValidationError(
      `The field '${fieldName}' must be a boolean.`,
    );
  }

  return value;
}

function parseDateString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new InputManualValidationError(
      `The field '${fieldName}' is required and must be an ISO date.`,
    );
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new InputManualValidationError(
      `The field '${fieldName}' must be a valid date.`,
    );
  }

  return parsed;
}

function normalizeDateOnly(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function parseTipoInput(value: unknown): InputManualTipo {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new InputManualValidationError("The field 'tipoInput' is required.");
  }

  const normalized = value.trim().toLowerCase();

  if (
    normalized !== "agregar" &&
    normalized !== "modificar" &&
    normalized !== "reemplazar" &&
    normalized !== "bloquear"
  ) {
    throw new InputManualValidationError(
      "The field 'tipoInput' must be one of: agregar, modificar, reemplazar, bloquear.",
    );
  }

  return normalized;
}

function parseBooleanQueryParam(
  value: string | null,
  fieldName: string,
): boolean | undefined {
  if (value == null) {
    return undefined;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  throw new InputManualValidationError(
    `The query parameter '${fieldName}' must be 'true' or 'false'.`,
  );
}

function toInputManualListItem(
  inputManual: InputManualWithRelations,
): InputManualListItem {
  return {
    idInput: inputManual.idInput,
    tipoInput: prismaToApiTipoInput[inputManual.tipoInput],
    detalle: inputManual.detalle,
    origen: inputManual.origen,
    fechaInput: inputManual.fechaInput.toISOString(),
    aplicado: inputManual.aplicado,
    cliente: {
      idCliente: inputManual.cliente.idCliente,
      nombre: inputManual.cliente.nombre,
    },
    periodo: inputManual.periodo
      ? {
          idPeriodo: inputManual.periodo.idPeriodo,
          fechaInicio: inputManual.periodo.fechaInicio.toISOString(),
        }
      : null,
  };
}

export function parseCreateInputManualInput(raw: unknown): CreateInputManualInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new InputManualValidationError("The request body must be a JSON object.");
  }

  const input = raw as Record<string, unknown>;

  return {
    idCliente: readRequiredPositiveInt(input.idCliente, "idCliente"),
    idPeriodo: readOptionalPositiveInt(input.idPeriodo, "idPeriodo"),
    tipoInput: parseTipoInput(input.tipoInput),
    detalle: readRequiredString(input.detalle, "detalle"),
    origen: readRequiredString(input.origen, "origen"),
    fechaInput:
      typeof input.fechaInput === "string" ? input.fechaInput : "",
    aplicado: readOptionalBoolean(input.aplicado, "aplicado"),
  };
}

export function parseListInputsManualesFilters(
  rawIdCliente: string | null,
  rawIdPeriodo: string | null,
  rawAplicado: string | null,
): ListInputsManualesFilters {
  const filters: ListInputsManualesFilters = {};

  if (rawIdCliente) {
    const idCliente = Number(rawIdCliente);

    if (!Number.isInteger(idCliente) || idCliente <= 0) {
      throw new InputManualValidationError(
        "The query parameter 'idCliente' must be a positive integer.",
      );
    }

    filters.idCliente = idCliente;
  }

  if (rawIdPeriodo) {
    const idPeriodo = Number(rawIdPeriodo);

    if (!Number.isInteger(idPeriodo) || idPeriodo <= 0) {
      throw new InputManualValidationError(
        "The query parameter 'idPeriodo' must be a positive integer.",
      );
    }

    filters.idPeriodo = idPeriodo;
  }

  const aplicado = parseBooleanQueryParam(rawAplicado, "aplicado");

  if (aplicado != null) {
    filters.aplicado = aplicado;
  }

  return filters;
}

async function assertClienteExists(idCliente: number) {
  const cliente = await prisma.cliente.findUnique({
    where: { idCliente },
    select: { idCliente: true },
  });

  if (!cliente) {
    throw new InputManualValidationError("The selected client does not exist.");
  }
}

async function assertPeriodoBelongsToCliente(
  idPeriodo: number,
  idCliente: number,
) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: { idPeriodo },
    select: {
      idPeriodo: true,
      planComercial: {
        select: {
          cliente: {
            select: {
              idCliente: true,
            },
          },
        },
      },
    },
  });

  if (!periodo) {
    throw new InputManualValidationError("The selected editorial period does not exist.");
  }

  if (periodo.planComercial.cliente.idCliente !== idCliente) {
    throw new InputManualValidationError(
      "The selected editorial period does not belong to this client.",
    );
  }
}

export async function listInputsManuales(
  filters: ListInputsManualesFilters = {},
): Promise<InputManualListItem[]> {
  const inputs = await prisma.inputManual.findMany({
    where: {
      ...(filters.idCliente ? { idCliente: filters.idCliente } : {}),
      ...(filters.idPeriodo ? { idPeriodo: filters.idPeriodo } : {}),
      ...(filters.aplicado != null ? { aplicado: filters.aplicado } : {}),
    },
    include: {
      cliente: {
        select: {
          idCliente: true,
          nombre: true,
        },
      },
      periodo: {
        select: {
          idPeriodo: true,
          fechaInicio: true,
        },
      },
    },
    orderBy: [{ fechaInput: "desc" }, { idInput: "desc" }],
  });

  return inputs.map((inputManual) => toInputManualListItem(inputManual));
}

export async function createInputManual(
  input: CreateInputManualInput,
): Promise<InputManualListItem> {
  const fechaInput = normalizeDateOnly(
    parseDateString(input.fechaInput, "fechaInput"),
  );

  await assertClienteExists(input.idCliente);

  if (input.idPeriodo) {
    await assertPeriodoBelongsToCliente(input.idPeriodo, input.idCliente);
  }

  const inputManual = await prisma.inputManual.create({
    data: {
      idCliente: input.idCliente,
      idPeriodo: input.idPeriodo ?? null,
      tipoInput: apiToPrismaTipoInput[input.tipoInput],
      detalle: input.detalle,
      origen: input.origen,
      fechaInput,
      aplicado: input.aplicado ?? false,
    },
    include: {
      cliente: {
        select: {
          idCliente: true,
          nombre: true,
        },
      },
      periodo: {
        select: {
          idPeriodo: true,
          fechaInicio: true,
        },
      },
    },
  });

  return toInputManualListItem(inputManual);
}
