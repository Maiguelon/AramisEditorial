import { NextResponse } from "next/server";

import {
  createPeriodoEditorial,
  listPeriodosEditoriales,
  parseCreatePeriodoEditorialInput,
  parseListPeriodosEditorialesFilters,
  PeriodoEditorialValidationError,
} from "@/server/modules/periodo-editorial";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const filters = parseListPeriodosEditorialesFilters(
      url.searchParams.get("idPlanComercial"),
      url.searchParams.get("idCliente"),
    );
    const periodos = await listPeriodosEditoriales(filters);

    return NextResponse.json({ data: periodos });
  } catch (error) {
    if (error instanceof PeriodoEditorialValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error listing periodos editoriales", error);

    return NextResponse.json(
      { error: "No se pudieron listar los periodos editoriales." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = parseCreatePeriodoEditorialInput(payload);
    const periodo = await createPeriodoEditorial(input);

    return NextResponse.json({ data: periodo }, { status: 201 });
  } catch (error) {
    if (error instanceof PeriodoEditorialValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating periodo editorial", error);

    return NextResponse.json(
      { error: "No se pudo crear el periodo editorial." },
      { status: 500 },
    );
  }
}
