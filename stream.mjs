const apiKey = process.env.LLM_API_KEY;
const baseUrl = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const model = process.env.LLM_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.error("LLM_API_KEY set nahi hai. Pehle key lagao, phir chalao.");
  process.exit(1);
}

const messages = [
  { role: "system", content: "Tum DocuMind ho, ek helpful document assistant." },
  { role: "user", content: "RAG kya hota hai, 5 line me samjhao." },
];

const res = await fetch(`${baseUrl}/chat/completions`, {
  method: "POST",
  signal: AbortSignal.timeout(120000),
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model,
    messages,
    temperature: 0.2,
    reasoning_effort: "low",
    stream: true,
  }),
});

if (!res.ok) {
  console.error("API error:", res.status, await res.text());
  process.exit(1);
}
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buffer = "";
let full = "";

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop();

  for (const line of lines) {
    const text = line.trim();
    if (!text.startsWith("data:")) continue;

    const data = text.slice(5).trim();
    if (data === "[DONE]") continue;

    const json = JSON.parse(data);
    const piece = json.choices?.[0]?.delta?.content || "";
    full += piece;
    process.stdout.write(piece);
  }
}

console.log("\n\n--- Stream khatam. Kul akshar:", full.length);