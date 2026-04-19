import { ClientesHub } from "@/components/clientes-hub";
import { listClientes } from "@/server/modules/cliente";
import { listPlanesComerciales } from "@/server/modules/plan-comercial";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const [clientes, planes] = await Promise.all([
    listClientes(),
    listPlanesComerciales(),
  ]);

  return <ClientesHub initialClientes={clientes} initialPlanes={planes} />;
}
