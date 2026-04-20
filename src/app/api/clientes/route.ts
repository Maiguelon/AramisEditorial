import { NextResponse } from "next/server";

import {
  ClienteValidationError,
  createCliente,
  listClientes,
  parseCreateClienteInput,
} from "@/server/modules/cliente";

export const dynamic = "force-dynamic";

export async function GET() {
  const clientes = await listClientes();
  return NextResponse.json({ data: clientes });
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const input = parseCreateClienteInput(payload);
    const cliente = await createCliente(input);

    return NextResponse.json({ data: cliente }, { status: 201 });
  } catch (error) {
    if (error instanceof ClienteValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error creating cliente", error);

    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV !== "production" && error instanceof Error
            ? `No se pudo crear el cliente. ${error.message}`
            : "No se pudo crear el cliente.",
      },
      { status: 500 },
    );
  }
}
