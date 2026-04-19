export type InputManualTipo = "agregar" | "modificar" | "reemplazar" | "bloquear";

export type CreateInputManualInput = {
  idCliente: number;
  idPeriodo?: number | null;
  tipoInput: InputManualTipo;
  detalle: string;
  origen: string;
  fechaInput: string;
  aplicado?: boolean;
};

export type ListInputsManualesFilters = {
  idCliente?: number;
  idPeriodo?: number;
  aplicado?: boolean;
};

export type InputManualListItem = {
  idInput: number;
  tipoInput: InputManualTipo;
  detalle: string;
  origen: string;
  fechaInput: string;
  aplicado: boolean;
  cliente: {
    idCliente: number;
    nombre: string;
  };
  periodo: {
    idPeriodo: number;
    fechaInicio: string;
  } | null;
};
