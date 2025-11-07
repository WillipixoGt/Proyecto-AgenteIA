// rutas/agenteRutas.js
import { Router } from "express";
import { vistaChat, chat } from "../controladores/agenteControlador.js";
import { recomendarCriticos } from "../controladores/recomendacionesControlador.js";
import {
  aprobarRecomendacion,
  rechazarRecomendacion,
  recibirCompra,
} from "../controladores/comprasControlador.js";
import { listarRecomendaciones } from "../modelos/agenteModelo.js";

const r = Router();

// Chat
r.get("/", vistaChat);
r.post("/chat", chat);

// Endpoint para crear recomendaciones de críticos (por si quieres hacerlo vía POST manual)
r.post("/recomendar-criticos", recomendarCriticos);

// Vista simple de recomendaciones (luego podemos embellecerla)
r.get("/recomendaciones", async (req, res) => {
  const recs = await listarRecomendaciones("PENDIENTE");
  let html = `<h2>Recomendaciones pendientes</h2>`;
  if (!recs.length) html += `<p>Sin pendientes</p>`;
  else {
    html += `<ul>`;
    for (const x of recs) {
      html += `<li>#${x.id} • ${x.sku} — ${x.nombre} • sugerida: ${x.cantidad_sugerida}
      <form method="post" action="/agente/recomendaciones/${x.id}/aprobar" style="display:inline">
        <button type="submit">Aprobar</button>
      </form>
      <form method="post" action="/agente/recomendaciones/${x.id}/rechazar" style="display:inline; margin-left:8px">
        <button type="submit">Rechazar</button>
      </form>
      <details><summary>Motivo</summary><pre>${x.motivo}</pre></details>
      </li>`;
    }
    html += `</ul>`;
  }
  res.send(html);
});

r.post("/recomendaciones/:id/aprobar", aprobarRecomendacion);
r.post("/recomendaciones/:id/rechazar", rechazarRecomendacion);
r.post("/compras/:id/recibir", recibirCompra);

export default r;
