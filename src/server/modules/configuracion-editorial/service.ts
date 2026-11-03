import { prisma } from "@/server/shared";

import type {
  ConfiguracionEditorialItem,
  UpdateConfiguracionEditorialInput,
} from "./types";

const CONFIG_KEY = "global";

export const DEFAULT_CONFIGURACION_EDITORIAL: UpdateConfiguracionEditorialInput = {
  vozMarcaBase:
    "Voz de agencia boutique: clara, concreta, con criterio editorial y sin sonar a blog generico. Usar voseo cuando el cliente o la audiencia sea de Argentina.",
  reglasSeguridad:
    "No inventar precios, promociones, datos clinicos, claims medicos ni resultados garantizados. En rubros medicos o esteticos, hablar de evaluacion profesional, acompanamiento y criterio.",
  plannerObjetivo:
    "Construir un bloque editorial equilibrado: piezas educativas, prueba social y conversion, priorizando lo que el cliente necesita vender o instalar este periodo.",
  plannerCriterioFormato:
    "Usar carousel cuando la idea necesita varias placas: pasos, comparativa, lista, mito/realidad, proceso, antes/despues o explicacion por etapas. Usar post cuando alcanza una sola placa con una idea directa.",
  plannerCriterioHistorias:
    "Marcar historias solo cuando la pieza tiene potencial narrativo, comercial, prueba social, pregunta frecuente o CTA claro. No generar historias para todo por defecto.",
  writerDraftEstructura:
    "Abrir con hook fuerte, desarrollar una sola idea central y cerrar sin bloque fijo de contacto. Priorizar 5-8 frases, lectura natural y menos de 40 segundos cuando aplique.",
  writerCaptionEstructura:
    "Complementar el draft desde otro angulo: contexto, objecion, emocion o CTA. Mantener 1-2 parrafos breves y sumar bloque de cierre del cliente cuando exista.",
  storyEstructura:
    "Adaptar a 3-5 historias maximo, con una idea por historia, lineas cortas, separadores en espanol y micro-CTA o pregunta simple al final.",
  instruccionesExtraGlobales: null,
  instruccionesExtraPlanner: null,
  instruccionesExtraWriter: null,
  instruccionesExtraStory: null,
};

export class ConfiguracionEditorialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfiguracionEditorialValidationError";
  }
}

function readRecord(value: unknown) {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new ConfiguracionEditorialValidationError(
      "The request body must be a JSON object.",
    );
  }

  return value as Record<string, unknown>;
}

function readRequiredText(
  value: unknown,
  fieldName: keyof UpdateConfiguracionEditorialInput,
) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ConfiguracionEditorialValidationError(
      `The field '${fieldName}' is required.`,
    );
  }

  return value.trim();
}

