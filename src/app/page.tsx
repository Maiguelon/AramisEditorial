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
  listPendingReviewSnapshot,
  type PendingReviewPeriodItem,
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
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
};

async function loadDashboardData(): Promise<DashboardData> {
  const [periodos, inputs, reviewSnapshot] = await Promise.all([
    listPeriodosEditoriales(),
    listInputsManuales(),
    listPendingReviewSnapshot(),
  ]);

  const initialPeriodoId =
    reviewSnapshot.pendingPeriods[0]?.idPeriodo ?? periodos[0]?.idPeriodo ?? null;
  const initialPiezas = initialPeriodoId
    ? await listPiezasContenidoByPeriodo({ idPeriodo: initialPeriodoId })
    : [];

  return {
    periodos,
    inputs,
    initialPiezas,
    initialPeriodoId,
    pendingTasks: reviewSnapshot.pendingTasks,
    pendingPeriods: reviewSnapshot.pendingPeriods,
    completedPeriods: reviewSnapshot.completedPeriods,
  };
}

export default async function Home() {
  const data = await loadDashboardData();

  return <EditorialCabina {...data} />;
}
