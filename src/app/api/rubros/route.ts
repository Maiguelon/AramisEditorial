import { NextResponse } from "next/server";

import { listRubros } from "@/server/modules/rubro";

export const dynamic = "force-dynamic";

export async function GET() {
  const rubros = await listRubros();
  return NextResponse.json({ data: rubros });
}
