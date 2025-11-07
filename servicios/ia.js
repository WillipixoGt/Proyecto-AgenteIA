// servicios/ia.js
import "dotenv/config"; // <-- carga .env aquí, antes que nada
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY, // debe existir ahora
});

/**
 * Definición de HERRAMIENTAS (funciones) que el modelo puede invocar.
 * Todas en español. No cambies los nombres sin actualizar el ejecutor.
 */
export const toolsDef = [
  {
    type: "function",
    function: {
      name: "buscar_producto",
      description:
        "Busca productos por texto (nombre, SKU, categoría o marca).",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Texto de búsqueda" },
          limite: {
            type: "number",
            description: "Máximo de resultados",
            default: 10,
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calcular_reorden_producto",
      description:
        "Calcula ROP, cobertura, riesgo y cantidad sugerida para un producto.",
      parameters: {
        type: "object",
        properties: {
          producto_id: { type: "number" },
        },
        required: ["producto_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listar_riesgo",
      description: "Lista productos ordenados por riesgo (stock vs ROP).",
      parameters: {
        type: "object",
        properties: {
          limite: { type: "number", default: 20 },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "recomendar_criticos",
      description:
        "Genera recomendaciones para productos críticos (stock <= ROP).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "crear_recomendacion",
      description:
        "Crea recomendación para un producto con la cantidad sugerida y motivo.",
      parameters: {
        type: "object",
        properties: {
          producto_id: { type: "number" },
          cantidad: { type: "number" },
          motivo: { type: "string" },
        },
        required: ["producto_id", "cantidad", "motivo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listar_recomendaciones",
      description: "Lista recomendaciones por estado.",
      parameters: {
        type: "object",
        properties: {
          estado: {
            type: "string",
            enum: ["PENDIENTE", "APROBADA", "RECHAZADA", "ORDENADA"],
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "aprobar_recomendacion",
      description: "Aprueba una recomendación y genera compra en BORRADOR.",
      parameters: {
        type: "object",
        properties: { id: { type: "number" } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "recibir_compra",
      description: "Marca compra como RECIBIDA e impacta inventario.",
      parameters: {
        type: "object",
        properties: { compra_id: { type: "number" } },
        required: ["compra_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "resumen_inventario",
      description:
        "Devuelve KPIs: total productos, críticos, cobertura promedio y riesgo promedio.",
      parameters: { type: "object", properties: {} },
    },
  },
];

/**
 * Prompt del AGENTE (rol del sistema)
 */
const systemPrompt = `
Eres un AGENTE DE INVENTARIO para una tienda de tecnología.
Tu trabajo:
- Entender preguntas en español en lenguaje natural.
- Consultar la base de datos usando HERRAMIENTAS y devolver respuestas con cifras (stock, μ, σ, ROP, cobertura, riesgo).
- Proponer compras y justificar con datos. No ejecutes órdenes sin aprobación humana.
- Si el usuario pide "recomendar", crea recomendaciones. Si pide "aprobar", aprueba y crea la compra BORRADOR.
- Si falta información (SKU, producto), primero sugiere buscar por nombre.
- Sé breve, claro y accionable.
`;

/**
 * Bucle de herramientas: el modelo responde, si pide tool_call(s) las ejecutamos,
 * y re-llamamos al modelo con los resultados hasta obtener texto final.
 */
export async function conversarConIA({ mensajes, ejecutarTool }) {
  const history = [{ role: "system", content: systemPrompt }, ...mensajes];

  // ciclo: a lo sumo 4 rondas de tools para evitar loops
  for (let i = 0; i < 4; i++) {
    const resp = await client.chat.completions.create({
      model: process.env.IA_MODEL || "gpt-4o-mini",
      messages: history,
      tools: toolsDef,
      tool_choice: "auto",
      temperature: 0.2,
    });

    const msg = resp.choices[0].message;

    // Si el modelo devuelve contenido final, lo regresamos
    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      return msg.content || "Listo.";
    }

    // Ejecutar cada tool en orden
    for (const tc of msg.tool_calls) {
      const name = tc.function.name;
      const args = JSON.parse(tc.function.arguments || "{}");

      try {
        const out = await ejecutarTool(name, args);
        history.push(msg); // push assistant con tool_call
        history.push({
          role: "tool",
          tool_call_id: tc.id,
          name,
          content: JSON.stringify(out ?? {}),
        });
      } catch (err) {
        history.push(msg);
        history.push({
          role: "tool",
          tool_call_id: tc.id,
          name,
          content: JSON.stringify({ error: String(err?.message || err) }),
        });
      }
    }
  }

  return "He completado las consultas solicitadas.";
}
