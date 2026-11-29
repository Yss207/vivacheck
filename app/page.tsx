"use client";

import Image from "next/image";
import VoiceAnswerInput from "./VoiceAnswerInput";
import { useMemo, useRef, useState } from "react";
import type { AnalysisResult, AnswerEvaluation, InterviewTurn, RiskItem } from "@/lib/types";

type WorkflowStage = "setup" | "radar" | "interview" | "report";
type Stage = "landing" | WorkflowStage;
type FormState = { resume: string; jobDescription: string; projectNotes: string };

const SAMPLE: FormState = {
  resume: `PROJECTS\nVisualizeIT — Interactive Simulations that bring Engineering to Life\n• Built a web-based learning platform with syllabus-focused interactive simulations for engineering students.\n• Owned the Operating Systems simulations end-to-end, pairing each simulation with prerequisite concept explanations.\n• Implemented Google and email authentication using Auth.js and bcrypt.\n• Built bookmarks, progress tracking and a searchable simulation library backed by Supabase SQL.\n• Tested authentication flows and simulations end-to-end using Selenium.\n\nINTERNSHIP\nFull Stack Web Development Intern — Edunet Foundation\n• Built a MERN-stack recipe-sharing platform with user-facing features and REST API integration.`,
  jobDescription: `AI + Fullstack Intern\n• Build AI-native applications that combine frontend, backend and model integrations.\n• Develop APIs that connect LLMs to user-facing applications.\n• Implement retrieval-augmented generation (RAG) and AI agents in application workflows.\n• Work with React, TypeScript, Node.js and modern databases.\n• Write maintainable code, debug issues and explain technical decisions.`,
  projectNotes: `VisualizeIT was a final-year team project. I owned the Operating Systems simulation work end-to-end. The platform used React/Next.js concepts, JavaScript/TypeScript, Supabase SQL and Auth.js. Authentication supported Google login and email login; bcrypt was used for password hashing. Student features included bookmarks, progress tracking and a searchable simulation library. Selenium was used for end-to-end testing.`,
};

const EMPTY_FORM: FormState = { resume: "", jobDescription: "", projectNotes: "" };
const STAGES: WorkflowStage[] = ["setup", "radar", "interview", "report"];
const STAGE_LABELS = ["Your details", "Risk review", "Interview", "Summary"];

function labelCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function riskClass(level: string) {
  return `risk-pill risk-${level}`;
}

type ParsedDocument = {
  text: string;
  format: "PDF" | "DOCX" | "TXT";
  pages?: number;
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PDF_PAGES = 40;

async function extractDocumentText(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("That file is larger than 5 MB. Please use a smaller document.");
  }

  const extension = file.name.toLowerCase().split(".").pop();
  let rawText = "";
  let pages: number | undefined;
  let format: ParsedDocument["format"];

  if (extension === "txt") {
    format = "TXT";
    rawText = await file.text();
  } else if (extension === "docx") {
    format = "DOCX";
    const mammothModule = await import("mammoth");
    const mammothApi = mammothModule as unknown as {
      extractRawText?: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
      default?: { extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }> };
    };
    const extractRawText = mammothApi.extractRawText ?? mammothApi.default?.extractRawText;
    if (!extractRawText) throw new Error("The DOCX parser could not be loaded. Please try again.");
    const result = await extractRawText({ arrayBuffer: await file.arrayBuffer() });
    rawText = result.value;
  } else if (extension === "pdf") {
    format = "PDF";
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;
    pages = pageCount;

    if (pageCount > MAX_PDF_PAGES) {
      await loadingTask.destroy();
      throw new Error(`This PDF has ${pageCount} pages. The current limit is ${MAX_PDF_PAGES} pages.`);
    }

    const pageTexts: string[] = [];
    try {
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        let pageText = "";
        for (const item of content.items) {
          if (!("str" in item)) continue;
          pageText += item.str;
          pageText += item.hasEOL ? "\n" : " ";
        }
        pageTexts.push(pageText);
      }
    } finally {
      await loadingTask.destroy();
    }
    rawText = pageTexts.join("\n\n");
  } else {
    throw new Error("Unsupported file type. Upload a PDF, DOCX or TXT file.");
  }

  const text = rawText
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  if (text.length < 40) {
    if (format === "PDF") {
      throw new Error("We couldn't find selectable text in this PDF. It may be scanned or image-based; OCR isn't included yet. Try a text-based PDF or paste the text instead.");
    }
    throw new Error("We couldn't extract enough text from that file. Please check it or paste the text instead.");
  }

  return { text, format, pages };
}