function readOptionalText(
  value: unknown,
  fieldName: keyof UpdateConfiguracionEditorialInput,
) {
  if (value == null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new ConfiguracionEditorialValidationError(
      `The field '${fieldName}' must be text.`,
    );
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toConfiguracionEditorialItem(config: {
  idConfiguracion: number;
  clave: string;
  vozMarcaBase: string;
  reglasSeguridad: string;
  plannerObjetivo: string;
  plannerCriterioFormato: string;
  plannerCriterioHistorias: string;
  writerDraftEstructura: string;
  writerCaptionEstructura: string;
  storyEstructura: string;
  instruccionesExtraGlobales: string | null;
  instruccionesExtraPlanner: string | null;
  instruccionesExtraWriter: string | null;
  instruccionesExtraStory: string | null;
  updatedAt: Date;
}): ConfiguracionEditorialItem {
  return {
    idConfiguracion: config.idConfiguracion,
    clave: config.clave,
    vozMarcaBase: config.vozMarcaBase,
    reglasSeguridad: config.reglasSeguridad,
    plannerObjetivo: config.plannerObjetivo,
    plannerCriterioFormato: config.plannerCriterioFormato,
    plannerCriterioHistorias: config.plannerCriterioHistorias,
    writerDraftEstructura: config.writerDraftEstructura,
    writerCaptionEstructura: config.writerCaptionEstructura,
    storyEstructura: config.storyEstructura,
    instruccionesExtraGlobales: config.instruccionesExtraGlobales,
    instruccionesExtraPlanner: config.instruccionesExtraPlanner,
    instruccionesExtraWriter: config.instruccionesExtraWriter,
    instruccionesExtraStory: config.instruccionesExtraStory,
    updatedAt: config.updatedAt.toISOString(),
  };
}

export function parseUpdateConfiguracionEditorialInput(
  raw: unknown,
): UpdateConfiguracionEditorialInput {
  const input = readRecord(raw);

  return {
    vozMarcaBase: readRequiredText(input.vozMarcaBase, "vozMarcaBase"),
    reglasSeguridad: readRequiredText(input.reglasSeguridad, "reglasSeguridad"),
    plannerObjetivo: readRequiredText(input.plannerObjetivo, "plannerObjetivo"),
    plannerCriterioFormato: readRequiredText(
      input.plannerCriterioFormato,
      "plannerCriterioFormato",
    ),
    plannerCriterioHistorias: readRequiredText(
      input.plannerCriterioHistorias,
      "plannerCriterioHistorias",
    ),
    writerDraftEstructura: readRequiredText(
      input.writerDraftEstructura,
      "writerDraftEstructura",
    ),
    writerCaptionEstructura: readRequiredText(
      input.writerCaptionEstructura,
      "writerCaptionEstructura",
    ),
    storyEstructura: readRequiredText(input.storyEstructura, "storyEstructura"),
    instruccionesExtraGlobales: readOptionalText(
      input.instruccionesExtraGlobales,
      "instruccionesExtraGlobales",
    ),
    instruccionesExtraPlanner: readOptionalText(
      input.instruccionesExtraPlanner,
      "instruccionesExtraPlanner",
    ),
    instruccionesExtraWriter: readOptionalText(
      input.instruccionesExtraWriter,
      "instruccionesExtraWriter",
    ),
    instruccionesExtraStory: readOptionalText(
      input.instruccionesExtraStory,
      "instruccionesExtraStory",
    ),
  };
}

export async function getConfiguracionEditorial(): Promise<ConfiguracionEditorialItem> {
  const config = await prisma.configuracionEditorial.upsert({
    where: {
      clave: CONFIG_KEY,
    },
    update: {},
    create: {
      clave: CONFIG_KEY,
      ...DEFAULT_CONFIGURACION_EDITORIAL,
    },
  });

  return toConfiguracionEditorialItem(config);
}

export async function updateConfiguracionEditorial(
  input: UpdateConfiguracionEditorialInput,
): Promise<ConfiguracionEditorialItem> {
  const config = await prisma.configuracionEditorial.upsert({
    where: {
      clave: CONFIG_KEY,
    },
    update: input,
    create: {
      clave: CONFIG_KEY,
      ...input,
    },
  });

  return toConfiguracionEditorialItem(config);
}

function optionalInstruction(label: string, value: string | null) {
  return value ? [`- ${label}: ${value}`] : [];
}

export function buildGlobalConfiguracionInstructions(
  config: ConfiguracionEditorialItem,
) {
  return [
    "Configuracion editorial vigente:",
    `- Voz base: ${config.vozMarcaBase}`,
    `- Reglas de seguridad: ${config.reglasSeguridad}`,
    ...optionalInstruction("Extra global", config.instruccionesExtraGlobales),
  ].join("\n");
}

export function buildPlannerConfiguracionInstructions(
  config: ConfiguracionEditorialItem,
) {
  return [
    buildGlobalConfiguracionInstructions(config),
    `- Objetivo Planner: ${config.plannerObjetivo}`,
    `- Criterio de formato: ${config.plannerCriterioFormato}`,
    `- Criterio de historias: ${config.plannerCriterioHistorias}`,
    ...optionalInstruction("Extra Planner", config.instruccionesExtraPlanner),
  ].join("\n");
}

export function buildWriterConfiguracionInstructions(
  config: ConfiguracionEditorialItem,
) {
  return [
    buildGlobalConfiguracionInstructions(config),
    `- Estructura draft: ${config.writerDraftEstructura}`,
    `- Estructura caption: ${config.writerCaptionEstructura}`,
    ...optionalInstruction("Extra Writer", config.instruccionesExtraWriter),
  ].join("\n");
}

export function buildStoryConfiguracionInstructions(
  config: ConfiguracionEditorialItem,
) {
  return [
    buildGlobalConfiguracionInstructions(config),
    `- Estructura historias: ${config.storyEstructura}`,
    ...optionalInstruction("Extra Story Adapter", config.instruccionesExtraStory),
  ].join("\n");
}
