// index.js
import "dotenv/config"; // carga .env al inicio
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import agenteRutas from "./rutas/agenteRutas.js";
import inventarioRutas from "./rutas/inventarioRutas.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "vistas"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rutas
app.use("/agente", agenteRutas);
app.use("/inventario", inventarioRutas);

// ✅ Chat como pantalla principal
app.get("/", (req, res) => res.redirect("/agente"));

const PUERTO = process.env.PUERTO || 3010;
app.listen(PUERTO, () => console.log(`Servidor en http://localhost:${PUERTO}`));
