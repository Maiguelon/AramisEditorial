import { prisma } from "@/server/shared";

import type { RubroListItem } from "./types";

export async function listRubros(): Promise<RubroListItem[]> {
  const rubros = await prisma.rubro.findMany({
    include: {
      _count: {
        select: {
          clientes: true,
        },
      },
    },
    orderBy: {
      rubro: "asc",
    },
  });

  return rubros.map((rubro) => ({
    idRubro: rubro.idRubro,
    rubro: rubro.rubro,
    clientesCount: rubro._count.clientes,
  }));
}
