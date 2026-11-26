import { NextResponse } from "next/server";
import { generateJSON } from "@/lib/ai";
import { retrieveEvidence } from "@/lib/retrieval";
import type { AnswerEvaluation, InterviewTurn, RiskItem } from "@/lib/types";

export const runtime = "nodejs";

const schema = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 1, maximum: 5 },
    verdict: { type: "string", enum: ["strong", "partial", "weak"] },
    strengths: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 2 },
    gaps: { type: "array", items: { type: "string" }, minItems: 0, maxItems: 2 },
    evidenceAssessment: { type: "string" },
    nextQuestion: { anyOf: [{ type: "string" }, { type: "null" }] },
    nextQuestionFocus: { anyOf: [{ type: "string" }, { type: "null" }] },
    interviewComplete: { type: "boolean" },
    overallSummary: { type: "string" },
    topRecommendations: { type: "array", items: { type: "string" }, minItems: 0, maxItems: 3 },
  },
  required: ["score", "verdict", "strengths", "gaps", "evidenceAssessment", "nextQuestion", "nextQuestionFocus", "interviewComplete", "overallSummary", "topRecommendations"],
  additionalProperties: false,
};

type RequestBody = {
  resume?: string;
  jobDescription?: string;
  projectNotes?: string;
  currentQuestion?: string;
  answer?: string;
  turns?: InterviewTurn[];
  riskItems?: RiskItem[];
  turnNumber?: number;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as RequestBody;
    const resume = body.resume?.trim() ?? "";
    const jobDescription = body.jobDescription?.trim() ?? "";
    const projectNotes = body.projectNotes?.trim() ?? "";
    const currentQuestion = body.currentQuestion?.trim() ?? "";
    const answer = body.answer?.trim() ?? "";
    const turns = Array.isArray(body.turns) ? body.turns : [];
    const riskItems = Array.isArray(body.riskItems) ? body.riskItems : [];
    const turnNumber = Number.isInteger(body.turnNumber) ? Number(body.turnNumber) : turns.length + 1;

    if (!resume || !currentQuestion || answer.length < 12) {
      return NextResponse.json({ error: "Please provide the interview answer (at least 12 characters)." }, { status: 400 });
    }
    if (answer.length > 5000) {
      return NextResponse.json({ error: "Keep each answer under 5,000 characters." }, { status: 400 });
    }

    const corpus = [resume, projectNotes].filter(Boolean).join("\n\n");
    const retrieved = retrieveEvidence(corpus, `${currentQuestion}\n${answer}`, 5);
    const isLastPlannedTurn = turnNumber >= 5;

    const prompt = `You are VivaCheck, a demanding but constructive technical interviewer. Evaluate the candidate's latest answer and choose one useful next move.

KEEP IT CONCISE. The interface shows a compact summary first and hides extra detail behind a disclosure.

EVALUATION RULES:
- Judge the answer against the question, role and candidate-provided evidence.
- Reward clear reasoning, implementation detail, trade-offs, debugging and ownership. Do not reward unexplained buzzwords.
- Do not penalise details the question did not ask for.
- Never invent project facts. Mark unsupported claims as "not supported by supplied notes", not false.
- evidenceAssessment: maximum 22 words. Say whether the answer is supported by the supplied material, goes beyond it, or conflicts with it. No external verification claims.
- Score 1-5: 1 incorrect/evasive, 2 shallow, 3 partly sound, 4 strong, 5 precise and technically grounded.
- strengths: 1-2 short, answer-specific points. gaps: 0-2 short, actionable points. Avoid generic advice.
- Ask at most ONE follow-up. It must target the weakest important part of this answer, not repeat the original question.
- At turn 5 or later, end the interview: interviewComplete=true, nextQuestion=null. overallSummary max 40 words. topRecommendations 2-3 short, actionable items.
- Before turn 5, normally continue with one concise spoken follow-up. If ending early, explain briefly and provide recommendations.
- When continuing, overallSummary and topRecommendations should be empty.

ROLE:
${jobDescription}

RESUME:
${resume}

PROJECT NOTES:
${projectNotes || "Not provided."}

RESUME RISK ITEMS:
${JSON.stringify(riskItems)}

RETRIEVED EVIDENCE (lexical matches from candidate-provided material only):
${retrieved.length ? retrieved.map((chunk, index) => `[Evidence ${index + 1}] ${chunk}`).join("\n") : "No matching evidence retrieved."}

INTERVIEW HISTORY:
${turns.map((turn, index) => `Turn ${index + 1} | Q: ${turn.question} | A: ${turn.answer} | Score: ${turn.evaluation.score}/5 | Gaps: ${turn.evaluation.gaps.join("; ")}`).join("\n") || "This is the first answer."}

CURRENT TURN: ${turnNumber} of 5
QUESTION:
${currentQuestion}

CANDIDATE ANSWER:
${answer}

Return only the requested structured JSON. Be direct, fair and brief.`

    const result = await generateJSON<AnswerEvaluation>(prompt, schema);
    if (isLastPlannedTurn) {
      result.interviewComplete = true;
      result.nextQuestion = null;
    }
    return NextResponse.json({ ...result, retrievedEvidence: retrieved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error while evaluating your answer.";
    const status = message.includes("GEMINI_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
