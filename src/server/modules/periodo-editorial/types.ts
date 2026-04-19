export type CreatePeriodoEditorialInput = {
  idPlanComercial: number;
  fechaInicio: string;
  estado?: string;
  observaciones?: string | null;
  fechaGeneracion?: string | null;
};

export type ListPeriodosEditorialesFilters = {
  idPlanComercial?: number;
  idCliente?: number;
};

export type PeriodoEditorialListItem = {
  idPeriodo: number;
  fechaInicio: string;
  observaciones: string | null;
  fechaGeneracion: string | null;
  estado: {
    idEstadoPeriodo: number;
    estado: string;
  };
  planComercial: {
    idPlanComercial: number;
    cantidadPosts: number;
    cantidadReels: number;
    incluyePauta: boolean;
    activo: boolean;
    cliente: {
      idCliente: number;
      nombre: string;
    };
  };
};
