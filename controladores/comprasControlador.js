// controladores/comprasControlador.js
import bd from "../modelos/bd.js";

/**
 * Aprueba una recomendación y crea una compra en estado BORRADOR con 1 renglón.
 * Entrada: req.params.id  (id de la recomendación)
 */
export async function aprobarRecomendacion(req, res) {
  const { id } = req.params;
  const conn = await bd.getConnection();
  try {
    await conn.beginTransaction();

    const [[rec]] = await conn.query(
      `
      SELECT r.*, p.proveedor_id, p.costo, p.sku, p.nombre
      FROM recomendaciones_compra r
      JOIN productos p ON p.id = r.producto_id
      WHERE r.id = ? FOR UPDATE
    `,
      [id]
    );

    if (!rec) {
      await conn.rollback();
      return res.status(404).send("No existe la recomendación");
    }
    if (rec.estado !== "PENDIENTE") {
      await conn.rollback();
      return res.status(400).send("La recomendación no está pendiente");
    }

    const [insCompra] = await conn.query(
      `
      INSERT INTO compras (proveedor_id, estado, total)
      VALUES (?, 'BORRADOR', 0)
    `,
      [rec.proveedor_id]
    );

    await conn.query(
      `
      INSERT INTO compras_detalle (compra_id, producto_id, cantidad, costo_unitario)
      VALUES (?,?,?,?)
    `,
      [insCompra.insertId, rec.producto_id, rec.cantidad_sugerida, rec.costo]
    );

    await conn.query(
      `UPDATE recomendaciones_compra SET estado='APROBADA' WHERE id=?`,
      [id]
    );

    await conn.commit();
    res.send(
      `Borrador de compra creado (#${insCompra.insertId}) para ${rec.sku} — ${rec.nombre}.`
    );
  } catch (e) {
    await conn.rollback();
    console.error("aprobarRecomendacion:", e);
    res.status(500).send("Error al aprobar la recomendación");
  } finally {
    conn.release();
  }
}

/**
 * Rechaza una recomendación.
 * Entrada: req.params.id
 */
export async function rechazarRecomendacion(req, res) {
  const { id } = req.params;
  try {
    const [r] = await bd.query(
      `UPDATE recomendaciones_compra SET estado='RECHAZADA' WHERE id=?`,
      [id]
    );
    if (r.affectedRows === 0)
      return res.status(404).send("Recomendación no encontrada");
    res.send("Recomendación rechazada.");
  } catch (e) {
    console.error("rechazarRecomendacion:", e);
    res.status(500).send("Error al rechazar recomendación");
  }
}

/**
 * Marca una compra como RECIBIDA e impacta inventario con movimientos COMPRA.
 * Entrada: req.params.id  (id de la compra)
 */
export async function recibirCompra(req, res) {
  const { id } = req.params; // id de compra
  const conn = await bd.getConnection();
  try {
    await conn.beginTransaction();

    const [[compra]] = await conn.query(
      `SELECT * FROM compras WHERE id=? FOR UPDATE`,
      [id]
    );
    if (!compra) {
      await conn.rollback();
      return res.status(404).send("Compra no existe");
    }

    const [det] = await conn.query(
      `SELECT * FROM compras_detalle WHERE compra_id=?`,
      [id]
    );
    if (!det.length) {
      await conn.rollback();
      return res.status(400).send("Compra sin detalles");
    }

    // Calcular total e impactar movimientos
    let total = 0;
    for (const d of det) {
      total += Number(d.cantidad) * Number(d.costo_unitario);
      await conn.query(
        `
        INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, costo_unitario, referencia)
        VALUES (?, 'COMPRA', ?, ?, ?)
      `,
        [d.producto_id, d.cantidad, d.costo_unitario, `COMPRA-${id}`]
      );
    }

    await conn.query(
      `UPDATE compras SET estado='RECIBIDA', total=? WHERE id=?`,
      [total, id]
    );

    await conn.commit();
    res.send(`Compra #${id} recibida. Total ${total.toFixed(2)}.`);
  } catch (e) {
    await conn.rollback();
    console.error("recibirCompra:", e);
    res.status(500).send("Error al recibir compra");
  } finally {
    conn.release();
  }
}

// Export default vacío para evitar conflictos con imports por defecto
export default null;
