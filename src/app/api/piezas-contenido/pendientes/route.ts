import { NextResponse } from "next/server";

import {
  listPendingReviewSnapshot,
  PiezaContenidoValidationError,
} from "@/server/modules/pieza-contenido";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await listPendingReviewSnapshot();
    return NextResponse.json({ data: snapshot });
  } catch (error) {
    if (error instanceof PiezaContenidoValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error listing pending piezas", error);

    return NextResponse.json(
      { error: "No se pudieron listar las tareas pendientes." },
      { status: 500 },
    );
  }
}
