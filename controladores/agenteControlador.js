// controladores/agenteControlador.js
import { conversarConIA } from "../servicios/ia.js";
import { ejecutorTool } from "./herramientasAgente.js";

/**
 * Muestra la vista del chat del agente.
 * (EJS: vistas/agente_chat.ejs)
 */
export const vistaChat = (req, res) => {
  res.render("agente_chat");
};

/**
 * Endpoint principal del chat.
 * Recibe el mensaje del usuario desde el frontend
 * y devuelve la respuesta generada por la IA.
 */
export const chat = async (req, res) => {
  try {
    // Capturamos el mensaje enviado por el usuario
    const { mensaje } = req.body || {};

    if (!mensaje || mensaje.trim() === "") {
      return res.status(400).json({ error: "No se envió ningún mensaje." });
    }

    // Historial básico (podrás ampliarlo después con sesiones)
    const mensajes = [
      {
        role: "user",
        content: mensaje.trim().slice(0, 2000), // límite de seguridad
      },
    ];

    // Enviamos la conversación al motor de IA con las herramientas
    const respuesta = await conversarConIA({
      mensajes,
      ejecutarTool: ejecutorTool,
    });

    // Devolvemos la respuesta al frontend
    res.json({ respuesta });
  } catch (error) {
    console.error("Error al procesar mensaje del agente:", error);
    res.status(500).json({
      error: "Error interno al conversar con el agente de IA.",
    });
  }
};
