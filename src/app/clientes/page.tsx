import { ClientesHub } from "@/components/clientes-hub";
import { listClientes } from "@/server/modules/cliente";
import { listPlanesComerciales } from "@/server/modules/plan-comercial";
import { listRubros } from "@/server/modules/rubro";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const [clientes, planes, rubros] = await Promise.all([
    listClientes(),
    listPlanesComerciales(),
    listRubros(),
  ]);

  return (
    <ClientesHub
      initialClientes={clientes}
      initialPlanes={planes}
      initialRubros={rubros}
    />
  );
}
