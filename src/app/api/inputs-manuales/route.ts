import { NextResponse } from "next/server";

import {
  createInputManual,
  InputManualValidationError,
  listInputsManuales,
  parseCreateInputManualInput,
  parseListInputsManualesFilters,
} from "@/server/modules/input-manual";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const filters = parseListInputsManualesFilters(
      url.searchParams.get("idCliente"),
      url.searchParams.get("idPeriodo"),
      url.searchParams.get("aplicado"),
    );
    const inputs = await listInputsManuales(filters);

    return NextResponse.json({ data: inputs });
  } catch (error) {
    if (error instanceof InputManualValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error listing inputs manuales", error);

    return NextResponse.json(
      { error: "No se pudieron listar los inputs manuales." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = parseCreateInputManualInput(payload);
    const inputManual = await createInputManual(input);

    return NextResponse.json({ data: inputManual }, { status: 201 });
  } catch (error) {
    if (error instanceof InputManualValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating input manual", error);

    return NextResponse.json(
      { error: "No se pudo crear el input manual." },
      { status: 500 },
    );
  }
}