type DocumentInputProps = {
  id: string;
  label: string;
  helper: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onParsingChange: (isParsing: boolean) => void;
};

function DocumentInput({ id, label, helper, placeholder, value, onChange, onParsingChange }: DocumentInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileInfo, setFileInfo] = useState<{ name: string; format: ParsedDocument["format"]; pages?: number } | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [parseError, setParseError] = useState("");

  async function handleFile(file?: File) {
    if (!file) return;
    setParseError("");
    setIsParsing(true);
    onParsingChange(true);
    try {
      const parsed = await extractDocumentText(file);
      onChange(parsed.text);
      setFileInfo({ name: file.name, format: parsed.format, pages: parsed.pages });
      setPasteOpen(false);
      setPreviewOpen(false);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : "We couldn't read that file.");
    } finally {
      setIsParsing(false);
      onParsingChange(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function clearFile() {
    setFileInfo(null);
    setParseError("");
    setPreviewOpen(false);
    setPasteOpen(true);
    onChange("");
  }

  return (
    <div className="field-block document-field">
      <div className="field-heading">
        <label htmlFor={id}>{label}</label>
        <span className="field-required">Required</span>
      </div>

      <input
        ref={inputRef}
        className="visually-hidden-file-input"
        type="file"
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        aria-label={`Upload ${label.toLowerCase()}`}
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      <div
        className={`document-dropzone ${isDragging ? "is-dragging" : ""} ${isParsing ? "is-parsing" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
        onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          void handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        <span className="document-upload-icon" aria-hidden="true">↑</span>
        <div className="document-drop-copy">
          <strong>{isParsing ? "Reading your document…" : "Drop a file here or browse"}</strong>
          <span>PDF, DOCX or TXT · Up to 5 MB</span>
        </div>
        <button type="button" className="document-browse-button" onClick={() => inputRef.current?.click()} disabled={isParsing}>
          {isParsing ? "Reading" : "Choose file"}
        </button>
      </div>

      {fileInfo && (
        <div className="document-file-card">
          <span className={`document-file-badge file-${fileInfo.format.toLowerCase()}`}>{fileInfo.format}</span>
          <div className="document-file-meta">
            <strong title={fileInfo.name}>{fileInfo.name}</strong>
            <span>{fileInfo.pages ? `${fileInfo.pages} pages · ` : ""}{value.length.toLocaleString()} characters extracted</span>
          </div>
          <button type="button" className="document-remove-button" onClick={clearFile}>Remove</button>
        </div>
      )}

      {parseError && <p className="document-error" role="alert">{parseError}</p>}

      {fileInfo && (
        <details className="document-preview" open={previewOpen} onToggle={(event) => setPreviewOpen(event.currentTarget.open)}>
          <summary>Preview extracted text</summary>
          <pre>{value.slice(0, 3500)}{value.length > 3500 ? "\n\n… Preview shortened. The full extracted text will be analysed." : ""}</pre>
        </details>
      )}

      <details className="paste-fallback" open={pasteOpen} onToggle={(event) => setPasteOpen(event.currentTarget.open)}>
        <summary>{fileInfo ? "Edit or replace with pasted text" : "Or paste text instead"}</summary>
        <textarea
          id={id}
          className={`text-input ${id === "resume" ? "resume-input" : "jd-input"}`}
          placeholder={placeholder}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setParseError("");
            if (fileInfo) setFileInfo(null);
          }}
        />
        <div className="field-footer"><span>{helper}</span><span>{value.length.toLocaleString()} characters</span></div>
      </details>
      {!pasteOpen && fileInfo && <div className="document-field-footer"><span>{helper}</span><span>{value.length.toLocaleString()} characters extracted</span></div>}
    </div>
  );
}

export default function Home() {
  const [stage, setStage] = useState<Stage>("landing");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [latestEvaluation, setLatestEvaluation] = useState<AnswerEvaluation | null>(null);
  const [finalEvaluation, setFinalEvaluation] = useState<AnswerEvaluation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadResetKey, setUploadResetKey] = useState(0);
  const [parsingFields, setParsingFields] = useState<string[]>([]);

  const averageScore = useMemo(() => {
    if (!turns.length) return 0;
    return turns.reduce((sum, turn) => sum + turn.evaluation.score, 0) / turns.length;
  }, [turns]);

  function updateField(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateParsingField(id: string, isParsing: boolean) {
    setParsingFields((current) => isParsing
      ? (current.includes(id) ? current : [...current, id])
      : current.filter((field) => field !== id));
  }

  async function analyzeResume() {
    setError("");
    if (form.resume.length + form.jobDescription.length + form.projectNotes.length > 30000) {
      setError("Your resume, job description and project notes exceed the 30,000-character limit. Shorten one of the inputs and try again.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not analyse this resume.");
      setAnalysis(data as AnalysisResult);
      setCurrentQuestion("");
      setAnswer("");
      setTurns([]);
      setLatestEvaluation(null);
      setFinalEvaluation(null);
      setStage("radar");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function startInterview() {
    if (!analysis) return;
    // Preserve an in-progress or completed interview when returning from an earlier stage.
    // Only initialise the opening question when the interview has not started yet.
    if (!currentQuestion) {
      setCurrentQuestion(analysis.openingQuestion);
      setAnswer("");
      setLatestEvaluation(null);
    }
    setError("");
    setStage("interview");
  }

  async function submitAnswer() {
    if (!analysis || !currentQuestion || answer.trim().length < 12) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          currentQuestion,
          answer: answer.trim(),
          turns,
          riskItems: analysis.riskItems,
          turnNumber: turns.length + 1,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not evaluate your answer.");

      const evaluation = data as AnswerEvaluation;
      const nextTurns = [...turns, { question: currentQuestion, answer: answer.trim(), evaluation }];
      setTurns(nextTurns);
      setLatestEvaluation(evaluation);
      setAnswer("");

      if (evaluation.interviewComplete || nextTurns.length >= 5 || !evaluation.nextQuestion) {
        setFinalEvaluation(evaluation);
        setStage("report");
      } else {
        setCurrentQuestion(evaluation.nextQuestion);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function startOver() {
    setStage("setup");
    setAnalysis(null);
    setCurrentQuestion("");
    setAnswer("");
    setTurns([]);
    setLatestEvaluation(null);
    setFinalEvaluation(null);
    setError("");
  }

  const maxReachedStageIndex = finalEvaluation ? 3 : currentQuestion ? 2 : analysis ? 1 : 0;

  function canVisitStage(target: WorkflowStage) {
    if (target === "setup") return true;
    if (target === "radar") return Boolean(analysis);
    if (target === "interview") return Boolean(analysis && currentQuestion);
    return Boolean(analysis && finalEvaluation);
  }

  function navigateToStage(target: WorkflowStage) {
    if (!canVisitStage(target)) return;
    setError("");
    setStage(target);
  }

  if (stage === "landing") {
    return <Landing onStart={() => setStage("setup")} />;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setStage("landing")} aria-label="VivaCheck home">
          <span className="brand-mark">v</span>
          <span>VivaCheck</span>
        </button>
        <div className="topbar-meta"><span className="topbar-indicator" /> Resume-based interview practice <button className="topbar-back" onClick={() => setStage("landing")}>Overview</button></div>
      </header>

      <div className="page-wrap">
        <section className="page-heading">
          <div>
            <div className="eyebrow">TECHNICAL INTERVIEW PREP</div>
            <h1>Know what your resume<br className="desktop-break" /> can withstand.</h1>
            <p className="intro-copy">Find the claims an interviewer may challenge. Then practise defending them.</p>
          </div>
          <div className="heading-note"><span className="note-icon">↳</span><span>Grounded in your resume<br />and project details.</span></div>
        </section>

        <nav className="stage-nav" aria-label="Your progress">
          {STAGES.map((item, index) => {
            const available = canVisitStage(item);
            const completed = index < maxReachedStageIndex;
            return (
              <button
                type="button"
                className={`stage-item ${stage === item ? "active" : ""} ${completed ? "complete" : ""}`}
                key={item}
                onClick={() => navigateToStage(item)}
                disabled={!available}
                aria-current={stage === item ? "step" : undefined}
                aria-label={`${available ? "Go to" : "Complete the previous step to unlock"} ${STAGE_LABELS[index]}`}
                title={available ? `Return to ${STAGE_LABELS[index]}` : "Complete the previous step to unlock this section"}
                style={{
                  appearance: "none",
                  background: "transparent",
                  border: 0,
                  color: "inherit",
                  font: "inherit",
                  textAlign: "left",
                  padding: 0,
                  cursor: available ? "pointer" : "not-allowed",
                  opacity: available ? 1 : 0.48,
                }}
              >
                <span className="stage-index">{completed ? "✓" : `0${index + 1}`}</span>
                <span>{STAGE_LABELS[index]}</span>
              </button>
            );
          })}
        </nav>

        {error && <div className="error-banner" role="alert"><span>!</span>{error}</div>}

        <section className="setup-layout" hidden={stage !== "setup"} style={stage !== "setup" ? { display: "none" } : undefined}>
            <div className="panel form-panel">
              <div className="panel-heading">
                <div><div className="section-kicker">START HERE</div><h2>Give us the context.</h2></div>
                <button className="quiet-button" onClick={() => { setForm(SAMPLE); setUploadResetKey((key) => key + 1); setParsingFields([]); setError(""); }} disabled={parsingFields.length > 0}>Load sample</button>
              </div>

              <DocumentInput
                key={`resume-${uploadResetKey}`}
                id="resume"
                label="Your resume"
                helper="Include projects, experience and skills."
                placeholder="Paste your resume text here…"
                value={form.resume}
                onChange={(value) => updateField("resume", value)}
                onParsingChange={(isParsing) => updateParsingField("resume", isParsing)}
              />

              <DocumentInput
                key={`jd-${uploadResetKey}`}
                id="jd"
                label="Job description"
                helper="We'll prioritise what matters for this role."
                placeholder="Paste the job description you are preparing for…"
                value={form.jobDescription}
                onChange={(value) => updateField("jobDescription", value)}
                onParsingChange={(isParsing) => updateParsingField("jobDescription", isParsing)}
              />

              <details className="optional-context">
                <summary>+ Add project context <span>Optional, but useful</span></summary>
                <textarea id="notes" className="text-input notes-input" aria-label="Project notes" placeholder="What did you personally build? Add architecture, technical choices or bugs you solved…" value={form.projectNotes} onChange={(e) => updateField("projectNotes", e.target.value)} />
              </details>

              <div className="form-actions">
                <p><span className="privacy-symbol">⌑</span> Uploaded files are read in your browser. Resume, JD and project text are sent to Gemini when you analyse.</p>
                <button className="primary-button" onClick={analyzeResume} disabled={loading || parsingFields.length > 0 || form.resume.trim().length < 80 || form.jobDescription.trim().length < 40}>
                  {loading ? <><span className="spinner" /> Analysing</> : parsingFields.length > 0 ? <>Reading document…</> : <>Analyse my resume <span>→</span></>}
                </button>
              </div>
            </div>

            <aside className="setup-aside">
              <div className="aside-card method-card">
                <div className="aside-eyebrow">HOW IT WORKS</div>
                <h3>Preparation built around your work.</h3>
                <div className="method-step"><span>01</span><div><strong>Spot weak claims</strong><p>Find vague or role-critical statements.</p></div></div>
                <div className="method-step"><span>02</span><div><strong>Get challenged</strong><p>Answer follow-ups that adapt to you.</p></div></div>
                <div className="method-step"><span>03</span><div><strong>Know what to fix</strong><p>Leave with a short prep plan.</p></div></div>
              </div>
              <div className="aside-footnote"><span className="footnote-mark">“</span><p>The goal isn't to sound impressive. It's to explain what you actually built.</p></div>
            </aside>
          </section>

        {analysis && (
          <section className="results-layout" hidden={stage !== "radar"} style={stage !== "radar" ? { display: "none" } : undefined}>
            <div className="panel results-panel">
              <div className="panel-heading results-heading">
                <div><div className="section-kicker">YOUR DIAGNOSTIC</div><h2>Claims worth preparing for.</h2></div>
                <span className={riskClass(analysis.alignment)}>{labelCase(analysis.alignment)} match</span>
              </div>
              <p className="summary-copy">{analysis.overallAssessment}</p>
              <div className="risk-list">
                {analysis.riskItems.slice(0, 4).map((item, index) => <RiskCard item={item} index={index} key={item.id} />)}
              </div>
              {analysis.focusAreas.length > 0 && <div className="focus-area"><span className="field-caption">FOCUS AREAS</span><div className="focus-tags">{analysis.focusAreas.slice(0, 3).map((area) => <span key={area}>{area}</span>)}</div></div>}
              <div className="results-actions">
                <button className="quiet-button" onClick={() => setStage("setup")}>Edit details</button>
                <button className="primary-button" onClick={startInterview}>Start interview <span>→</span></button>
              </div>
            </div>
            <aside className="results-aside">
              <div className="aside-card role-card">
                <div className="aside-eyebrow">TARGET ROLE</div>
                <h3>{analysis.roleTitle || "Your target role"}</h3>
                <p>{analysis.riskItems.length} claims selected for a focused interview.</p>
              </div>
              <div className="aside-card note-card"><strong>Risk isn't a verdict.</strong><p>It means the claim is important or could use a clearer explanation. It doesn't mean the claim is false.</p></div>
            </aside>
          </section>
        )}

        {analysis && currentQuestion && (
          <section className="interview-layout" hidden={stage !== "interview"} style={stage !== "interview" ? { display: "none" } : undefined}>
            <div className="panel interview-panel">
              <div className="interview-heading">
                <div><div className="section-kicker">LIVE INTERVIEW</div><h2>Take your time. Be precise.</h2></div>
                <div className="question-count"><strong>{String(turns.length + 1).padStart(2, "0")}</strong><span>of 05</span></div>
              </div>

              {latestEvaluation && <FeedbackSummary evaluation={latestEvaluation} />}

              {turns.length > 0 && (
                <details className="turn-review interview-history">
                  <summary>
                    <span className="turn-number">↶</span>
                    <span className="turn-question">Review previous answers ({turns.length})</span>
                    <span className="verdict">{averageScore.toFixed(1)}/5 avg.</span>
                  </summary>
                  <div className="interview-history-list">
                    {turns.map((turn, index) => (
                      <div className="interview-history-item" key={`${index}-${turn.question}`}>
                        <span className="field-caption">QUESTION 0{index + 1}</span>
                        <p><strong>{turn.question}</strong></p>
                        <span className="field-caption">YOUR ANSWER</span>
                        <p>{turn.answer}</p>
                        <p>{turn.evaluation.evidenceAssessment}</p>
                        <span className={`verdict verdict-${turn.evaluation.verdict}`}>{turn.evaluation.score}/5</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <div className="question-card">
                <div className="question-meta"><span className="interviewer-avatar">V</span><span>VIVACHECK <i>·</i> INTERVIEWER</span><span className="live-indicator"><b /> LIVE</span></div>
                <h3>{currentQuestion}</h3>
              </div>

              {finalEvaluation ? (
                <div className="aside-card note-card" role="status">
                  <strong>Interview completed</strong>
                  <p>This session is in review mode. Your answers and feedback are preserved in the summary and the history above.</p>
                </div>
              ) : (
                <div className="answer-block">
                  <div className="field-heading"><label htmlFor="answer">Your answer</label><span className="answer-hint">Be specific. No need to sound rehearsed.</span></div>
                  <VoiceAnswerInput
                    value={answer}
                    onChange={setAnswer}
                    onSubmit={submitAnswer}
                    disabled={loading}
                    language="en-IN"
                  />
                </div>
              )}
            </div>

            <aside className="interview-sidebar">
              <div className="aside-card session-card">
                <div className="aside-eyebrow">SESSION PROGRESS</div>
                <div className="session-count"><strong>{turns.length}</strong><span>/ 5 answered</span></div>
                <div className="session-track">{Array.from({ length: 5 }).map((_, i) => <i className={i < turns.length ? "filled" : ""} key={i} />)}</div>
                <p>Each follow-up responds to your previous answer.</p>
              </div>
              <div className="aside-card spotlight-card">
                <div className="aside-eyebrow">IN THIS INTERVIEW</div>
                {analysis.riskItems.slice(0, 3).map((item) => <div className="spotlight-item" key={item.id}><span className={`spotlight-dot ${item.riskLevel}`} />{item.title}</div>)}
              </div>
            </aside>
          </section>
        )}

        {analysis && finalEvaluation && (
          <section className="report-layout" hidden={stage !== "report"} style={stage !== "report" ? { display: "none" } : undefined}>
            <div className="panel report-hero">
              <div className="section-kicker">SESSION COMPLETE</div>
              <div className="report-hero-row"><div><h2>Your interview, reviewed.</h2><p>{finalEvaluation.overallSummary || "Your session is complete. Use the priorities below to prepare for the real interview."}</p></div><div className="score-block"><strong>{averageScore.toFixed(1)}</strong><span>AVERAGE / 5</span></div></div>
              <div className="report-stats">
                <div><strong>{turns.length}</strong><span>Answers</span></div>
                <div><strong>{turns.filter((turn) => turn.evaluation.verdict === "strong").length}</strong><span>Strong</span></div>
                <div><strong>{turns.filter((turn) => turn.evaluation.verdict === "weak").length}</strong><span>Needs work</span></div>
              </div>
            </div>

            <div className="report-columns">
              <div className="panel report-priorities">
                <div className="section-kicker">WHAT TO DO NEXT</div>
                <h3>Three things to prepare.</h3>
                {(finalEvaluation.topRecommendations.length ? finalEvaluation.topRecommendations : analysis.focusAreas).slice(0, 3).map((item, index) => <div className="priority-row" key={index}><span>0{index + 1}</span><p>{item}</p></div>)}
              </div>
              <div className="panel report-review">
                <div className="section-kicker">ANSWER REVIEW</div>
                <h3>Where your answers landed.</h3>
                {turns.map((turn, index) => <details className="turn-review" key={`${index}-${turn.question}`}>
                  <summary><span className="turn-number">0{index + 1}</span><span className="turn-question">{turn.question}</span><span className={`verdict verdict-${turn.evaluation.verdict}`}>{turn.evaluation.score}/5</span></summary>
                  <p>{turn.evaluation.evidenceAssessment}</p>
                  {turn.evaluation.gaps.slice(0, 2).map((gap, i) => <div className="review-gap" key={i}>↳ {gap}</div>)}
                </details>)}
              </div>
            </div>
            <div className="report-bottom"><p>Use the weak spots as a revision list, not as a judgement.</p><button className="primary-button" onClick={startOver}>Run another interview <span>→</span></button></div>
          </section>
        )}

        <footer className="footer"><span>VIVACHECK <i>·</i> BUILT AROUND YOUR WORK</span><span>INTERVIEW PRACTICE, NOT A READINESS CERTIFICATE</span></footer>
      </div>
    </main>
  );
}


function Landing({ onStart }: { onStart: () => void }) {
  const steps = [
    {
      number: "01",
      title: "Bring your resume & target role",
      description: "Paste your resume and the job description. Add project context so the questions reflect what you actually worked on.",
      image: "/images/step-context.svg",
      alt: "Resume and job description documents ready to review",
      tone: "lavender",
    },
    {
      number: "02",
      title: "See where you could be challenged",
      description: "Get a focused risk radar that surfaces vague, important or role-critical claims worth preparing for.",
      image: "/images/step-radar.svg",
      alt: "Radar graphic with high, medium and low preparation priorities",
      tone: "blue",
    },
    {
      number: "03",
      title: "Face the follow-up questions",
      description: "Answer one question at a time. Follow-ups adapt to your responses instead of moving through a generic list.",
      image: "/images/step-interview.svg",
      alt: "Friendly AI interviewer and conversational question bubbles",
      tone: "peach",
    },
    {
      number: "04",
      title: "Leave with a clear prep plan",
      description: "Review what went well, where your answers lacked depth, and the three areas to work on next.",
      image: "/images/step-plan.svg",
      alt: "Progress report with a completion score and checked next steps",
      tone: "mint",
    },
  ];

  return (
    <main className="landing-shell">
      <header className="landing-nav">
        <a className="landing-brand" href="#top" aria-label="VivaCheck home">
          <span className="brand-mark">v</span><span>VivaCheck</span>
        </a>
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#why-vivacheck">Why VivaCheck</a>
        </nav>
        <button className="landing-nav-cta" onClick={onStart}>Get started <span>↗</span></button>
      </header>

      <section className="landing-hero" id="top">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="hero-eyebrow"><span className="eyebrow-spark">✳</span> AI interview prep, built around your work</div>
            <h1>Don&apos;t just list skills.<br /><span>Be ready to defend them.</span></h1>
            <p className="hero-description">VivaCheck studies your resume and the role you want, finds the claims an interviewer may probe, then puts you through a focused practice interview.</p>
            <div className="hero-actions">
              <button className="hero-primary" onClick={onStart}>Start preparing <span>→</span></button>
              <a className="hero-secondary" href="#how-it-works"><span className="play-mark">↓</span> See how it works</a>
            </div>
            <div className="hero-points">
              <div><span className="hero-point-icon">◎</span><span>Questions from<br />your resume</span></div>
              <div><span className="hero-point-icon">↗</span><span>Adaptive<br />follow-ups</span></div>
              <div><span className="hero-point-icon">▥</span><span>Focused<br />feedback</span></div>
            </div>
          </div>
          <div className="hero-visual-wrap">
            <div className="hero-visual-glow" />
            <div className="hero-visual-card">
              <img
                src="https://images.pexels.com/photos/22046198/pexels-photo-22046198.jpeg?cs=srgb&dl=pexels-silverkblack-22046198.jpg&fm=jpg"
                alt="Professional reviewing work on a laptop at a desk in a modern office"
                width={1920}
                height={1080}
                fetchPriority="high"
                loading="eager"
                className="hero-visual-image"
              />
              <div className="hero-visual-caption"><span className="caption-pulse" /> Prepare to explain the work behind your resume</div>
              <a className="hero-photo-credit" href="https://www.pexels.com/photo/young-man-using-a-laptop-in-a-modern-office-22046198/" target="_blank" rel="noreferrer">Photo by Vitaly Gariev / Pexels</a>
            </div>
            <div className="floating-note"><span className="floating-note-icon">✓</span><span><strong>Not another question bank</strong><small>Questions tied to your experience</small></span></div>
          </div>
        </div>
        <div className="hero-bottom-line"><span>BUILT FOR THE INTERVIEW BEHIND THE RESUME</span><span>PREPARE WITH PURPOSE <i>↘</i></span></div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-intro">
          <span className="section-pill">How it works</span>
          <h2>From resume to <em>ready to explain.</em></h2>
          <p>Four focused steps. No endless question banks, no memorised scripts.</p>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className={`step-card step-${step.tone}`} key={step.number}>
              <div className="step-card-top"><span className="step-number">{step.number}</span><span className="step-arrow">↗</span></div>
              <div className="step-image-wrap">
                <Image src={step.image} alt={step.alt} width={560} height={316} className="step-image" />
              </div>
              <div className="step-copy">
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="steps-cta-row">
          <p>Ready to find out how well your resume holds up?</p>
          <button className="steps-cta" onClick={onStart}>Start your interview prep <span>→</span></button>
        </div>
      </section>

      <section className="why-section" id="why-vivacheck">
        <div className="why-heading">
          <span className="section-pill section-pill-light">Why VivaCheck</span>
          <h2>Practice the questions <em>that matter to your story.</em></h2>
        </div>
        <div className="why-grid">
          <article className="why-card"><span className="why-icon">01</span><h3>Your resume sets the agenda.</h3><p>Questions are shaped by your experience and target role, not pulled from a one-size-fits-all list.</p></article>
          <article className="why-card"><span className="why-icon">02</span><h3>Your answers shape what comes next.</h3><p>When an answer is vague, the interviewer can dig deeper. When it is clear, the conversation moves on.</p></article>
          <article className="why-card"><span className="why-icon">03</span><h3>Feedback turns into next steps.</h3><p>See what you explained well, what needs more depth, and what to prepare before the real conversation.</p></article>
        </div>
        <div className="why-footnote"><span>✳</span> AI-generated feedback is a practice aid, not a hiring prediction or a guarantee of interview performance.</div>
      </section>

      <section className="final-cta">
        <div><span className="final-cta-kicker">YOUR NEXT INTERVIEW STARTS HERE</span><h2>Know your story.<br /><em>Defend your work.</em></h2></div>
        <button className="final-cta-button" onClick={onStart}>Prepare with VivaCheck <span>→</span></button>
      </section>

      <footer className="landing-footer"><a className="landing-footer-brand" href="#top">VivaCheck</a><span>Built around your work, not a generic script.</span><span>INTERVIEW PRACTICE, NOT A READINESS CERTIFICATE</span></footer>
    </main>
  );
}

function RiskCard({ item, index }: { item: RiskItem; index: number }) {
  return (
    <article className="risk-card">
      <div className="risk-card-top">
        <span className="risk-index">0{index + 1}</span>
        <div className="risk-title-wrap"><div className="risk-title-row"><h3>{item.title}</h3><span className={riskClass(item.riskLevel)}>{labelCase(item.riskLevel)} priority</span></div>
          <p className="risk-reason">{item.whyProbe}</p>
        </div>
      </div>
      <details className="risk-details">
        <summary>See resume evidence and sample questions</summary>
        <blockquote>“{item.resumeQuote}”</blockquote>
        <p className="evidence-copy"><strong>Supporting detail</strong> {item.evidenceSnippet}</p>
        <div className="sample-questions"><strong>Likely questions</strong>{item.questions.slice(0, 2).map((question, i) => <p key={i}>{question}</p>)}</div>
      </details>
    </article>
  );
}

function FeedbackSummary({ evaluation }: { evaluation: AnswerEvaluation }) {
  return (
    <div className="feedback-summary">
      <div className={`feedback-score score-${evaluation.verdict}`}><strong>{evaluation.score}</strong><span>/ 5</span></div>
      <div className="feedback-main">
        <div className="feedback-title-row"><strong>{labelCase(evaluation.verdict)} answer</strong><span>Previous answer</span></div>
        <p>{evaluation.evidenceAssessment}</p>
        <details className="feedback-details">
          <summary>See what worked and what to improve</summary>
          <div className="feedback-detail-grid">
            <div><strong>What worked</strong>{evaluation.strengths.slice(0, 2).map((item, i) => <p key={i}>{item}</p>)}</div>
            <div><strong>Improve next time</strong>{evaluation.gaps.slice(0, 2).map((item, i) => <p key={i}>{item}</p>)}</div>
          </div>
        </details>
      </div>
    </div>
  );
}
