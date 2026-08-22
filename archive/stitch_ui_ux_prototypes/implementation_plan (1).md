# Implementation Plan - Litigation Radar

Litigation Radar is a unified portal for three roles (Civilian, Corporate, and Lawyer) designed for a live hackathon demo. It uses browser automation via `@agentrhq/webcmd` to extract structured litigation data from Indian Kanoon (for published judgments) and the official eCourts services portal (for live district court docket tracking).

## Proposed Architecture & Design Decisions

### 1. Target Portals & CAPTCHA Strategy
*   **Civilian Tier (Published Judgments)**: Target is **Indian Kanoon** (`indiankanoon.org`). No CAPTCHA is required for general searches. It contains Supreme Court, High Court, and selected District Court judgments.
*   **Corporate & Lawyer Tiers (Live eCourts Tracking)**: Target is the **Saket District Court Complex** (Delhi) on the official eCourts Services portal (`services.ecourts.gov.in`).
*   **Live CAPTCHA Strategy (Human-in-the-Loop)**:
    Since the official eCourts portal requires a CAPTCHA, we will build a **Human-in-the-Loop verification modal** on the frontend:
    1. The backend runner invokes the webcmd script to search Saket Court.
    2. The webcmd adapter takes a screenshot of the CAPTCHA element (`#captcha_image` / `img[src*='captcha']`) and saves it.
    3. The backend sends the image URL to the frontend (via WebSocket or HTTP polling).
    4. The frontend pops up a minimalist, clean modal asking the user to solve the CAPTCHA.
    5. The user enters the CAPTCHA string. The client sends it back, and the backend types the CAPTCHA inside the browser session, resuming automation.
    This satisfies the hackathon's "Human-Approval Step" and "Technical Depth & Recovery" rules.

---

### 2. webcmd Adapter Specifications
We will write two adapters using the `@agentrhq/webcmd` package:
1.  **`civilian_judgments.js`**:
    *   Navigates to `indiankanoon.org`.
    *   Performs query search (e.g. "medical negligence").
    *   Extracts list of top 3 cases (title, author/court, date, citation, snippet, and link).
    *   Optionally navigates to judgment link to retrieve full text.
2.  **`ecourts_docket.js`**:
    *   Navigates to `services.ecourts.gov.in/ecourts_v1/district/index.php`.
    *   Selects State: *Delhi* -> District: *South Delhi* -> Court Complex: *Saket Court Complex*.
    *   Navigates to "Party Name" or "CNR Number" status sub-tabs.
    *   Fills in input fields (Party name or CNR/Case Number).
    *   Locates and crops/saves the CAPTCHA image element.
    *   Waits for user input from the database/polling query.
    *   Enters CAPTCHA and clicks search.
    *   Extracts case history (Case Number, CNR, Parties, Status, Next Hearing, Latest Order).

---

### 3. Backend SQLite Data Model
We will use a local SQLite database (`litigation_radar.db`) to log activities, store tracked entities, and caches.
```sql
CREATE TABLE IF NOT EXISTS tracked_entities (
    id TEXT PRIMARY KEY,
    entity_name TEXT NOT NULL,
    jurisdiction TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_dockets (
    id TEXT PRIMARY KEY,
    case_number TEXT NOT NULL,
    cnr_number TEXT UNIQUE NOT NULL,
    court_name TEXT,
    parties TEXT NOT NULL,
    status TEXT,
    next_hearing_date TEXT,
    last_order_details TEXT,
    source_link TEXT,
    tracked_as_role TEXT CHECK(tracked_as_role IN ('CORPORATE', 'LAWYER')),
    associated_entity_id TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(associated_entity_id) REFERENCES tracked_entities(id)
);

CREATE TABLE IF NOT EXISTS case_citations (
    id TEXT PRIMARY KEY,
    query_scenario TEXT NOT NULL,
    title TEXT NOT NULL,
    citation TEXT,
    outcome_summary TEXT,
    outcome_timeline TEXT,
    source_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

### 4. Frontend & Theme Switcher
*   **Branding & Styling**: Custom CSS implements **Academic Traditionalism** (Playfair Display serif for headers, Inter sans-serif for forms/code tables, deep navy `#0b1a30` base, warm white backgrounds `#ffffff`, low-contrast borders `#e9ecef`, and selective gold accents `#D4AF37` for active tabs and watchlist stars).
*   **Role Switcher**: Persistent header Segmented Switcher (`Civilian` | `Corporate` | `Lawyer`). Clicking instant-toggles visibility of the respective views without page reload.
*   **Disclaimers**: A prominent static disclaimer at the bottom of the Civilian panel: *"Information surfaced here does not constitute legal advice. Litigants should consult qualified advocates for case-specific representation."*

