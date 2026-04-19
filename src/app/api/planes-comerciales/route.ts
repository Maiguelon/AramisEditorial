import { NextResponse } from "next/server";

import {
  createPlanComercial,
  listPlanesComerciales,
  parseCreatePlanComercialInput,
  parseListPlanesComercialesFilters,
  PlanComercialValidationError,
} from "@/server/modules/plan-comercial";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const filters = parseListPlanesComercialesFilters(
      url.searchParams.get("idCliente"),
    );
    const planes = await listPlanesComerciales(filters);

    return NextResponse.json({ data: planes });
  } catch (error) {
    if (error instanceof PlanComercialValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error listing planes comerciales", error);

    return NextResponse.json(
      { error: "No se pudieron listar los planes comerciales." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = parseCreatePlanComercialInput(payload);
    const plan = await createPlanComercial(input);

    return NextResponse.json({ data: plan }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanComercialValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating plan comercial", error);

    return NextResponse.json(
      { error: "No se pudo crear el plan comercial." },
      { status: 500 },
    );
  }
}
