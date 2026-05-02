import { NextResponse } from "next/server";

import {
  ConfiguracionEditorialValidationError,
  getConfiguracionEditorial,
  parseUpdateConfiguracionEditorialInput,
  updateConfiguracionEditorial,
} from "@/server/modules/configuracion-editorial";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getConfiguracionEditorial();
  return NextResponse.json({ data: config });
}

export async function PUT(request: Request) {
  try {
    const payload = await request.json();
    const input = parseUpdateConfiguracionEditorialInput(payload);
    const config = await updateConfiguracionEditorial(input);

    return NextResponse.json({ data: config });
  } catch (error) {
    if (error instanceof ConfiguracionEditorialValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error updating editorial configuration", error);

    return NextResponse.json(
      { error: "No se pudo guardar la configuracion editorial." },
      { status: 500 },
    );
  }
}
