import bd from "./bd.js";

export async function crearRecomendacion(productoId, cantidad, motivo) {
  await bd.query(
    `
    INSERT INTO recomendaciones_compra (producto_id, cantidad_sugerida, motivo)
    VALUES (?,?,?)
  `,
    [productoId, cantidad, motivo]
  );
}

export async function obtenerProductoPorSKU(sku) {
  const [r] = await bd.query(
    `SELECT id, sku, nombre, proveedor_id, costo FROM productos WHERE sku = ?`,
    [sku]
  );
  return r[0];
}

export async function listarRecomendaciones(estado = "PENDIENTE") {
  const [r] = await bd.query(
    `
    SELECT r.id, r.fecha, r.producto_id, p.sku, p.nombre, r.cantidad_sugerida, r.motivo, r.estado
    FROM recomendaciones_compra r
    JOIN productos p ON p.id = r.producto_id
    WHERE r.estado = ?
    ORDER BY r.fecha DESC
  `,
    [estado]
  );
  return r;
}
