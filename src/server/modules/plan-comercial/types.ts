export type CreatePlanComercialInput = {
  idCliente: number;
  cantidadPosts: number;
  cantidadReels: number;
  incluyePauta?: boolean;
  costo?: number | null;
  activo?: boolean;
};

export type ListPlanesComercialesFilters = {
  idCliente?: number;
};

export type PlanComercialListItem = {
  idPlanComercial: number;
  cantidadPosts: number;
  cantidadReels: number;
  incluyePauta: boolean;
  costo: string | null;
  activo: boolean;
  cliente: {
    idCliente: number;
    nombre: string;
  };
};
