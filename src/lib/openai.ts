import OpenAI from "openai";

declare global {
  var __openai__: OpenAI | undefined;
}

export class OpenAIConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAIConfigurationError";
  }
}

type OpenAIErrorShape = {
  status?: number;
  code?: string | null;
  message?: string;
};

function readOpenAIApiKey() {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey || apiKey.trim().length === 0) {
    throw new OpenAIConfigurationError("OPENAI_API_KEY no esta definida.");
  }

  return apiKey;
}

export function isOpenAIConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function getOpenAIClient() {
  const apiKey = readOpenAIApiKey();

  if (!globalThis.__openai__) {
    globalThis.__openai__ = new OpenAI({ apiKey });
  }

  return globalThis.__openai__;
}

export function normalizeOpenAIError(
  error: unknown,
  roleLabel: string,
) {
  const openAIError =
    typeof error === "object" && error != null
      ? (error as OpenAIErrorShape)
      : null;
  const status = openAIError?.status;
  const code = openAIError?.code?.toLowerCase() ?? null;
  const rawMessage = openAIError?.message?.trim();

  if (status === 429 || code === "insufficient_quota") {
    return `${roleLabel}: OpenAI no pudo responder por cuota o limite de billing (429 / insufficient_quota). Usa provider='stub' mientras se destraba la cuenta.`;
  }

  if (status === 401) {
    return `${roleLabel}: OpenAI rechazo la autenticacion. Revisar OPENAI_API_KEY.`;
  }

  if (status === 403) {
    return `${roleLabel}: OpenAI rechazo el acceso del proyecto o la organizacion. Revisar permisos y billing.`;
  }

  if (status === 400 && rawMessage) {
    return `${roleLabel}: OpenAI rechazo la solicitud. ${rawMessage}`;
  }

  if (rawMessage) {
    return `${roleLabel}: ${rawMessage}`;
  }

  return `${roleLabel}: fallo la llamada al proveedor OpenAI.`;
}
