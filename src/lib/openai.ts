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
