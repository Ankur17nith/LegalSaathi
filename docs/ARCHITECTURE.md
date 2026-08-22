# 🏛️ Legal Saathi — System Architecture & Retrieval Pipeline

## Overview
Legal Saathi is a privacy-first, deterministic legal intelligence engine built on 100% official Government of India judicial records (eCourts and Supreme Court e-SCR portals). It bridges natural language legal inquiries to verified Supreme Court and High Court precedents with certified judgment PDFs and real-time court docket scraping.

---

## 1. Core Architecture Diagram

```mermaid
graph TD
    User["User Interface (public/index.html)"] --> Gateway["Express & WebSocket Gateway (server.js)"]
    Gateway --> SearchRouter{"Search Router"}
    
    %% Citizen Precedent Search
    SearchRouter -->|"Citizen / Case Query"| HybridEngine["6-Stage Hybrid Engine (retrieval_engine.js)"]
    HybridEngine --> Exact["1. Exact Citation & Name Match"]
    HybridEngine --> Alias["2. Colloquial Landmark Alias Lookup"]
    HybridEngine --> Fuzzy["3. RapidFuzz Token & Levenshtein Scoring"]
    HybridEngine --> BM25["4. BM25 Lexical Inverted Index"]
    HybridEngine --> Semantic["5. Local Word2Vec/TF-IDF Semantic Cosine"]
    HybridEngine --> Reranker["6. Multi-Factor Reranker & Match Tiering"]
    
    %% Business / Lawsuit Search
    SearchRouter -->|"Company Query"| CompanyEngine["Company Litigation Engine (company_search.js)"]
    CompanyEngine --> Extractor["Entity Normalizer & Acronym Parser (entity_extractor.js)"]
    Extractor --> CorpusMatch["Corpus Entity Matcher (Plaintiff vs Defendant)"]
    CompanyEngine --> WebCmdLive["WebCmd Live eSCR/eCourts Portal Enrichment"]
    
    %% Storage & Database
    Exact --> Precedents["SQLite Database & Verified Corpus (db.js)"]
    BM25 --> Precedents
    Semantic --> Precedents
    CorpusMatch --> Precedents
    WebCmdLive --> PDFCache["PDF Storage (storage/pdfs/)"]
    Precedents --> InAppPDF["In-App Certified PDF Viewer (/api/pdf/serve/:id)"]
```

---

## 2. Component Descriptions

### A. Hybrid Precedent Retrieval (`retrieval_engine.js`)
* **BM25 Inverted Index Engine**: Calculates standard Okapi BM25 scores ($k_1=1.5, b=0.75$) with inverse document frequency dampening over statutory text, holding summaries, and legal issues.
* **RapidFuzz Matchers**: Levenshtein Ratio, Partial Ratio, Token Sort Ratio, and Token Set Ratio ensure typo tolerance (e.g., `"Keshvananda Bharti"` $\rightarrow$ `"Kesavananda Bharati"`).
* **Colloquial Alias Dictionary**: Direct mapping of landmark cultural descriptors (`"Nirbhaya"`, `"Bhopal Gas Tragedy"`, `"Shah Bano"`, `"Sarla Mudgal"`, `"Ranga Billa"`) to official cause titles.
* **Multi-Factor Reranker**: Aggregates lexical, fuzzy, and semantic scores with match tier assignments:
  - `Exact Precedent Match` ($\ge 0.90$)
  - `Strong Precedent Match` ($\ge 0.60$)
  - `Relevant Precedent` ($\ge 0.40$)
  - `Contextual Reference` ($< 0.40$)

### B. Company Lawsuit Search & Entity Extraction (`company_search.js` & `entity_extractor.js`)
* **Deterministic Legal Suffix Normalization**: Strips corporate designations (`Pvt Ltd`, `Limited`, `LLC`, `Corp`, `Inc`, `M/s`) and procedural party fillers (`& Ors.`, `& Anr.`, `Through LRs`, `alias`) to ensure robust entity matching across varying court listing styles.
* **Role Classification**: Automatically parses `"X v. Y"` titles to classify entity as **Plaintiff / Petitioner** vs **Defendant / Respondent**.
* **Source Labeling**: Transparently tags cases as `indexed_corpus` vs `live_enrichment`.

### C. WebCmd Browser Automation & Gateway (`official_judgments.js` & `ecourts_docket.js`)
* **Judicial Scraping**: Automates search on official eCourts portals (`judgments.ecourts.gov.in`, District Court portals) using headless browser automation.
* **Human-in-the-Loop CAPTCHA Relay**: Captures court portal CAPTCHA challenges and streams them in real-time over WebSockets (`ws`) to the user interface for interactive solving without breaking automation.

### D. Certified In-App PDF Delivery (`storage/pdfs/` & `server.js`)
* Serves verified, uncorrupted official judgments directly in an in-app viewer modal with download capability.
