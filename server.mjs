import { createServer } from "node:http";

const apiKey = process.env.LLM_API_KEY;
const baseUrl = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const model = process.env.LLM_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.error("LLM_API_KEY set nahi hai. Pehle key lagao, phir chalao.");
  process.exit(1);
}

const page = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>DocuMind</title></head>
<body>
  <h1>DocuMind</h1>
  <div id="chat"></div>
  <input id="input" placeholder="Sawaal likho..." style="width: 70%">
  <button id="send">Bhejo</button>
  <button id="stop">Stop</button>
  <script src="/app.js"></script>
</body>
</html>`;
const appJs = `
const chat = document.getElementById("chat");
const input = document.getElementById("input");
const send = document.getElementById("send");
let controller = null;
const stopBtn = document.getElementById("stop");
stopBtn.onclick = () => {
  if (controller) controller.abort();
};

send.onclick = async () => {
  const question = input.value.trim();
  if (!question) return;
  input.value = "";

  const userDiv = document.createElement("div");
  userDiv.textContent = "Tum: " + question;
  chat.appendChild(userDiv);

  const aiDiv = document.createElement("div");
  aiDiv.textContent = "DocuMind: ";
  chat.appendChild(aiDiv);
  controller = new AbortController();
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: question }),
    signal: controller.signal,
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\\n");
    buffer = lines.pop();
    for (const line of lines) {
      const text = line.trim();
      if (!text.startsWith("data:")) continue;
      const data = text.slice(5).trim();
      if (data === "[DONE]") continue;
      const json = JSON.parse(data);
      const piece = json.choices?.[0]?.delta?.content || "";
      aiDiv.textContent += piece;
    }
  }
};
`;

const server = createServer(async(req, res) => {
  if (req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(page);
    return;
  }
  if (req.url === "/app.js") {
  res.writeHead(200, { "Content-Type": "text/javascript" });
  res.end(appJs);
  return;
}
if (req.url === "/api/chat" && req.method === "POST") {
  let body = "";
  for await (const chunk of req) body += chunk;
  const { message } = JSON.parse(body);
const controller = new AbortController();
res.on("close", () => {
  console.log("User gaya, Gemini call abort kar raha hu");
  controller.abort();
});
let upstream;
try {
  upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.any([AbortSignal.timeout(120000), controller.signal]),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "Tum DocuMind ho, ek helpful document assistant. Jawab chhota aur saaf do." },
        { role: "user", content: message },
      ],
      temperature: 0.2,
      reasoning_effort: "low",
      stream: true,
    }),
  });
} catch (err) {
  console.log("Gemini call roki gayi:", err.name);
  if (!res.writableEnded) res.end();
  return;
}

  if (!upstream.ok) {
    res.writeHead(502, { "Content-Type": "text/plain" });
    res.end("Model se jawab nahi aaya");
    return;
  }

  res.writeHead(200, { "Content-Type": "text/event-stream" });
 try {
  for await (const chunk of upstream.body) {
    res.write(chunk);
  }
} catch (err) {
  console.log("Stream roka gaya:", err.name);
}
  res.end();
  return;
}
if (req.url === "/health") {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ status: "ok" }));
  return;
}
  res.writeHead(404);
  res.end("Not found");
});

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`DocuMind chal raha hai port ${port} par`);
});