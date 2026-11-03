import { prisma } from "@/server/shared";

import type {
  ClienteListItem,
  CreateClienteInput,
  LineamientoClienteInput,
} from "./types";

type ClienteWithRelations = {
  idCliente: number;
  nombre: string;
  activo: boolean;
  notasGenerales: string | null;
  notasEstrategicas: string | null;
  especificacionesContenido: string | null;
  bloqueCierreCaption: string | null;
  datosContacto: string | null;
  rubro: {
    idRubro: number;
    rubro: string;
  };
  lineamiento: {
    idLineamiento: number;
    tono: string;
    temas: string;
    audiencia: string;
    aEvitar: string | null;
  } | null;
};

export class ClienteValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClienteValidationError";
  }
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ClienteValidationError(`The field '${fieldName}' is required.`);
  }

  return value.trim();
}

function readOptionalString(value: unknown) {
  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new ClienteValidationError("An optional field must be text.");
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalBoolean(value: unknown) {
  if (value == null) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new ClienteValidationError("The field 'activo' must be a boolean.");
  }

  return value;
}

function normalizeCatalogLabel(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

async function resolveRubroId(rubro: string) {
  const normalizedRubro = normalizeCatalogLabel(rubro);
  const existingRubro = await prisma.rubro.findFirst({
    where: {
      rubro: {
        equals: normalizedRubro,
        mode: "insensitive",
      },
    },
    select: {
      idRubro: true,
    },
  });

  if (existingRubro) {
    return existingRubro.idRubro;
  }

  const createdRubro = await prisma.rubro.create({
    data: {
      rubro: normalizedRubro,
    },
    select: {
      idRubro: true,
    },
  });

  return createdRubro.idRubro;
}

function parseLineamiento(raw: unknown): LineamientoClienteInput | undefined {
  if (raw == null) {
    return undefined;
  }

  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new ClienteValidationError("The field 'lineamiento' must be an object.");
  }

  const lineamiento = raw as Record<string, unknown>;

  return {
    tono: readRequiredString(lineamiento.tono, "lineamiento.tono"),
    temas: readRequiredString(lineamiento.temas, "lineamiento.temas"),
    audiencia: readRequiredString(lineamiento.audiencia, "lineamiento.audiencia"),
    aEvitar: readOptionalString(lineamiento.aEvitar),
  };
}

export function parseCreateClienteInput(raw: unknown): CreateClienteInput {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new ClienteValidationError("The request body must be a JSON object.");
  }

  const input = raw as Record<string, unknown>;

  return {
    nombre: readRequiredString(input.nombre, "nombre"),
    rubro: normalizeCatalogLabel(readRequiredString(input.rubro, "rubro")),
    notasGenerales: readOptionalString(input.notasGenerales),
    notasEstrategicas: readOptionalString(input.notasEstrategicas),
    especificacionesContenido: readOptionalString(input.especificacionesContenido),
    bloqueCierreCaption: readOptionalString(input.bloqueCierreCaption),
    datosContacto: readOptionalString(input.datosContacto),
    activo: readOptionalBoolean(input.activo),
    lineamiento: parseLineamiento(input.lineamiento),
  };
}

function toClienteListItem(cliente: ClienteWithRelations): ClienteListItem {
  return {
    idCliente: cliente.idCliente,
    nombre: cliente.nombre,
    activo: cliente.activo,
    notasGenerales: cliente.notasGenerales,
    notasEstrategicas: cliente.notasEstrategicas,
    especificacionesContenido: cliente.especificacionesContenido,
    bloqueCierreCaption: cliente.bloqueCierreCaption,
    datosContacto: cliente.datosContacto,
    rubro: {
      idRubro: cliente.rubro.idRubro,
      rubro: cliente.rubro.rubro,
    },
    lineamiento: cliente.lineamiento
      ? {
          idLineamiento: cliente.lineamiento.idLineamiento,
          tono: cliente.lineamiento.tono,
          temas: cliente.lineamiento.temas,
          audiencia: cliente.lineamiento.audiencia,
          aEvitar: cliente.lineamiento.aEvitar,
        }
      : null,
  };
}

async function findClienteById(idCliente: number) {
  const cliente = await prisma.cliente.findUnique({
    where: { idCliente },
    include: {
      rubro: true,
      lineamiento: true,
    },
  });

  if (!cliente) {
    throw new ClienteValidationError("The selected client does not exist.");
  }

  return cliente;
}

export async function listClientes(): Promise<ClienteListItem[]> {
  const clientes = await prisma.cliente.findMany({
    include: {
      rubro: true,
      lineamiento: true,
    },
    orderBy: {
      nombre: "asc",
    },
  });

  return clientes.map((cliente) => toClienteListItem(cliente));
}

export async function getClienteById(idCliente: number): Promise<ClienteListItem> {
  const cliente = await findClienteById(idCliente);
  return toClienteListItem(cliente);
}

export async function createCliente(input: CreateClienteInput): Promise<ClienteListItem> {
  const idRubro = await resolveRubroId(input.rubro);
  const cliente = await prisma.cliente.create({
    data: {
      nombre: input.nombre,
      idRubro,
      activo: input.activo ?? true,
      notasGenerales: input.notasGenerales,
      notasEstrategicas: input.notasEstrategicas,
      especificacionesContenido: input.especificacionesContenido,
      bloqueCierreCaption: input.bloqueCierreCaption,
      datosContacto: input.datosContacto,
      ...(input.lineamiento
        ? {
            lineamiento: {
              create: {
                tono: input.lineamiento.tono,
                temas: input.lineamiento.temas,
                audiencia: input.lineamiento.audiencia,
                aEvitar: input.lineamiento.aEvitar,
              },
            },
          }
        : {}),
    },
    include: {
      rubro: true,
      lineamiento: true,
    },
  });

  return toClienteListItem(cliente);
}

export async function updateCliente(
  idCliente: number,
  input: CreateClienteInput,
): Promise<ClienteListItem> {
  await findClienteById(idCliente);
  const idRubro = await resolveRubroId(input.rubro);

  const cliente = await prisma.cliente.update({
    where: {
      idCliente,
    },
    data: {
      nombre: input.nombre,
      idRubro,
      activo: input.activo ?? true,
      notasGenerales: input.notasGenerales,
      notasEstrategicas: input.notasEstrategicas,
      especificacionesContenido: input.especificacionesContenido,
      bloqueCierreCaption: input.bloqueCierreCaption,
      datosContacto: input.datosContacto,
      ...(input.lineamiento
        ? {
            lineamiento: {
              upsert: {
                update: {
                  tono: input.lineamiento.tono,
                  temas: input.lineamiento.temas,
                  audiencia: input.lineamiento.audiencia,
                  aEvitar: input.lineamiento.aEvitar,
                },
                create: {
                  tono: input.lineamiento.tono,
                  temas: input.lineamiento.temas,
                  audiencia: input.lineamiento.audiencia,
                  aEvitar: input.lineamiento.aEvitar,
                },
              },
            },
          }
        : {}),
    },
    include: {
      rubro: true,
      lineamiento: true,
    },
  });

  return toClienteListItem(cliente);
}
