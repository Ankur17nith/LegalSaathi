# ⚖️ Legal Saathi (लीगल साथी)

> **Public judicial records, structured and made accessible.**  
> A privacy-first, zero-hallucination judicial intelligence engine built on 100% official Government of India repositories (eCourts & Supreme Court e-SCR), powered by **WebCmd** browser automation.

[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Node.js%20%7C%20Express%20%7C%20SQLite-blue.svg)](#-tech-stack)
[![Automation](https://img.shields.io/badge/Automation-WebCmd%20%2F%20Playwright-orange.svg)](#-how-webcmd-is-used--integrated)
[![Tests](https://img.shields.io/badge/Tests-Verified%20Passing-success.svg)](#-setup--running)

---

## 📽️ Demo Video & Presentation

> 🎥 **Demo Video Link**: `[Insert YouTube / Loom / Drive Link Here]`  
> *(Judges can watch the end-to-end walkthrough demonstrating citizen natural language precedent search, corporate lawsuit radar, live WebCmd portal scraping with CAPTCHA relay, and in-app certified PDF viewing).*

### ⏱️ Video Walkthrough Highlights
| Timestamp | Feature / Flow | WebCmd & Technical Highlight |
| :--- | :--- | :--- |
| **0:00 - 0:45** | **Problem & Overview** | Why LLMs hallucinate citations and how Legal Saathi provides deterministic judicial verification. |
| **0:45 - 2:00** | **Citizen Fact-Pattern Search** | Natural language query retrieval, landmark alias resolution (*"Nirbhaya"*, *"Bhopal Gas"*), match tier scoring. |
| **2:00 - 3:15** | **Business Lawsuit Radar** | Entity normalization (`Pvt Ltd`, `LLC`, `M/s`), strict anti-cross-contamination, Plaintiff vs. Defendant segmentation. |
| **3:15 - 4:30** | **Live WebCmd Portal Automation** | Real-time eCourts / e-SCR scraping, **Human-in-the-Loop CAPTCHA relay via WebSockets**, dynamic docket extraction. |
| **4:30 - 5:00** | **Statutory Calculators & In-App PDF** | Limitation period engine & certified in-app judgment PDF viewer. |

---

## 📌 Project Description

### The Problem
Accessing Indian judicial records is fragmented across hundreds of district courts, high courts, and the Supreme Court. Citizens and businesses face severe barriers:
- **Generic LLM Hallucinations**: Standard LLM wrappers routinely fabricate case citations, non-existent docket numbers, and fake bench compositions.
- **Complex, Siloed Portals**: Official portals (eCourts, e-SCR) have distinct navigation flows, dynamic select trees, and anti-bot CAPTCHAs without public REST APIs.
- **Lack of Entity Intelligence**: Company litigation searches fail due to inconsistent court party formatting (`"Tata Motors Ltd"`, `"Tata Motors & Ors."`, `"M/s Tata Motors"`).

### The Solution: Legal Saathi
**Legal Saathi** bridges natural language legal inquiries to verified Supreme Court and High Court precedents, certified judgment PDFs, and live district court dockets.

1. **Citizen Precedent Intelligence**: Transforms plain-English fact patterns (*"builder delayed flat possession by 3 years, seeking refund"*) into exact, authoritative precedents with confidence tiers.
2. **Corporate Litigation Radar**: Aggregates litigation across corporate entities with legal suffix normalization and strict anti-cross-contamination guarantees ($\ge 0.85$ token isolation).
3. **Statutory Practice Calculators**: Deterministic computation of limitation periods under the *Limitation Act, 1963*, stage duration benchmarking, and procedural compliance checklists.
4. **Certified In-App PDF Viewer**: Direct PDF rendering and local caching of official signed judgments with zero external redirects.

---

## 🤖 How WebCmd is Used & Integrated

Legal Saathi leverages **WebCmd** browser automation as its core dynamic scraping and live judicial enrichment engine across complex Government of India portals:

```
┌─────────────────┐       WebSocket (ws)       ┌────────────────────────┐
│  Client Browser │ ◄────────────────────────► │   Legal Saathi Server  │
│  (Interactive   │   Live CAPTCHA Stream &    │       (Node/Express)   │
│   CAPTCHA Modal)│       Solution Relay       └───────────┬────────────┘
└─────────────────┘                                        │
                                              WebCmd / Playwright Session
                                                           │
                                                           ▼
                                            ┌────────────────────────────┐
                                            │ Official Judicial Portals  │
                                            │ - judgments.ecourts.gov.in │
                                            │ - services.ecourts.gov.in  │
                                            │ - Supreme Court e-SCR / SCI│
                                            └────────────────────────────┘
```

### 1. Dynamic Court Portal Navigation
- Automates multi-step cascading drop-downs across state, district, and court complex hierarchies (e.g., Delhi $\rightarrow$ South Delhi $\rightarrow$ Saket Court Complex; Maharashtra $\rightarrow$ Mumbai $\rightarrow$ City Civil Court).
- Queries both published judgment archives (`judgments.ecourts.gov.in`) and active trial court case status portals (`services.ecourts.gov.in`).

### 2. Human-in-the-Loop CAPTCHA Relay (WebSocket Stream)
- Official court portals require visual image CAPTCHAs to access dockets.
- WebCmd detects the CAPTCHA element in the automated browser session, extracts the challenge image, and streams it instantly to the user's browser over **WebSockets (`ws`)**.
- Once the user types the solution in the in-app modal, the token is sent back to the active WebCmd session, submitted, and results are extracted seamlessly without ever breaking the headless automation pipeline.

### 3. Automated Order & PDF Ingestion
- WebCmd intercepts judgment and order download URLs, streams official PDF binaries directly into a local storage cache (`storage/pdfs/`), and indexes them for in-app viewing.

### 4. Hybrid Live Enrichment + Local Precedent Resilience
- WebCmd live portal queries operate in parallel with Legal Saathi’s deterministic local BM25 + semantic index.
- If government portals face server downtime, maintenance, or high latency, Legal Saathi gracefully falls back to verified offline SQLite precedents, ensuring 100% platform availability.

---

## 🏆 WebCmd Hackathon Evaluation Rubric Alignment

| Evaluation Criteria | How Legal Saathi Delivers |
| :--- | :--- |
| **1. WebCmd & Browser Automation** | Deep, non-trivial browser automation navigating dynamic government select trees, session management, and a live **Human-in-the-Loop CAPTCHA relay** over WebSockets. |
| **2. Real-World Utility & Impact** | Directly empowers 1.4B Indian citizens, MSMEs, and legal professionals to find precedent judgments and check active litigation without paying expensive legal database paywalls. |
| **3. Technical Architecture & Precision** | 6-stage hybrid retrieval engine (BM25 + Semantic Cosine + RapidFuzz + Alias Dictionary) guaranteeing **zero citation hallucinations** and certified PDF delivery. |
| **4. User Experience & Design** | Sleek, modern interface with glassmorphism design tokens, instant result tiering, interactive CAPTCHA modal, in-app PDF reader, and statutory calculators. |
| **5. Testing, Verification & Code Quality** | Comprehensive automated test suites verifying civilian retrieval, entity isolation, negative query rejection, and UI button interactions. |

---

## 🚀 Setup & Running

### Prerequisites
- **Node.js** v18.0.0 or higher
- **npm** v9.0.0 or higher

### 1. Clone & Install
```bash
git clone https://github.com/Ankur17nith/LegalSaathi.git
cd LegalSaathi
npm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(Default settings in `.env` work out-of-the-box for local testing)*:
- `PORT=3000`
- `DATABASE_URL=data/litigation_radar.db`
- `WEBCMD_HEADLESS=true`

### 3. Run Automated Tests
```bash
npm test
```
To run specific modular test suites:
```bash
npm run test:unified         # Hybrid retrieval queries & negative controls
npm run test:company         # Corporate litigation searches & suffix normalization
npm run test:cross           # Strict entity isolation tests
npm run test:recommendations # Related precedent graph tests
npm run test:ui              # UI interaction tests
```

### 4. Start the Application
```bash
npm start
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 💻 Tech Stack

- **Backend**: Node.js, Express 5, WebSocket (`ws`)
- **Browser Automation**: WebCmd / Playwright (Chromium headless controller)
- **Database & Storage**: SQLite 3 (`better-sqlite3`), Local PDF cache (`storage/pdfs/`)
- **Retrieval Engine**: Okapi BM25, RapidFuzz token matching, TF-IDF / Semantic Embeddings
- **Frontend**: Vanilla HTML5, Modern CSS (Design Tokens, Glassmorphism, Responsive Dark/Gold Theme), Vanilla ES6+ JS

---

## 📁 Repository Structure

```
LegalSaathi/
├── src/
│   ├── server.js               # Express API & WebSocket CAPTCHA relay gateway
│   ├── db.js                   # SQLite database schema, verified corpus & cache layer
│   ├── retrieval_engine.js     # 6-Stage hybrid search engine (BM25 + Semantic + RapidFuzz)
│   ├── company_search.js       # Corporate litigation radar & entity classification
│   ├── entity_extractor.js     # Legal party regex normalizer & brand tokenizer
│   ├── official_judgments.js   # WebCmd eSCR scraper & judicial repository client
│   └── ecourts_docket.js       # WebCmd District Court live docket scraper
│
├── public/                     # Client application (Single-Page Interface)
│   ├── index.html              # Clean UI for Citizens, Businesses & Practice Tools
│   ├── app.js                  # Frontend state, search logic & WebSocket handler
│   └── styles.css              # Premium responsive design system
│
├── storage/pdfs/               # Certified judgment & order PDF cache
├── tests/                      # Automated test harnesses & verification suites
├── docs/ARCHITECTURE.md        # Detailed system architecture diagram & pipeline specs
└── package.json                # Dependencies & script runner
```

---

## 📄 License
This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
