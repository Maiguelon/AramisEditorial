import { NextResponse } from "next/server";

import {
  runStoryAdapter,
  runStoryAdapterAndPersist,
  StoryAdapterContractError,
  StoryAdapterProviderError,
} from "@/server/modules/story-adapter";

function parseProvider(value: unknown) {
  if (value == null) {
    return undefined;
  }

  if (value === "stub" || value === "openai") {
    return value;
  }

  throw new StoryAdapterContractError(
    "El campo 'provider' debe ser 'stub' o 'openai'.",
  );
}

function parsePersist(value: unknown) {
  if (value == null) {
    return true;
  }

  if (typeof value === "boolean") {
    return value;
  }

  throw new StoryAdapterContractError("El campo 'persist' debe ser boolean.");
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const provider =
      typeof payload === "object" && payload != null && !Array.isArray(payload)
        ? parseProvider((payload as Record<string, unknown>).provider)
        : undefined;
    const persist =
      typeof payload === "object" && payload != null && !Array.isArray(payload)
        ? parsePersist((payload as Record<string, unknown>).persist)
        : true;

    if (!persist) {
      const result = await runStoryAdapter(payload, { provider });

      return NextResponse.json(
        { data: { result, persisted: false } },
        { status: 200 },
      );
    }

    const result = await runStoryAdapterAndPersist(payload, { provider });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    if (error instanceof StoryAdapterContractError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof StoryAdapterProviderError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }

    console.error("Error running story adapter", error);

    return NextResponse.json(
      { error: "No se pudo ejecutar Story Adapter." },
      { status: 500 },
    );
  }
}
