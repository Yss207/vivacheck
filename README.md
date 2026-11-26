# VivaCheck

**Don't just list skills. Be ready to defend them.**

VivaCheck is an AI-powered interview practice tool for early-career candidates. It compares a resume with a target job description, highlights claims an interviewer may probe, and runs a short adaptive technical interview based on the candidate's own experience.

Instead of generating a generic list of interview questions, VivaCheck starts with what the candidate says they have done—and asks them to explain it.

## What it does

1. **Bring your context** — Add a resume and job description, plus optional project notes. Paste text or upload a PDF, DOCX, or TXT file.
2. **Find the gaps** — Get a focused Resume Risk Radar showing claims that may need clearer evidence, ownership, implementation detail, or technical depth.
3. **Face the follow-ups** — Complete a short interview in which the next question responds to the previous answer. The current interview is capped at five turns.
4. **Leave with a prep plan** — Review a score out of five for each answer, concise strengths and gaps, evidence feedback, and preparation recommendations.

## Features

- Resume-to-job-description analysis using Google's Gemini API.
- Claim-level risk review with short, role-relevant questions.
- PDF, DOCX, and TXT uploads for both the resume and job description.
- Browser-side document text extraction and a text preview before analysis.
- Manual paste remains available as an alternative to uploading.
- Optional project notes to give the interviewer more context.
- Adaptive follow-up questions based on the candidate's responses.
- Answer feedback covering technical depth, strengths, gaps, and whether claims are supported by supplied material.
- A final report with an average interview score and actionable preparation priorities.
- Lightweight BM25-style lexical retrieval to bring relevant resume and project-note excerpts into answer evaluation.
- Responsive landing page and focused interview workflow.

## Tech stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **UI:** React, CSS
- **LLM:** Google Gemini via `@google/genai`
- **PDF extraction:** PDF.js (`pdfjs-dist`)
- **DOCX extraction:** Mammoth
- **Retrieval:** In-app BM25-style lexical ranking

## Run locally

### Requirements

- Node.js 22 or later
- npm
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/vivacheck.git
cd vivacheck
```

Replace `YOUR_USERNAME` with the GitHub account that hosts the repository.

### 2. Install dependencies

```bash
npm install
```

The `postinstall` script copies the PDF.js worker that matches the installed `pdfjs-dist` package into `public/pdf.worker.min.mjs`. This keeps the worker version aligned with the PDF.js library.

If package installation was run with lifecycle scripts disabled, prepare the worker manually:

```bash
npm run copy:pdf-worker
```

### 3. Configure the Gemini API key

Create a file named `.env.local` in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

`GEMINI_MODEL` is optional; the application uses `gemini-3.5-flash-lite` when it is not set. Use a model ID that is currently available to your Gemini API project.

**Keep `.env.local` private.** It is excluded by `.gitignore`. Never add your API key to client-side code, prefix it with `NEXT_PUBLIC_`, or commit it to GitHub.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Use **Load sample** to explore the workflow with sample candidate and job-description content, or add your own documents.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server after building. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm run copy:pdf-worker` | Copy the installed PDF.js worker into `public/`. |

## Document uploads

VivaCheck extracts document text in the browser before sending content for analysis.

| Format | Parser | Notes |
| --- | --- | --- |
| PDF | PDF.js | Extracts selectable text from text-based PDFs. |
| DOCX | Mammoth | Extracts document text from Word `.docx` files. |
| TXT | Browser File API | Reads plain text files directly. |

Current upload limits:

- Maximum file size: **5 MB per file**.
- Maximum PDF length: **40 pages**.
- Combined resume, job-description, and project-notes limit: **30,000 characters**.
- The extracted text must contain enough content to analyse.

**Scanned PDFs and OCR:** OCR is not implemented. If a PDF contains only page images and no selectable text, VivaCheck will show a warning. Use a text-based PDF or paste the text manually.

## How it works

```text
Resume + job description + optional project notes
                         |
                         v
                Browser-side extraction
                  PDF.js / Mammoth
                         |
                         v
                POST /api/analyze
                         |
                         v
                Gemini structured output
                         |
                         v
                  Resume Risk Radar
                         |
                         v
                 Candidate interview
                         |
               Candidate's latest answer
                         |
                         v
             BM25-style evidence retrieval
                         |
                         v
                 POST /api/answer
                         |
                         v
          Gemini answer evaluation + next probe
                         |
                  Repeat up to 5 turns
                         |
                         v
                    Final report
```

### Retrieval and agent workflow: scope and accuracy

The retrieval layer splits candidate-provided resume and project-note text into chunks and ranks them with a BM25-style lexical score. Relevant excerpts are supplied to Gemini when an answer is evaluated.

This is a lightweight lexical RAG-style pipeline—not an embedding-based vector database or semantic search engine. It may miss relevant paraphrases or concepts that use different wording.

The interview flow is a bounded, tool-assisted sequence with adaptive next-question selection. It is not a fully autonomous multi-agent system. Gemini generates structured analysis and feedback; the application controls the stages and the five-turn limit.

## Privacy and data handling

- PDF, DOCX, and TXT files are parsed in the user's browser. The original uploaded file is not sent to VivaCheck's API routes.
- Extracted resume text, job-description text, optional project notes, and interview answers are sent to the Gemini API when the user starts analysis or submits an answer.
- The MVP does not include user accounts, a database, or server-side session history.
- The Gemini API key is read by server-side code and must remain in `.env.local`.

Do not upload confidential, regulated, or third-party personal information unless you have permission and have reviewed the applicable provider terms and privacy requirements. Review Google's current Gemini API terms and data-handling documentation before using the app with sensitive information.

## Project structure

```text
app/
  api/
    analyze/
      route.ts          # Resume and job-description analysis
    answer/
      route.ts          # Answer evaluation and adaptive follow-up
  globals.css           # Application and landing-page styles
  layout.tsx            # Root layout and metadata
  page.tsx              # Landing page and four-stage app flow
lib/
  ai.ts                 # Server-side Gemini client and JSON generation
  retrieval.ts          # BM25-style evidence retrieval
  types.ts              # Shared TypeScript types
public/
  images/                # Landing-page illustrations and photography
scripts/
  copy-pdf-worker.mjs   # Copies the matching PDF.js worker into public/
types/
  mammoth-browser.d.ts  # Mammoth TypeScript declaration
.env.example             # Environment-variable template
```

## Current limitations

- No OCR for scanned or image-only PDFs.
- No authentication, database, saved sessions, or cross-device history.
- No voice interview mode or speech-to-text.
- Retrieval is lexical rather than embedding-based semantic retrieval.
- Resume and project claims are not independently verified against GitHub or external sources.
- AI-generated scores and feedback are practice guidance, not objective measures of interview readiness, hiring predictions, or guarantees of interview performance.
- The app currently uses a Gemini model configured through `GEMINI_MODEL`; availability, quotas, and pricing depend on the Google AI project.

## Roadmap ideas

- Optional GitHub repository context to compare resume claims with project documentation and code.
- Embedding-based retrieval and a small retrieval-quality evaluation set.
- Session history and progress comparison across practice attempts.
- OCR support for scanned resumes.
- Role-specific coding interview mode.
- Voice-based interview practice.

## Asset credits

See [`ASSET-CREDITS.md`](./ASSET-CREDITS.md) for third-party visual asset attribution and licensing notes.

---

Built to help candidates explain the work behind their resumes—not memorise generic answers.
