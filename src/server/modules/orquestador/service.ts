import { runPlannerAndPersist, type PlannerMode } from "@/server/modules/planner";
import { prisma } from "@/server/shared";

import type {
  OrquestadorEventType,
  OrquestadorResolvedPlan,
  OrquestadorResult,
  OrquestadorRunInput,
  RunOrquestadorOptions,
} from "./types";

const closedPeriodStates = new Set(["cerrado"]);

export class OrquestadorContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrquestadorContractError";
  }
}

function readRecord(value: unknown, fieldName: string) {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new OrquestadorContractError(`The field '${fieldName}' must be an object.`);
  }

  return value as Record<string, unknown>;
}

function readOptionalNullablePositiveInt(value: unknown, fieldName: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value == null) {
    return null;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new OrquestadorContractError(
      `The field '${fieldName}' must be a positive integer.`,
    );
  }

  return value;
}

function parseEventType(value: unknown, fieldName: string): OrquestadorEventType {
  if (
    value !== "period_started" &&
    value !== "input_created" &&
    value !== "manual_run"
  ) {
    throw new OrquestadorContractError(
      `The field '${fieldName}' must be 'period_started', 'input_created' or 'manual_run'.`,
    );
  }

  return value;
}

export function parseOrquestadorRunInput(raw: unknown): OrquestadorRunInput {
  const input = readRecord(raw, "body");
  const eventType = parseEventType(input.eventType, "eventType");
  const idPeriodo = readOptionalNullablePositiveInt(input.idPeriodo, "idPeriodo");
  const idInput = readOptionalNullablePositiveInt(input.idInput, "idInput");

  if (eventType === "period_started" && idPeriodo == null) {
    throw new OrquestadorContractError(
      "The event 'period_started' requires 'idPeriodo'.",
    );
  }

  if (eventType === "input_created" && idInput == null) {
    throw new OrquestadorContractError(
      "The event 'input_created' requires 'idInput'.",
    );
  }

  if (eventType === "manual_run" && idPeriodo == null && idInput == null) {
    throw new OrquestadorContractError(
      "The event 'manual_run' requires 'idPeriodo' or 'idInput'.",
    );
  }

  return {
    eventType,
    ...(idPeriodo !== undefined ? { idPeriodo } : {}),
    ...(idInput !== undefined ? { idInput } : {}),
  };
}

async function loadPeriodo(idPeriodo: number) {
  const periodo = await prisma.periodoEditorial.findUnique({
    where: {
      idPeriodo,
    },
    include: {
      estadoPeriodo: {
        select: {
          estado: true,
        },
      },
      planComercial: {
        select: {
          idCliente: true,
        },
      },
      piezas: {
        select: {
          idPieza: true,
        },
      },
    },
  });

  if (!periodo) {
    throw new OrquestadorContractError("The selected period does not exist.");
  }

  return periodo;
}

async function loadInputManual(idInput: number) {
  const inputManual = await prisma.inputManual.findUnique({
    where: {
      idInput,
    },
    include: {
      periodo: {
        include: {
          estadoPeriodo: {
            select: {
              estado: true,
            },
          },
          piezas: {
            select: {
              idPieza: true,
            },
          },
        },
      },
    },
  });

  if (!inputManual) {
    throw new OrquestadorContractError("The selected manual input does not exist.");
  }

  return inputManual;
}

async function resolveCurrentPeriodoForCliente(idCliente: number) {
  return prisma.periodoEditorial.findFirst({
    where: {
      planComercial: {
        idCliente,
        activo: true,
      },
      estadoPeriodo: {
        estado: {
          notIn: ["cerrado"],
        },
      },
    },
    include: {
      estadoPeriodo: {
        select: {
          estado: true,
        },
      },
      piezas: {
        select: {
          idPieza: true,
        },
      },
    },
    orderBy: [{ fechaInicio: "desc" }, { idPeriodo: "desc" }],
  });
}

async function resolvePlan(input: OrquestadorRunInput): Promise<OrquestadorResolvedPlan> {
  if (input.eventType === "period_started") {
    return {
      mode: "initial_plan",
      idPeriodo: input.idPeriodo as number,
      idInput: null,
    };
  }

  if (input.eventType === "input_created") {
    const inputManual = await loadInputManual(input.idInput as number);

    if (inputManual.idPeriodo != null) {
      return {
        mode: "replan",
        idPeriodo: inputManual.idPeriodo,
        idInput: inputManual.idInput,
      };
    }

    const periodo = await resolveCurrentPeriodoForCliente(inputManual.idCliente);

    if (!periodo) {
      throw new OrquestadorContractError(
        "No active editorial period was found for this client.",
      );
    }

    return {
      mode: "replan",
      idPeriodo: periodo.idPeriodo,
      idInput: inputManual.idInput,
    };
  }

  if (input.idInput != null) {
    const inputManual = await loadInputManual(input.idInput);

    return {
      mode: "replan",
      idPeriodo:
        input.idPeriodo ??
        inputManual.idPeriodo ??
        (
          await resolveCurrentPeriodoForCliente(inputManual.idCliente)
        )?.idPeriodo ??
        0,
      idInput: inputManual.idInput,
    };
  }

  const periodo = await loadPeriodo(input.idPeriodo as number);

  return {
    mode: periodo.piezas.length === 0 ? "initial_plan" : "replan",
    idPeriodo: periodo.idPeriodo,
    idInput: null,
  };
}

async function shouldSkipResolvedPlan(resolvedPlan: OrquestadorResolvedPlan) {
  const periodo = await loadPeriodo(resolvedPlan.idPeriodo);

  if (closedPeriodStates.has(periodo.estadoPeriodo.estado)) {
    return {
      skip: true,
      reason: "El periodo esta cerrado y Orquestador no debe disparar Planner.",
    };
  }

  if (resolvedPlan.mode === "initial_plan" && periodo.piezas.length > 0) {
    return {
      skip: true,
      reason: "El periodo ya tiene piezas cargadas; se evita una corrida duplicada de initial_plan.",
    };
  }

  if (resolvedPlan.idInput != null) {
    const inputManual = await loadInputManual(resolvedPlan.idInput);

    if (inputManual.aplicado) {
      return {
        skip: true,
        reason: "El input manual ya figura como aplicado; se evita una corrida duplicada.",
      };
    }
  }

  return {
    skip: false,
    reason: "Se ejecuta Planner segun las reglas de Orquestador.",
  };
}

export async function runOrquestador(
  rawInput: OrquestadorRunInput,
  options: RunOrquestadorOptions = {},
): Promise<OrquestadorResult> {
  const input = parseOrquestadorRunInput(rawInput);
  const resolvedPlan = await resolvePlan(input);

  if (resolvedPlan.idPeriodo <= 0) {
    throw new OrquestadorContractError(
      "Could not find a valid period for this run.",
    );
  }

  const skipDecision = await shouldSkipResolvedPlan(resolvedPlan);

  if (skipDecision.skip) {
    return {
      skipped: true,
      reason: skipDecision.reason,
      resolvedPlan,
      plannerExecution: null,
    };
  }

  const plannerExecution = await runPlannerAndPersist(
    {
      mode: resolvedPlan.mode as PlannerMode,
      idPeriodo: resolvedPlan.idPeriodo,
      ...(resolvedPlan.idInput != null ? { idInput: resolvedPlan.idInput } : {}),
    },
    {
      provider: options.plannerProvider,
    },
  );

  return {
    skipped: false,
    reason: skipDecision.reason,
    resolvedPlan,
    plannerExecution,
  };
}
