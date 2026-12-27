const apiKey = process.env.LLM_API_KEY;
const baseUrl = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const model = process.env.LLM_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.error("LLM_API_KEY set nahi hai.");
  process.exit(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(status) {
  return status === 429 || status >= 500;
}

async function callGemini(messages, maxAttempts = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal: AbortSignal.timeout(60000),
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

      if (res.ok) {
        return await res.json();
      }

      const errorText = await res.text();
      lastError = new Error(`API error ${res.status}: ${errorText}`);

      if (!isRetryable(res.status)) {
        throw lastError;
      }

      console.log(`Attempt ${attempt} fail, status ${res.status}. Retry karenge...`);
    } catch (err) {
      lastError = err;
      console.log(`Attempt ${attempt} fail: ${err.message}`);
    }

    if (attempt < maxAttempts) {
      const waitMs = 1000 * 2 ** (attempt - 1) + Math.random() * 500;
      console.log(`Wait ${Math.round(waitMs)} ms...`);
      await sleep(waitMs);
    }
  }

  throw lastError;
}

const messages = [
  { role: "system", content: "Tum DocuMind ho. Answer short aur clear do." },
  { role: "user", content: "Retry kya hota hai, ek line me batao." },
];

try {
  const data = await callGemini(messages);
  console.log("Answer:", data.choices[0].message.content);
  console.log("Tokens:", data.usage.total_tokens);
} catch (err) {
  console.error("Final fail:", err.message);
  process.exit(1);
}