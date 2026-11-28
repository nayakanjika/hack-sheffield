# CUBICLE

**Scan any document. Read it your way. Find it again.**

CUBICLE turns paper and digital documents into accessible content that's easy to organise. You can scan a letter, upload a PDF or snap a photo of a form. CUBICLE pulls out the content and rewrites it as a clear view you can adjust, read aloud or simplify. It then files it automatically so you can find it again later.

Built at **HackSheffield 11** in 24 hours.

---

## The Problem

Everyday documents create barriers for many people. That includes bills, letters, timetables, forms and lecture notes. Small print, dense layouts, jargon and scanned images that screen readers can't parse all lock people out. Disabled users, people with dyslexia and non-native speakers have it worst. On top of that, the documents pile up with no structure.

## The Idea

1. **Scan / Upload**: Add a photo, scan or PDF.
2. **Understand**: AI extracts the text, structure and key details such as dates, amounts and actions.
3. **Make it accessible**: Read it as a clean, high-contrast, resizable view, a plain-language summary, or audio narration.
4. **Sort**: Documents are tagged and filed into categories automatically, so nothing gets lost.

## How It Works

| Layer | Technology | Role |
|---|---|---|
| Document intelligence | **Gemini API** | Multimodal extraction from PDFs, images and scans |
| Agent orchestration | **Mastra** (TypeScript) | Separate agents for extraction, simplification, categorisation and narration |
| Accessibility audio | **ElevenLabs** | Natural text-to-speech for visually impaired and dyslexic users |
| Authentication | **Auth0** | Secure login without building auth from scratch |
| Hosting | **Vultr** | Cloud deployment |
| Storage | **Solana** | An unconventional, tamper-proof record of documents and metadata |
| Collaboration | **Entire** | Git tracking and agent-human collaboration while we build |

## Theme: Off The Grid

CUBICLE hands your documents back to you. It replaces paper clutter, lost letters and inaccessible formats with one personal library you control. It also wants **less of your attention**: one scan, and the sorting and simplifying are done for you.

## Challenges We're Targeting

- **Off The Grid**: Main theme
- **OpenAI Student Collective: AI for Everyday Access**: Removing a real barrier people face every day
- **SWICS Most Inclusive Hack**: Accessible design built for diverse users
- **Reply: AI on Campus**
- **MLH**: Best Use of Gemini, ElevenLabs, Mastra, Auth0, Vultr, Solana, Entire

## Team

Freya, Anjika, Chris, Rumen
