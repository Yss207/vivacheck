export type RiskLevel = "high" | "medium" | "low";

export type RiskItem = {
  id: string;
  title: string;
  resumeQuote: string;
  riskLevel: RiskLevel;
  jdRelevance: RiskLevel;
  whyProbe: string;
  evidenceSnippet: string;
  questions: string[];
};

export type AnalysisResult = {
  roleTitle: string;
  overallAssessment: string;
  alignment: RiskLevel;
  focusAreas: string[];
  riskItems: RiskItem[];
  openingQuestion: string;
};

export type AnswerEvaluation = {
  score: number;
  verdict: "strong" | "partial" | "weak";
  strengths: string[];
  gaps: string[];
  evidenceAssessment: string;
  nextQuestion: string | null;
  nextQuestionFocus: string | null;
  interviewComplete: boolean;
  overallSummary: string;
  topRecommendations: string[];
};

export type InterviewTurn = {
  question: string;
  answer: string;
  evaluation: AnswerEvaluation;
};
