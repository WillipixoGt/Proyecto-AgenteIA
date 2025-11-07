// controladores/inventarioControlador.js
import bd from "../modelos/bd.js";
import { calcularReorden } from "../modelos/analiticaModelo.js";

/**
 * ✅ Export 1: Prueba de conexión a la base de datos
 */
export async function pruebaConexion(req, res) {
  try {
    const [filas] = await bd.query("SELECT NOW() AS hora_actual");
    res.json(filas);
  } catch (e) {
    console.error("Error en pruebaConexion:", e);
    res.status(500).json({ error: "Error de conexión a la base de datos" });
  }
}

/**
 * ✅ Export 2: Vista del inventario con ROP, cobertura y riesgo
 */
export async function vistaInventario(req, res) {
  try {
    const [prods] = await bd.query(`
      SELECT 
        p.id, p.sku, p.nombre, p.categoria, p.marca, 
        p.stock_min, p.stock_max, s.stock
      FROM productos p
      LEFT JOIN v_stock_actual s ON s.producto_id = p.id
      WHERE p.activo = 1
      ORDER BY p.nombre ASC
      LIMIT 100
    `);

    const filas = [];
    for (const p of prods) {
      const c = await calcularReorden(p.id);
      const stockNum = Number(p.stock) || 0;
      filas.push({
        ...p,
        stock: stockNum,
        rop: c.rop,
        mu: c.mu,
        sigma: c.sigma,
        tiempo_entrega: c.tiempo_entrega,
        dias_cobertura: c.diasCobertura,
        riesgo_pct: c.riesgoPct,
        riesgo: stockNum <= c.rop ? "ALTO" : "OK",
      });
    }

    res.render("inventario", { filas });
  } catch (e) {
    console.error("Error en vistaInventario:", e);
    res.status(500).json({ error: "Error al cargar el inventario" });
  }
}

/**
 * Exportación explícita vacía para evitar conflictos con import default
 */
export default null;
