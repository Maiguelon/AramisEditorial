import { NextResponse } from "next/server";

import {
  applyPlannerResult,
  PlannerContractError,
  PlannerExecutionError,
  parsePlannerResult,
  parsePlannerRunInput,
} from "@/server/modules/planner";

function parseApplyPayload(raw: unknown) {
  if (typeof raw !== "object" || raw == null || Array.isArray(raw)) {
    throw new PlannerContractError("El body debe ser un objeto JSON.");
  }

  const payload = raw as Record<string, unknown>;

  if (!("input" in payload) || !("result" in payload)) {
    throw new PlannerContractError("Debes enviar 'input' y 'result'.");
  }

  return {
    input: parsePlannerRunInput(payload.input),
    result: parsePlannerResult(payload.result),
  };
}

export async function POST(request: Request) {
  try {
    const rawPayload = await request.json();
    const payload = parseApplyPayload(rawPayload);
    const result = await applyPlannerResult(payload.input, payload.result);

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    if (
      error instanceof PlannerContractError ||
      error instanceof PlannerExecutionError
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error applying planner proposal", error);

    return NextResponse.json(
      { error: "No se pudo aplicar la propuesta del Planner." },
      { status: 500 },
    );
  }
}
