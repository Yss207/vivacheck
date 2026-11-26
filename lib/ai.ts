import { GoogleGenAI } from "@google/genai";

export function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY. Add it to your .env.local file.");
  }
  return new GoogleGenAI({ apiKey });
}

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function generateJSON<T>(prompt: string, schema: Record<string, unknown>): Promise<T> {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      temperature: 0.35,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Gemini returned an empty response. Please try again.");

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Gemini returned an invalid structured response. Please try again.");
  }
}
