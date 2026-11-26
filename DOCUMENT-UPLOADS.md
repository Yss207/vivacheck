# Document upload implementation

## Supported formats
- PDF: PDF.js (`pdfjs-dist`) extracts selectable text page by page.
- DOCX: Mammoth extracts raw document text in the browser.
- TXT: the browser File API reads plain text.

Both the resume and job description support drag-and-drop, file browsing, text preview, removal, and manual paste. The extracted values are written into the same form fields already used by VivaCheck's analysis endpoint, so the API contract is unchanged.

## Limits and behaviour
- 5 MB maximum per file.
- 40 pages maximum for PDFs.
- Minimum 40 extracted characters to avoid submitting empty/image-only content.
- Scanned PDFs are not OCR'd; a clear inline warning asks the user to use a text-based PDF or paste text.
- 30,000 combined characters across resume, job description and optional project notes.
- Files are parsed locally in the browser. The original binary file is not uploaded to the VivaCheck server; only extracted text is sent to Gemini on explicit analysis submission.

## Setup
Run `npm install`. The postinstall script copies the matching PDF.js worker from `node_modules` to `public/pdf.worker.min.mjs`. If package lifecycle scripts were disabled, run `npm run copy:pdf-worker` manually.
