import { NextResponse } from "next/server";

import {
  runOrquestador,
  OrquestadorContractError,
} from "@/server/modules/orquestador";
import { PlannerProviderError } from "@/server/modules/planner";

function parsePlannerProvider(value: unknown) {
  if (value == null) {
    return undefined;
  }

  if (value === "stub" || value === "openai") {
    return value;
  }

  throw new OrquestadorContractError(
    "El campo 'plannerProvider' debe ser 'stub' o 'openai'.",
  );
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const plannerProvider =
      typeof payload === "object" && payload != null && !Array.isArray(payload)
        ? parsePlannerProvider(
            (payload as Record<string, unknown>).plannerProvider,
          )
        : undefined;

    const result = await runOrquestador(payload, { plannerProvider });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    if (error instanceof OrquestadorContractError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof PlannerProviderError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }

    console.error("Error running orquestador", error);

    return NextResponse.json(
      { error: "No se pudo ejecutar Orquestador." },
      { status: 500 },
    );
  }
}
