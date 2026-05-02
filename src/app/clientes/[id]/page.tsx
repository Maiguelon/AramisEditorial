import { notFound } from "next/navigation";

import {
  ClienteValidationError,
  getClienteById,
} from "@/server/modules/cliente";
import {
  listPeriodosEditoriales,
  type PeriodoEditorialListItem,
} from "@/server/modules/periodo-editorial";
import {
  listPiezasContenidoByPeriodo,
  type PiezaContenidoListItem,
} from "@/server/modules/pieza-contenido";
import {
  listPlanesComerciales,
  type PlanComercialListItem,
} from "@/server/modules/plan-comercial";
import { listRubros, type RubroListItem } from "@/server/modules/rubro";
import { ClienteFicha } from "@/components/cliente-ficha";

export const dynamic = "force-dynamic";

type ClientePageData = {
  cliente: Awaited<ReturnType<typeof getClienteById>>;
  planes: PlanComercialListItem[];
  periodos: PeriodoEditorialListItem[];
  piezas: PiezaContenidoListItem[];
  rubros: RubroListItem[];
  initialPeriodoId: number | null;
};

async function loadClientePageData(idCliente: number): Promise<ClientePageData> {
  const [cliente, planes, periodos, rubros] = await Promise.all([
    getClienteById(idCliente),
    listPlanesComerciales({ idCliente }),
    listPeriodosEditoriales({ idCliente }),
    listRubros(),
  ]);

  const initialPeriodoId = periodos[0]?.idPeriodo ?? null;
  const piezas = initialPeriodoId
    ? await listPiezasContenidoByPeriodo({ idPeriodo: initialPeriodoId })
    : [];

  return {
    cliente,
    planes,
    periodos,
    piezas,
    rubros,
    initialPeriodoId,
  };
}

export default async function ClientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const idCliente = Number(id);

  if (!Number.isInteger(idCliente) || idCliente <= 0) {
    notFound();
  }

  let data: ClientePageData;

  try {
    data = await loadClientePageData(idCliente);
  } catch (error) {
    if (error instanceof ClienteValidationError) {
      notFound();
    }

    throw error;
  }

  return (
    <ClienteFicha
      initialCliente={data.cliente}
      initialPlanes={data.planes}
      initialPeriodos={data.periodos}
      initialPiezas={data.piezas}
      initialRubros={data.rubros}
      initialPeriodoId={data.initialPeriodoId}
    />
  );
}
