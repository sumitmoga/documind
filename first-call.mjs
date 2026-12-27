const apiKey = process.env.LLM_API_KEY;
const baseUrl = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
const model = process.env.LLM_MODEL || "gpt-4o-mini";

if (!apiKey) {
  console.error("LLM_API_KEY set nahi hai. Pehle key lagao, phir chalao.");
  process.exit(1);
}

const messages = [
  { role: "system", content: "Tum DocuMind ho, ek helpful document assistant. Jawab chhota aur saaf do." },
  { role: "user", content: "Mera naam kya hai aur main kya karta hu?" },
];
console.log("Gemini ko call bhej raha hu, model:", model);

const res = await fetch(`${baseUrl}/chat/completions`, {
  method: "POST",
  signal: AbortSignal.timeout(30000),
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model,
    messages,
    temperature: 0.2,
    reasoning_effort: "low",
  }),
});

if (!res.ok) {
  console.error("API error:", res.status, await res.text());
  process.exit(1);
}

const data = await res.json();

console.log("Model ka jawab:\n", data.choices[0].message.content);
console.log("\nToken usage:");
console.log("  Input tokens :", data.usage.prompt_tokens);
console.log("  Output tokens:", data.usage.completion_tokens);
console.log("  Total tokens :", data.usage.total_tokens);