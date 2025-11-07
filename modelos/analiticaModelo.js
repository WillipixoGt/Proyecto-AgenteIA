// modelos/analiticaModelo.js
import bd from "./bd.js";

/**
 * Promedio (μ) y desviación (σ) de la demanda diaria en los últimos N días.
 * Devuelve números (no strings) para evitar problemas con toFixed.
 */
export async function obtenerEstadisticasDemanda(productoId, dias = 30) {
  const [r] = await bd.query(
    `
    SELECT 
      COALESCE(AVG(unidades), 0)       AS mu,
      COALESCE(STDDEV_SAMP(unidades),0) AS sigma
    FROM v_demanda_diaria
    WHERE producto_id = ?
      AND dia >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
  `,
    [productoId, dias]
  );

  const row = r?.[0] || {};
  return {
    mu: Number(row.mu) || 0,
    sigma: Number(row.sigma) || 0,
  };
}

/**
 * Stock actual desde la vista v_stock_actual.
 */
export async function obtenerStockActual(productoId) {
  const [r] = await bd.query(
    `SELECT stock FROM v_stock_actual WHERE producto_id = ?`,
    [productoId]
  );
  return Number(r?.[0]?.stock) || 0;
}

/**
 * Parámetros por producto: tiempo de entrega, z y horizonte.
 * Evita alias reservados (no usar "lead").
 */
export async function obtenerParametros(productoId) {
  const [r] = await bd.query(
    `
    SELECT 
      COALESCE(pi.tiempo_entrega_dias, pr.tiempo_entrega_dias, 7) AS tiempo_entrega,
      COALESCE(pi.z_nivel_servicio, 1.65)                         AS z,
      COALESCE(pi.dias_horizonte, 30)                             AS horizonte
    FROM productos p
    LEFT JOIN parametros_inventario pi ON pi.producto_id = p.id
    LEFT JOIN proveedores pr          ON pr.id         = p.proveedor_id
    WHERE p.id = ?
  `,
    [productoId]
  );

  const row = r?.[0] || {};
  return {
    tiempo_entrega: Number(row.tiempo_entrega) || 7,
    z: Number(row.z) || 1.65,
    horizonte: Number(row.horizonte) || 30,
  };
}

/**
 * Cálculo de:
 * - ROP = μ * tiempo_entrega + z * σ * sqrt(tiempo_entrega)
 * - Cantidad sugerida (horizonte LT+7)
 * - Cobertura (días) = stock / μ (si μ=0 -> ∞)
 * - Riesgo% (heurístico) relativo al ROP
 */
export async function calcularReorden(productoId) {
  const stock = await obtenerStockActual(productoId);
  const { mu, sigma } = await obtenerEstadisticasDemanda(productoId, 30);
  const { tiempo_entrega, z, horizonte } = await obtenerParametros(productoId);

  const ropCalc =
    mu * tiempo_entrega + z * sigma * Math.sqrt(Math.max(tiempo_entrega, 1));

  const rop = Math.round(Number.isFinite(ropCalc) ? ropCalc : 0);

  const demandaHorizonte = mu * (tiempo_entrega + 7);
  const qtySugerida = Math.max(0, Math.ceil(demandaHorizonte - stock));

  const diasCobertura = mu > 0 ? stock / mu : 9999;

  let riesgoPct = 0;
  if (rop > 0) {
    riesgoPct = Math.min(
      100,
      Math.max(0, Math.round(100 * ((rop - stock) / rop)))
    );
  } else {
    riesgoPct = stock > 0 ? 0 : 100;
  }

  return {
    stock,
    mu,
    sigma,
    tiempo_entrega,
    z,
    horizonte,
    rop,
    qtySugerida,
    diasCobertura,
    riesgoPct,
  };
}
