// controladores/herramientasAgente.js
import bd from "../modelos/bd.js";
import { calcularReorden } from "../modelos/analiticaModelo.js";
import {
  crearRecomendacion,
  listarRecomendaciones,
} from "../modelos/agenteModelo.js";
import { aprobarRecomendacion, recibirCompra } from "./comprasControlador.js";

/** Ayudas pequeñas */
async function buscarProductoTexto(query, limite = 10) {
  const [rows] = await bd.query(
    `
    SELECT id, sku, nombre, categoria, marca
    FROM productos
    WHERE activo=1 AND (
      sku LIKE ? OR nombre LIKE ? OR categoria LIKE ? OR marca LIKE ?
    )
    ORDER BY nombre ASC
    LIMIT ?
    `,
    [`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`, limite]
  );
  return rows;
}

async function listaRiesgo(limite = 20) {
  const [rows] = await bd.query(`
    SELECT p.id, p.sku, p.nombre, COALESCE(s.stock,0) AS stock
    FROM productos p
    LEFT JOIN v_stock_actual s ON s.producto_id=p.id
    WHERE p.activo=1
    ORDER BY p.nombre ASC
    LIMIT 300
  `);

  const out = [];
  for (const r of rows) {
    const c = await calcularReorden(r.id);
    out.push({
      id: r.id,
      sku: r.sku,
      nombre: r.nombre,
      stock: Number(r.stock) || 0,
      rop: c.rop,
      mu: c.mu,
      sigma: c.sigma,
      tiempo_entrega: c.tiempo_entrega,
      dias_cobertura: c.diasCobertura,
      riesgo_pct: c.riesgoPct,
    });
  }
  // ordenar por riesgo desc (críticos primero)
  out.sort((a, b) => (b.riesgo_pct || 0) - (a.riesgo_pct || 0));
  return out.slice(0, limite);
}

export async function ejecutorTool(nombre, args) {
  switch (nombre) {
    case "buscar_producto": {
      const { query, limite = 10 } = args;
      const items = await buscarProductoTexto(query, limite);
      return { items };
    }
    case "calcular_reorden_producto": {
      const { producto_id } = args;
      const c = await calcularReorden(producto_id);
      return c;
    }
    case "listar_riesgo": {
      const { limite = 20 } = args;
      const lista = await listaRiesgo(limite);
      return { lista };
    }
    case "recomendar_criticos": {
      const lista = await listaRiesgo(200);
      let creadas = 0;
      for (const it of lista) {
        // sólo críticos reales: stock <= ROP
        if ((Number(it.stock) || 0) <= (Number(it.rop) || 0)) {
          const motivo = [
            `Justificación automática:`,
            `• Stock actual: ${it.stock}`,
            `• μ(30d): ${Number(it.mu || 0).toFixed(2)}  σ(30d): ${Number(
              it.sigma || 0
            ).toFixed(2)}`,
            `• Tiempo entrega: ${it.tiempo_entrega} d`,
            `• ROP: ${it.rop}  Cobertura: ${
              it.dias_cobertura > 9000
                ? "∞"
                : Number(it.dias_cobertura || 0).toFixed(1) + " d"
            }`,
            `• Riesgo: ${it.riesgo_pct}%`,
          ].join("\n");
          // cantidad sugerida rápida = (LT + 7) - stock -> usando mu
          const qty = Math.max(
            0,
            Math.ceil(it.mu * (it.tiempo_entrega + 7) - it.stock)
          );
          await crearRecomendacion(it.id, qty, motivo);
          creadas++;
        }
      }
      return { ok: true, creadas };
    }
    case "crear_recomendacion": {
      const { producto_id, cantidad, motivo } = args;
      await crearRecomendacion(producto_id, cantidad, motivo);
      return { ok: true };
    }
    case "listar_recomendaciones": {
      const { estado = "PENDIENTE" } = args;
      const recs = await listarRecomendaciones(estado);
      return { recs };
    }
    case "aprobar_recomendacion": {
      // reutilizamos el controlador; creamos un “mock” de req/res
      const { id } = args;
      const req = { params: { id } };
      const res = {
        _payload: null,
        json(v) {
          this._payload = v;
        },
        send(v) {
          this._payload = v;
        },
        status() {
          return this;
        },
      };
      await aprobarRecomendacion(req, res);
      return { resultado: res._payload ?? "OK" };
    }
    case "recibir_compra": {
      const { compra_id } = args;
      const req = { params: { id: compra_id } };
      const res = {
        _payload: null,
        json(v) {
          this._payload = v;
        },
        send(v) {
          this._payload = v;
        },
        status() {
          return this;
        },
      };
      await recibirCompra(req, res);
      return { resultado: res._payload ?? "OK" };
    }
    case "resumen_inventario": {
      const lista = await listaRiesgo(200);
      const total = lista.length;
      const criticos = lista.filter(
        (x) => (Number(x.stock) || 0) <= (Number(x.rop) || 0)
      ).length;
      const riesgoProm = Math.round(
        lista.reduce((a, b) => a + (Number(b.riesgo_pct) || 0), 0) /
          (total || 1)
      );
      const cobVals = lista
        .map((x) => Number(x.dias_cobertura) || 0)
        .filter((v) => v < 9000);
      const coberturaProm = cobVals.length
        ? (cobVals.reduce((a, b) => a + b, 0) / cobVals.length).toFixed(1)
        : "∞";
      return { total, criticos, riesgoProm, coberturaProm };
    }
    default:
      throw new Error(`Herramienta desconocida: ${nombre}`);
  }
}
