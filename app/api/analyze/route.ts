import { NextResponse } from "next/server";
import { generateJSON } from "@/lib/ai";
import type { AnalysisResult } from "@/lib/types";

export const runtime = "nodejs";

const schema = {
  type: "object",
  properties: {
    roleTitle: { type: "string" },
    overallAssessment: { type: "string" },
    alignment: { type: "string", enum: ["high", "medium", "low"] },
    focusAreas: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 3 },
    riskItems: {
      type: "array",
      minItems: 3,
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          resumeQuote: { type: "string" },
          riskLevel: { type: "string", enum: ["high", "medium", "low"] },
          jdRelevance: { type: "string", enum: ["high", "medium", "low"] },
          whyProbe: { type: "string" },
          evidenceSnippet: { type: "string" },
          questions: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 2 },
        },
        required: ["id", "title", "resumeQuote", "riskLevel", "jdRelevance", "whyProbe", "evidenceSnippet", "questions"],
        additionalProperties: false,
      },
    },
    openingQuestion: { type: "string" },
  },
  required: ["roleTitle", "overallAssessment", "alignment", "focusAreas", "riskItems", "openingQuestion"],
  additionalProperties: false,
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      resume?: string;
      jobDescription?: string;
      projectNotes?: string;
    };

    const resume = body.resume?.trim() ?? "";
    const jobDescription = body.jobDescription?.trim() ?? "";
    const projectNotes = body.projectNotes?.trim() ?? "";

    if (resume.length < 80) {
      return NextResponse.json({ error: "Add more resume content (at least 80 characters)." }, { status: 400 });
    }
    if (jobDescription.length < 40) {
      return NextResponse.json({ error: "Add the job description so the analysis can prioritise role-relevant claims." }, { status: 400 });
    }
    if (resume.length + jobDescription.length + projectNotes.length > 30000) {
      return NextResponse.json({ error: "The combined input is too long. Keep it under 30,000 characters for this MVP." }, { status: 400 });
    }

    const prompt = `You are VivaCheck, a rigorous but fair technical interviewer for early-career candidates.

Analyse the resume against the job description. Return only the highest-value 3-4 resume claims an interviewer is likely to probe. Keep every field concise because the interface is intentionally scannable.

RULES:
- Risk means "worth preparing for", not "false" or "bad".
- Never invent experience, metrics, tools, responsibilities or project details.
- resumeQuote must be a short, exact quote from the resume.
- evidenceSnippet must be an exact, short quote from the resume or project notes. If no detail exists, say: "No supporting detail provided."
- whyProbe: one plain-English sentence, maximum 20 words. State the specific reason the claim may be challenged.
- overallAssessment: maximum 2 short sentences / 35 words total. No generic praise.
- focusAreas: 2-3 short labels, not sentences.
- questions: 1-2 crisp, spoken interview questions. Avoid trivia and avoid multi-part question chains.
- Prefer concrete implementation, ownership, data flow, debugging and trade-offs.
- openingQuestion: one natural question based on the most important claim.

CANDIDATE RESUME:
${resume}

JOB DESCRIPTION:
${jobDescription}

OPTIONAL PROJECT NOTES (candidate-provided context, not independently verified):
${projectNotes || "Not provided."}

Return only the requested structured JSON. Be specific, direct and brief.`

    const result = await generateJSON<AnalysisResult>(prompt, schema);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error while analysing the resume.";
    const status = message.includes("GEMINI_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
