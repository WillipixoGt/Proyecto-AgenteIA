// public/js/agenteChat.js
const log = document.getElementById("chatlog");
const input = document.getElementById("mensaje");
const send = document.getElementById("enviar");
const typing = document.getElementById("typing");

function appendBubble(text, who = "agent") {
  const wrap = document.createElement("div");
  wrap.className = `bubble ${who === "user" ? "user" : "agent"}`;
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = who === "user" ? "Tú" : "Agente";
  const body = document.createElement("div");
  body.innerText = text;
  wrap.appendChild(meta);
  wrap.appendChild(body);
  log.appendChild(wrap);
  log.scrollTop = log.scrollHeight;
}

async function enviar() {
  const mensaje = input.value.trim();
  if (!mensaje) return;
  appendBubble(mensaje, "user");
  input.value = "";
  typing.style.display = "block";
  try {
    const r = await fetch("/agente/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensaje }),
    });
    const data = await r.json();
    typing.style.display = "none";
    if (data.error) {
      appendBubble(`⚠️ ${data.error}`, "agent");
    } else {
      appendBubble(data.respuesta || "Sin respuesta.", "agent");
    }
  } catch (e) {
    typing.style.display = "none";
    appendBubble("⚠️ Error de red o del servidor.", "agent");
  }
}

send.addEventListener("click", enviar);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") enviar();
});

document.querySelectorAll(".quick-btn").forEach(function (btn) {
  btn.addEventListener("click", function () {
    input.value = btn.getAttribute("data-q");
    enviar();
  });
});
