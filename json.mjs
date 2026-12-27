import { z } from "zod";
import { appendFile } from "node:fs/promises";
const apiKey = process.env.LLM_API_KEY;
const baseUrl = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const model = process.env.LLM_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.error("LLM_API_KEY set nahi hai. Pehle key lagao, phir chalao.");
  process.exit(1);
}

const documentText = `
Invoice No: INV-2026-1042
Date: 20 December 2026
From: Sharma Electronics, Delhi
Item: Laptop battery replacement
Amount: Rs 4,500
GST: Rs 810
Total payable: Rs 5,310
Payment due within 15 days.
`;

const schema = {
  type: "object",
  properties: {
    title: { type: "string" },
    category: { type: "string", enum: ["invoice", "contract", "report", "email", "other"] },
    summary: { type: "string" },
    keywords: { type: "array", items: { type: "string" } },
    total_amount: { type: "number" },
    confidence: { type: "number" },
  },
  required: ["title", "category", "summary", "keywords", "total_amount", "confidence"],
  additionalProperties: false,
};
const res = await fetch(`${baseUrl}/chat/completions`, {
  method: "POST",
  signal: AbortSignal.timeout(120000),
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model,
    messages: [
      { role: "system", content: "Tum document samajhne wale assistant ho. Sirf document me jo hai wahi batao." },
      { role: "user", content: "Is document ko samjho aur jaankari nikalo:\n" + documentText },
    ],
    temperature: 0,
    reasoning_effort: "low",
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "document_info",
        strict: true,
        schema,
      },
    },
  }),
});

if (!res.ok) {
  console.error("API error:", res.status, await res.text());
  process.exit(1);
}

const data = await res.json();
const info = JSON.parse(data.choices[0].message.content);
const DocumentInfo = z.object({
  title: z.string().min(1),
  category: z.enum(["invoice", "contract", "report", "email", "other"]),
  summary: z.string().min(1),
  keywords: z.array(z.string()).min(1),
  total_amount: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});

const result = DocumentInfo.safeParse(info);

if (!result.success) {
  console.error("Validation fail:", result.error.issues);
  process.exit(1);
}

const safeInfo = result.data;

if (safeInfo.confidence < 0.7) {
  console.log("Confidence low hai, human review chahiye");
}
console.log("Title:", safeInfo.title);
console.log("Category:", safeInfo.category);
console.log("Summary:", safeInfo.summary);
console.log("Keywords:", safeInfo.keywords.join(", "));
console.log("Total amount: Rs", safeInfo.total_amount);
console.log("Confidence:", safeInfo.confidence);
console.log("Tokens:", data.usage.total_tokens);

const inputRatePerMillion = Number(process.env.INPUT_RATE_PER_MILLION || 0);
const outputRatePerMillion = Number(process.env.OUTPUT_RATE_PER_MILLION || 0);

const costUsd =
  (data.usage.prompt_tokens / 1_000_000) * inputRatePerMillion +
  (data.usage.completion_tokens / 1_000_000) * outputRatePerMillion;
const logEntry = {
  time: new Date().toISOString(),
  model,
  input_tokens: data.usage.prompt_tokens,
  output_tokens: data.usage.completion_tokens,
  total_tokens: data.usage.total_tokens,
  cost_usd: costUsd,
};

await appendFile("cost-log.jsonl", JSON.stringify(logEntry) + "\n");
console.log("Cost log save ho gaya:", logEntry);