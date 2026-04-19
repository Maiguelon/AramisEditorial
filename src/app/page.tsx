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
  listPendingPiezasForReview,
  type PendingPiezaTaskItem,
  type PiezaContenidoListItem,
} from "@/server/modules/pieza-contenido";
import { EditorialCabina } from "@/components/editorial-cabina";

export const dynamic = "force-dynamic";

type DashboardData = {
  periodos: PeriodoEditorialListItem[];
  inputs: InputManualListItem[];
  initialPiezas: PiezaContenidoListItem[];
  initialPeriodoId: number | null;
  pendingTasks: PendingPiezaTaskItem[];
};

async function loadDashboardData(): Promise<DashboardData> {
  const [periodos, inputs, pendingTasks] = await Promise.all([
    listPeriodosEditoriales(),
    listInputsManuales(),
    listPendingPiezasForReview(),
  ]);

  const initialPeriodoId = periodos[0]?.idPeriodo ?? null;
  const initialPiezas = initialPeriodoId
    ? await listPiezasContenidoByPeriodo({ idPeriodo: initialPeriodoId })
    : [];

  return {
    periodos,
    inputs,
    initialPiezas,
    initialPeriodoId,
    pendingTasks,
  };
}

export default async function Home() {
  const data = await loadDashboardData();

  return <EditorialCabina {...data} />;
}
