export type Rol = "cliente" | "empleado" | "admin";
export type Estado = "pendiente" | "en_proceso" | "listo" | "entregado" | "cancelado";
export type Categoria = "escolares" | "ingles";

export type Perfil = { id: string; nombre: string; email: string; telefono: string; colegio: string; rol: Rol };

export type Libro = {
  id: number; nombre: string; descripcion: string; precio: number; paginas: number;
  categoria: Categoria; imagen: string | null; activo: boolean;
};

export type Item = { id: number; product_id: number | null; nombre: string; precio_unitario: number; cantidad: number };

export type Pedido = {
  id: number; numero: number; user_id: string; estado: Estado; total: number; created_at: string;
  listo_at: string | null; entregado_at: string | null; cancelado_at: string | null; notificado_at: string | null;
  items: Item[];
  cliente?: { nombre: string; email: string; telefono: string; colegio: string };
  entregado_por_nombre?: string | null;
};
