import { NextResponse } from "next/server";

import {
  runWriter,
  runWriterAndPersist,
  WriterContractError,
  WriterProviderError,
} from "@/server/modules/writer";

function parseProvider(value: unknown) {
  if (value == null) {
    return undefined;
  }

  if (value === "stub" || value === "openai") {
    return value;
  }

  throw new WriterContractError(
    "The field 'provider' must be 'stub' or 'openai'.",
  );
}

function parsePersist(value: unknown) {
  if (value == null) {
    return true;
  }

  if (typeof value === "boolean") {
    return value;
  }

  throw new WriterContractError("The field 'persist' must be a boolean.");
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
      const result = await runWriter(payload, { provider });

      return NextResponse.json(
        { data: { result, persisted: false } },
        { status: 200 },
      );
    }

    const result = await runWriterAndPersist(payload, { provider });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    if (error instanceof WriterContractError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof WriterProviderError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }

    console.error("Error running writer", error);

    return NextResponse.json(
      { error: "Could not run Writer." },
      { status: 500 },
    );
  }
}
