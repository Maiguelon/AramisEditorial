import { ConfiguracionEditorialPanel } from "@/components/configuracion-editorial-panel";
import {
  DEFAULT_CONFIGURACION_EDITORIAL,
  getConfiguracionEditorial,
} from "@/server/modules/configuracion-editorial";

export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const config = await getConfiguracionEditorial();

  return (
    <ConfiguracionEditorialPanel
      initialConfig={config}
      defaultConfig={DEFAULT_CONFIGURACION_EDITORIAL}
    />
  );
}
