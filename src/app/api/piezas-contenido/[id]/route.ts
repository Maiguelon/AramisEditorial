import { NextResponse } from "next/server";

import {
  parseUpdatePiezaContenidoInput,
  PiezaContenidoValidationError,
  updatePiezaContenido,
} from "@/server/modules/pieza-contenido";

function parsePiezaId(rawId: string) {
  const idPieza = Number(rawId);

  if (!Number.isInteger(idPieza) || idPieza <= 0) {
    throw new PiezaContenidoValidationError("El id de pieza debe ser un entero positivo.");
  }

  return idPieza;
}

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const payload = await request.json();
    const input = parseUpdatePiezaContenidoInput(payload);
    const pieza = await updatePiezaContenido(parsePiezaId(id), input);

    return NextResponse.json({ data: pieza }, { status: 200 });
  } catch (error) {
    if (error instanceof PiezaContenidoValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error updating pieza de contenido", error);

    return NextResponse.json(
      { error: "No se pudo actualizar la pieza de contenido." },
      { status: 500 },
    );
  }
}
