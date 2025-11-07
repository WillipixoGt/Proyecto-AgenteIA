// controladores/recomendacionesControlador.js
import bd from "../modelos/bd.js";
import { calcularReorden } from "../modelos/analiticaModelo.js";
import { crearRecomendacion } from "../modelos/agenteModelo.js";

/**
 * Genera recomendaciones para productos críticos (stock <= ROP).
 * Crea registros en recomendaciones_compra con justificación automática.
 */
export async function recomendarCriticos(req, res) {
  const conn = await bd.getConnection();
  try {
    // Traemos un lote razonable de productos activos con su stock actual
    const [productos] = await conn.query(`
      SELECT p.id, p.sku, p.nombre, COALESCE(s.stock,0) AS stock
      FROM productos p
      LEFT JOIN v_stock_actual s ON s.producto_id = p.id
      WHERE p.activo = 1
      ORDER BY p.nombre ASC
      LIMIT 300
    `);

    let creadas = 0;

    for (const p of productos) {
      const c = await calcularReorden(p.id);

      // Solo recomendar si está crítico (stock <= ROP)
      if ((Number(p.stock) || 0) <= (Number(c.rop) || 0)) {
        const motivo = [
          `Justificación automática:`,
          `• Stock actual: ${c.stock}`,
          `• μ(30d): ${(Number(c.mu) || 0).toFixed(2)}  σ(30d): ${(
            Number(c.sigma) || 0
          ).toFixed(2)}`,
          `• Tiempo de entrega: ${c.tiempo_entrega} d  | z: ${c.z}`,
          `• ROP: ${c.rop}`,
          `• Cobertura: ${
            c.diasCobertura > 9000
              ? "∞"
              : Number(c.diasCobertura).toFixed(1) + " d"
          }`,
          `• Riesgo: ${c.riesgoPct}%`,
        ].join("\n");

        // Cantidad sugerida simple basada en horizonte (LT + 7)
        const qty = Math.max(
          0,
          Math.ceil(
            (Number(c.mu) || 0) * (c.tiempo_entrega + 7) -
              (Number(c.stock) || 0)
          )
        );

        await crearRecomendacion(p.id, qty, motivo);
        creadas++;
      }
    }

    res.json({ ok: true, creadas });
  } catch (e) {
    console.error("recomendarCriticos:", e);
    res.status(500).json({ error: "No se pudieron generar recomendaciones" });
  } finally {
    conn.release();
  }
}

export default null;
