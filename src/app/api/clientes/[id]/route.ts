import { NextResponse } from "next/server";

import {
  ClienteValidationError,
  getClienteById,
  parseCreateClienteInput,
  updateCliente,
} from "@/server/modules/cliente";

function parseClienteId(rawId: string) {
  const idCliente = Number(rawId);

  if (!Number.isInteger(idCliente) || idCliente <= 0) {
    throw new ClienteValidationError("El id de cliente debe ser un entero positivo.");
  }

  return idCliente;
}

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const cliente = await getClienteById(parseClienteId(id));
    return NextResponse.json({ data: cliente });
  } catch (error) {
    if (error instanceof ClienteValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error getting cliente", error);

    return NextResponse.json(
      { error: "No se pudo obtener el cliente." },
      { status: 500 },
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const payload = await request.json();
    const input = parseCreateClienteInput(payload);
    const cliente = await updateCliente(parseClienteId(id), input);

    return NextResponse.json({ data: cliente }, { status: 200 });
  } catch (error) {
    if (error instanceof ClienteValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error updating cliente", error);

    return NextResponse.json(
      { error: "No se pudo actualizar el cliente." },
      { status: 500 },
    );
  }
}
