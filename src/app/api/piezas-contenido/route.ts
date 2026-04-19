import { NextResponse } from "next/server";

import {
  createPiezaContenido,
  listPiezasContenidoByPeriodo,
  parseCreatePiezaContenidoInput,
  parseListPiezasContenidoFilters,
  PiezaContenidoValidationError,
} from "@/server/modules/pieza-contenido";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const filters = parseListPiezasContenidoFilters(
      url.searchParams.get("idPeriodo"),
    );
    const piezas = await listPiezasContenidoByPeriodo(filters);

    return NextResponse.json({ data: piezas });
  } catch (error) {
    if (error instanceof PiezaContenidoValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error listing piezas de contenido", error);

    return NextResponse.json(
      { error: "No se pudieron listar las piezas de contenido." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = parseCreatePiezaContenidoInput(payload);
    const pieza = await createPiezaContenido(input);

    return NextResponse.json({ data: pieza }, { status: 201 });
  } catch (error) {
    if (error instanceof PiezaContenidoValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating pieza de contenido", error);

    return NextResponse.json(
      { error: "No se pudo crear la pieza de contenido." },
      { status: 500 },
    );
  }
}
