import { z } from "zod";

const openAIChatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable(),
        }),
      }),
    )
    .min(1),
});

const geminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string() })).min(1),
        }),
      }),
    )
    .min(1),
});

export type AIProvider =
  | "openai"
  | "openai-compatible"
  | "openrouter"
  | "gemini"
  | "local";

export type AIParserMetadata = {
  provider: AIProvider;
  model: string;
};

function normalizeProvider(value?: string | null): AIProvider {
  const normalized = (value ?? "openai-compatible")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");

  if (
    normalized === "openai" ||
    normalized === "openai-compatible" ||
    normalized === "openrouter" ||
    normalized === "gemini" ||
    normalized === "local"
  ) {
    return normalized;
  }

  throw new Error(`Unsupported AI_PROVIDER: ${value}`);
}

function requireModel() {
  const model = process.env.AI_MODEL?.trim();

  if (!model) {
    throw new Error("AI_MODEL is not configured.");
  }

  return model;
}

function getApiKey(provider: AIProvider) {
  const apiKey = process.env.AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();

  if (!apiKey && provider !== "local") {
    throw new Error("AI_API_KEY is not configured.");
  }

  return apiKey;
}

function getBaseUrl(provider: AIProvider) {
  const configured = process.env.AI_BASE_URL?.trim().replace(/\/+$/, "");

  if (configured) {
    return configured;
  }

  if (provider === "gemini") {
    return "https://generativelanguage.googleapis.com/v1beta";
  }

  if (provider === "openrouter") {
    return "https://openrouter.ai/api/v1";
  }

  if (provider === "local") {
    return "http://localhost:11434/v1";
  }

  return "https://api.openai.com/v1";
}

export function getAIParserMetadata(): AIParserMetadata {
  return {
    model: requireModel(),
    provider: normalizeProvider(process.env.AI_PROVIDER),
  };
}

async function callOpenAICompatibleParser({
  apiKey,
  baseUrl,
  model,
  prompt,
  provider,
}: {
  apiKey?: string;
  baseUrl: string;
  model: string;
  prompt: string;
  provider: AIProvider;
}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "You parse informal Indonesian expense messages. Return valid JSON only.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0,
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(
      `${provider} AI parser request failed with status ${response.status}.`,
    );
  }

  const completion = openAIChatCompletionSchema.parse(await response.json());
  const content = completion.choices[0].message.content;

  if (!content) {
    throw new Error(`${provider} AI parser returned an empty response.`);
  }

  return content;
}

async function callGeminiParser({
  apiKey,
  baseUrl,
  model,
  prompt,
}: {
  apiKey?: string;
  baseUrl: string;
  model: string;
  prompt: string;
}) {
  if (!apiKey) {
    throw new Error("AI_API_KEY is not configured.");
  }

  const response = await fetch(
    `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!response.ok) {
    throw new Error(`gemini AI parser request failed with status ${response.status}.`);
  }

  const completion = geminiResponseSchema.parse(await response.json());
  return completion.candidates[0].content.parts.map((part) => part.text).join("");
}

export async function callAIParser(prompt: string): Promise<string> {
  const { model, provider } = getAIParserMetadata();
  const apiKey = getApiKey(provider);
  const baseUrl = getBaseUrl(provider);

  if (provider === "gemini") {
    return callGeminiParser({ apiKey, baseUrl, model, prompt });
  }

  return callOpenAICompatibleParser({
    apiKey,
    baseUrl,
    model,
    prompt,
    provider,
  });
}
