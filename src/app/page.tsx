import { listClientes, type ClienteListItem } from "@/server/modules/cliente";
import {
  listInputsManuales,
  type InputManualListItem,
} from "@/server/modules/input-manual";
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

import { EditorialCabina } from "@/components/editorial-cabina";

export const dynamic = "force-dynamic";

type DashboardData = {
  clientes: ClienteListItem[];
  planes: PlanComercialListItem[];
  periodos: PeriodoEditorialListItem[];
  inputs: InputManualListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
};

async function loadDashboardData(): Promise<DashboardData> {
  const [clientes, planes, periodos, inputs] = await Promise.all([
    listClientes(),
    listPlanesComerciales(),
    listPeriodosEditoriales(),
    listInputsManuales(),
  ]);

  const initialPeriodoId = periodos[0]?.idPeriodo ?? null;
  const initialPiezas = initialPeriodoId
    ? await listPiezasContenidoByPeriodo({ idPeriodo: initialPeriodoId })
    : [];

  return {
    clientes,
    planes,
    periodos,
    inputs,
    initialPiezas,
    initialPeriodoId,
  };
}

export default async function Home() {
  const data = await loadDashboardData();

  return <EditorialCabina {...data} />;
}
