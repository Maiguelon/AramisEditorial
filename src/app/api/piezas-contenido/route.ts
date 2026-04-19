import { NextResponse } from "next/server";

import {
  listPiezasContenidoByPeriodo,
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
