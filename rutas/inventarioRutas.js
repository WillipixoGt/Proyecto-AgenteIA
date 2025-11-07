// rutas/inventarioRutas.js
import { Router } from "express";
import * as inv from "../controladores/inventarioControlador.js";

const r = Router();

// Debug opcional para confirmar exportaciones
console.log("[inventarioControlador exports]", Object.keys(inv));

// ✅ Ruta 1: prueba de conexión
r.get("/", inv.pruebaConexion);

// ✅ Ruta 2: tabla del inventario (con ROP, cobertura y riesgo)
r.get("/tabla", inv.vistaInventario);

export default r;