---

### 5. Graceful Recovery & Demo-engineered Degradation
*   **Scenario**: eCourts server times out, blocks IP, or exhibits layout shift.
*   **Technical Recovery**:
    *   We add a **"Simulate Layout Shift / Timeout"** utility toggle in the dashboard footer (only visible in admin/demo mode).
    *   When activated or when automation naturally times out, the backend throws an orchestration error.
    *   The frontend intercepts the error and displays a custom **Self-Healing Assistant Info Panel**:
        > *"Direct eCourts API stream experiencing rate-limiting/layout shift. Switching to cached docket state & Indian Kanoon peer search..."*
    *   It retrieves cache records from SQLite alongside similar judgments from Indian Kanoon to maintain demo flow.

---

## Proposed Changes

### Backend Boilerplate & DB
#### [NEW] [db.js](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/db.js)
Handles SQLite database connection and operations for tracked entities, case dockets, and civilian citations cache.

#### [NEW] [server.js](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/server.js)
Express.js backend providing API search routes, executing LLM summarization (using standard environment-keyed API), sending CAPTCHA prompts, and running webcmd scripts.

---

### webcmd Scripts
#### [NEW] [civilian_judgments.js](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/civilian_judgments.js)
Browser automation script for Indian Kanoon search.

#### [NEW] [ecourts_docket.js](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/ecourts_docket.js)
Browser automation script for eCourts South Delhi/Saket Complex search including screenshot capture of CAPTCHA.

---

### Frontend
#### [NEW] [index.html](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/index.html)
A unified SPA landing page with a 3-role switcher, following the "Academic Traditionalism" Brand Guidelines (Playfair Display headers, minimal gold highlights, low elevation borders).

#### [NEW] [style.css](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/style.css)
CSS tokens, grid system, cards, forms, and timeline UI styling.

#### [NEW] [app.js](file:///d:/ADARSH%20BABU/Downloads/Webcmd/stitch_litigation_radar_legal_platform/app.js)
Client-side interactivity: switches views, routes search requests, communicates WebSocket/polling, displays the CAPTCHA entry modal, and handles the simulated fallback toggle.

---

## Verification Plan

### Automated Execution Testing
We will test each automation adapter independently using temporary CLI scripts:
1.  **Indian Kanoon Search Verify**:
    *   Command: `node civilian_judgments.js "medical negligence"`
    *   Expect: Outputs a list of JSON-formatted search results containing titles and links.
2.  **eCourts Captcha crop verification**:
    *   Command: `node ecourts_docket.js test`
    *   Expect: Automation loads Saket Courts, captures CAPTCHA, and writes `captcha.png` to disk before pausing for code input.

### Manual Verification
1.  **Civilian Search**: Enter situation "I purchased a defective flat, builder refuses refund" -> click search. Result displays parsed outcomes, timeline, and disclaimer.
2.  **Corporate Search**:
    *   Click Corporate tab. Enter "Tata Motors" -> click Track Entity.
    *   App pops CAPTCHA solver modal. Enter code shown in image.
    *   App submits code, scrapes Saket Court list, and appends filings.
3.  **Lawyer watchlist**:
    *   Click Lawyer tab. Add specific case ID / CNR.
    *   Triggers automated check, updates Next Hearing Date visual badge in gold.
4.  **Error Fallback Demo**:
    *   Toggle the "Simulate Layout Shift / Network failure" checkbox in the admin tray.
    *   Perform search. Observe UI degrade to "Local Archive Mode" with warning banner, satisfying "Technical Depth & Recovery".
