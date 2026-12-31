# OpenGRC — Enterprise Governance, Risk & Compliance

OpenGRC is an enterprise Governance, Risk & Compliance (GRC) platform designed to manage compliance programs, risk registers, control libraries, testing cycles, audit evidence, remediation actions, and governance reporting from a single workspace.

This repository contains the **working frontend application prototype** built with React, TypeScript, Vite, and Tailwind CSS. It implements interactive end-to-end GRC workflows, role-aware views, client-side validation, lifecycle transitions, filtering, search, and export interfaces using **in-memory synthetic/demo data**. It is **not** a static mockup, and it is **not** connected to a production backend, database, authentication service, or live AI provider.

---

## Project Preview

- **Current Frontend Preview:** [https://opengrc-ui-prototype.vercel.app/](https://opengrc-ui-prototype.vercel.app/)
- **Source Repository:** [https://github.com/harshal-patil-dev/opengrc-ui-prototype-design](https://github.com/harshal-patil-dev/opengrc-ui-prototype-design)

> **Note:** Preview interactions run entirely in the browser session against demo records. Reloading the page resets in-memory session changes.

---

## Technology Stack

### Current Frontend Implementation

Versions verified directly from `package.json`:

| Technology | Version | Role |
| :--- | :--- | :--- |
| **React** | `^19.0.1` (`react-dom` `^19.0.1`) | Component-based UI and interactive state |
| **TypeScript** | `^7.0.2` | Static typing across components, utilities, and data models |
| **Vite** | `^8.3.0` | Development server and production bundler (`@vitejs/plugin-react` `^6.1.1`) |
| **Tailwind CSS** | `^4.3.3` | Utility-first styling (`@tailwindcss/vite` `^4.3.3`) |
| **Lucide React** | `^0.546.0` | UI icon library |

> `package.json` also includes template packages (`express`, `dotenv`, `@google/genai`, `@types/express`) and `.env.example` (`GEMINI_API_KEY`, `APP_URL`) from the workspace starter; they are **not** used to run the client-side OpenGRC workflows in `src/`.

### Planned Production Architecture (Not Yet Implemented Here)

Per **OpenGRC Frontend Architecture v2.4.2**, the approved production target is a separate Django application architecture inside the root-level Django repository:

- **Django 5.2** (views, forms, models, auth, and server-side access control)
- **Django Templates**
- **HTMX** (partial template swaps for tables, filters, status transitions, and sample grids)
- **Bootstrap 5** (zero JavaScript build step)
- **PostgreSQL with pgvector** (persistent relational storage and vector search support)
- **django-q2** (background task execution)

The current React + Vite application is a working frontend prototype used for workflow validation, UI/UX review, and team alignment prior to Django integration.

---

## Application Modules

All modules listed below exist in `src/types/grc.ts` and `src/components/`:

### Workspace

| Module | View Component | Description |
| :--- | :--- | :--- |
| **Dashboard** | `DashboardView.tsx`, `RoleDashboardView.tsx` | Role-aware governance overview with KPIs, risk trajectory chart, quick actions, and activity summaries |
| **My Work** | `MyWorkView.tsx` | Assigned control tests, pending reviews, and open review notes |
| **Projects** | `ProjectsView.tsx` | Compliance engagements, objectives management, lifecycle transitions, and closure blocker checks |
| **My Assigned Tasks** (`My Actions`) | `MyAssignedTasksView.tsx` | Focused contributor view for Business Users showing assigned actions and evidence submissions |
| **Risk Register** | `RiskRegisterView.tsx`, `AddRiskModal.tsx` | Inventory of organizational risks with dynamic project-type severity resolution, filtering, detail views, and CSV export |
| **Risk Assessment** | `RiskAssessmentView.tsx` | Likelihood × impact scoring matrix/heatmap aligned with configured risk scales |
| **Controls** | `ControlsView.tsx`, `AddControlModal.tsx` | Control library with mapping, effectiveness states, and detail tabs |
| **Risk Control Matrix (RCM)** | `RiskControlMatrixView.tsx`, `RcmImportModal.tsx` | Risk-to-control matrix with filters, Excel import simulation (row-level validation & all-or-nothing commit), and simulated Excel export |
| **Control Testing** | `ControlTestingView.tsx` | Recurring test cycles, bulk test creation, per-sample grid (up to 50 demo rows), review sign-off gating, and post-publish edit reason capture |
| **Evidence** | `EvidenceView.tsx` | Artifact tracking, local upload validation preview (10 MB warning & extension filter), image preview, and review status transitions |
| **Data Checks** | `DataChecksView.tsx` | 3-step client-side CSV upload, column mapping, placeholder check execution, sample promotion, and formula-safe CSV export |
| **Issues & Actions** | `IssuesActionsView.tsx` | Remediation backlog, `Draft` / `Publish` workflow, derived `Overdue` status, centered detail modal with `Details`/`History` tabs, and edit/reopen actions |
| **Reports & Analytics** | `ReportsAnalyticsView.tsx` | Five report tabs (`Executive Summary`, `Risk Posture`, `Control Testing`, `Evidence Readiness`, `Issues & Remediation`), project/date filters, print, live CSV export, and simulated `.docx`/`.xlsx` export buttons |
| **History** | `OrganizationHistoryView.tsx`, `HistoryTimeline.tsx` | Organization-wide demo activity timeline and reusable record-level `History` tabs |
| **Global Search** | `GlobalSearchView.tsx` | Cross-module client-side search scoped to accessible workspace records |

### Administration

| Module | View Component | Description |
| :--- | :--- | :--- |
| **Team Management** | `TeamManagementView.tsx` | User directory, role management UI, and simulated invitation link generation (`/invite/accept/<token>/`) |
| **Project Types & Settings** | `ProjectSettingsView.tsx` | Five settings tabs: `Project Types`, `Risk Scales & Thresholds`, `Custom Fields`, `Workspace Preferences`, and `Organization & AI Governance` |

### Entry & Fallback Screens

- **Sign In (`LoginView.tsx`)** — Demo login form (`admin@opengrc.demo` / `Demo@123`) with in-memory demo lockout preview (5 failed attempts within 15 minutes triggers a 15-minute countdown and manual reset button).
- **Accept Invitation (`AcceptInvitationView.tsx`)** — Hash-routed demo invitation flow (`#invite`, `#invite?state=expired`, `#invite?state=invalid`).
- **404 Not Found (`NotFoundView.tsx`)** — Client-side fallback screen rendered for unmatched URL hashes.

---

## User Roles and Access

Five preview roles are configured in `src/config/roles.ts` and switchable from the profile role menu for review purposes:

| Role | Project Scope | Navigation & Primary Capabilities |
| :--- | :--- | :--- |
| **Admin** | Organization-wide (all projects) | Full workspace + Administration (`Team Management`, `Project Types & Settings`), risk/control/project/issue management, testing, evidence review, CSV exports |
| **Project Manager** | Assigned projects (`PRJ-201`–`PRJ-204`) | All workspace modules (no Administration), manages projects, risks, controls, tests, evidence review, issues, and CSV exports |
| **Auditor** | Assigned audit engagements (`PRJ-201`–`PRJ-203`) | Workspace modules (`Assigned Projects` label), creates/edits control tests, reviews evidence, reviews issues (`Mark Reviewed`), records findings, exports CSV; cannot manage projects/admin or upload evidence |
| **Viewer** | Assigned read-only programs (`PRJ-201`, `PRJ-204`, `PRJ-205`) | Read-only workspace access across projects, risks, controls, RCM, testing, data checks, issues, reports, and history; **Evidence** is currently hidden (`visibleEvidenceIds: []`) and CSV export is disabled (`canExportRiskCsv: false`) |
| **Business User** | Contributor scope (`my-tasks` only in nav) | Restricted in the sidebar to `My Actions` (`my-tasks`), showing assigned tasks/actions (e.g., `ISS-308`) and assigned evidence submission workflows |

> **Security Boundary Notice:** Role switching, visibility filters, and action disables in this repository are **client-side UI conveniences only**. They are **not** a substitute for production authentication or server-side authorization. In production, Django views, mixins, scoped querysets, organization isolation, Business User `/my-actions/` URL blocking, and HTTP 404 responses on cross-organization access will be enforced on the server (tracked under **KAN-63**).

---

## Key Features and Workflows

- **Project Lifecycle Transitions (`src/utils/projectLifecycle.ts`):**
  - Linear 1-step workflow: `Active` → `In Review` → `Closed` (`Completed`).
  - Moving backward (`In Review` → `Active`) and manager reopening (`Closed` → `In Review`) require a written reason.
  - Project closure validates blockers: unreviewed control tests and `Draft` issues block closure; published `Open`/`Overdue` issues are surfaced for informational context.
  - Closed projects enforce read-only UI states across project details and objectives.
- **Control Testing & Review (`ControlTestingView.tsx`, `src/utils/testing.ts`):**
  - Single and bulk test creation modals.
  - Per-sample testing grid (capped at `50` demo rows via `MAX_DEMO_SAMPLE_GRID_ROWS`).
  - Written justification required (minimum 8 characters) for **Effective with Exceptions**.
  - Preparer/reviewer sign-off gating against open review notes, sign-off clearing notices on edit, and written reason capture for post-publish edits.
- **Evidence Management (`EvidenceView.tsx`):**
  - Client-side extension allowlist (`.pdf`, `.txt`, `.eml`, `.csv`, `.xlsx`, `.png`, `.jpg`, `.jpeg`), 10 MB warning banner (UI warning only), local image preview (`URL.createObjectURL`), and review status transitions.
  - Clearly notes that OCR, text extraction, malware scanning, and content-based file validation are backend responsibilities.
- **CSV Data Checks (`DataChecksView.tsx`, `src/utils/dataChecks.ts`):**
  - 3-step client-side flow: CSV upload (or built-in sample/template CSV, 5 MB client-side demo cap) → column mapping → results inspection, sample promotion, and flagged-rows CSV export.
  - Runs **6 generic placeholder checks** (`missing_values`, `duplicate_ids`, `invalid_amounts`, `invalid_dates`, `high_value_items`, `blank_owner`), each explicitly flagged with `isPlaceholderSpec: true` pending backend rule alignment.
- **Issues & Actions / Draft & Publish Workflow (`IssuesActionsView.tsx`, `src/utils/issues.ts`):**
  - Supports `Draft`, `Open`, `Overdue` (derived from due date), and `Resolved` statuses.
  - Create modal provides `Save as Draft` and `Publish Issue`; inline `Publish` action publishes draft issues and integrates with project closure blocker checks.
  - Centered Issue Detail modal includes `Details` and `History` tabs, lifecycle stepper, auditor review indicator, inline `Edit`, and `Reopen Issue` / `Mark Resolved` actions.
  - `ISS-308` stays synchronized with contributor task `TSK-102` in session state.
- **RCM Import & Export (`RiskControlMatrixView.tsx`, `RcmImportModal.tsx`):**
  - Simulated Excel import modal with row-wise validation feedback and all-or-nothing commit eligibility (`invalidCount === 0 && validCount > 0`).
  - Simulated Excel export button alongside live risk-to-control matrix filtering.
- **History & Record Details (`OrganizationHistoryView.tsx`, `HistoryTimeline.tsx`):**
  - Standalone `History` module and reusable `Details` / `History` tabs (`RecordDetailTabs`) across key record modals (including Projects, Risks, Controls, Control Tests, Issues, and Project Types).
  - Clearly labels demo coverage boundaries where intermediate historical edits are not persisted.
- **Reports & Analytics (`ReportsAnalyticsView.tsx`):**
  - Scoped live calculations over active demo records, five category tabs, project/date filters, print view, client-side CSV export per active tab, and simulated `.docx` / `.xlsx` export buttons labeled as backend-owned in Django 5.2.
- **Team Management & Login UI (`TeamManagementView.tsx`, `LoginView.tsx`):**
  - Copyable simulated `/invite/accept/<token>/` links with no real email delivery.
  - In-memory failed-attempt lockout preview on sign-in with manual demo reset.

---

## Local Development Setup

### Prerequisites

- **Node.js** and **npm** (this repository does not pin an `engines` field in `package.json`; use a current LTS release compatible with Vite 8 and React 19).
- **Git**

### Commands

Scripts verified directly from `package.json`:

```bash
# 1. Clone the repository
git clone https://github.com/harshal-patil-dev/opengrc-ui-prototype-design.git
cd opengrc-ui-prototype-design

# 2. Install dependencies
npm install

# 3. Start the development server (runs Vite on port 3000)
npm run dev

# 4. Run TypeScript type-checking / lint script
npm run lint

# 5. Create a production build (outputs to dist/)
npm run build

# 6. Preview the production build locally (runs Vite preview on port 3000)
npm run preview

# 7. Clean build artifacts
npm run clean
```

Notes:
- `npm run lint` executes `tsc --noEmit` (no ESLint configuration is present in `package.json`).
- `vite.config.ts` binds both `server` and `preview` to `0.0.0.0:3000`.
- The GitHub repository does not commit a lockfile; if you are working in an environment that already provides `bun.lock`, install dependencies consistently with that environment.
- No `.env` variables are required to run the client-side OpenGRC workflows.

---

## Repository Structure

```text
opengrc-ui-prototype-design/
├── index.html                                           # HTML entry point, title, metadata, Google Fonts
├── metadata.json                                        # App name and description metadata
├── package.json                                         # Dependencies and npm scripts
├── tsconfig.json                                        # TypeScript compiler configuration
├── vite.config.ts                                       # Vite + React + Tailwind configuration
├── .env.example                                         # Starter environment variable placeholders (unused by client demo)
├── OpenGRC_Frontend_Architecture_Compliance_Review.md   # Existing architecture compliance review doc (older baseline)
├── public/
│   ├── favicon.svg                                      # OpenGRC SVG favicon
│   └── assets/                                          # Static asset directory
└── src/
    ├── main.tsx                                         # React application entry point
    ├── App.tsx                                          # Root shell, role switching, hash routing, and session state
    ├── index.css                                        # Tailwind CSS import, theme tokens, and motion utilities
    ├── config/
    │   └── roles.ts                                     # Role definitions, nav access, scopes, and dashboard fixtures
    ├── data/
    │   ├── mockData.ts                                  # Seeded demo projects, risks, controls, tests, evidence, issues
    │   └── historyData.ts                               # Seeded demo audit/activity timeline entries
    ├── types/
    │   └── grc.ts                                       # Shared TypeScript interfaces and NAV_ITEMS definitions
    ├── utils/
    │   ├── control.ts                                   # Control helpers
    │   ├── dataChecks.ts                                # CSV parser, mapping, 6 placeholder checks, formula-safe CSV export
    │   ├── issues.ts                                    # Issue status/overdue helpers
    │   ├── projectLifecycle.ts                          # 1-step lifecycle rules and closure blocker logic
    │   ├── risk.ts                                      # Risk scale resolution and scoring helpers
    │   ├── team.ts                                      # Team/invitation helper utilities
    │   └── testing.ts                                   # Control test & evidence scoping and sign-off helpers
    └── components/
        ├── ui/
        │   ├── CompactFilterToolbar.tsx                 # Reusable filter bar
        │   └── DesignSystem.tsx                         # Shared layout, badges, tabs, page headers, form primitives
        ├── AcceptInvitationView.tsx                     # Simulated invite acceptance screen
        ├── AddControlModal.tsx                          # Add control modal
        ├── AddRiskModal.tsx                             # Add risk modal
        ├── BrandLogo.tsx                                # OpenGRC brand mark
        ├── ControlTestingView.tsx                       # Control Testing & bulk test creation UI
        ├── ControlsView.tsx                             # Controls library view
        ├── DashboardDemoModals.tsx                      # Dashboard quick-action modals
        ├── DashboardView.tsx                            # Admin dashboard view
        ├── DataChecksView.tsx                           # CSV Data Checks workflow UI
        ├── EvidenceView.tsx                             # Evidence repository & review UI
        ├── GlobalSearchView.tsx                         # Cross-module global search view
        ├── HistoryTimeline.tsx                          # Reusable history timeline component
        ├── IssuesActionsView.tsx                        # Issues & Actions register, form modal, centered detail modal
        ├── LoginView.tsx                                # Demo login screen & lockout preview
        ├── ModuleViews.tsx                              # Shared module helper views
        ├── MyAssignedTasksView.tsx                      # Business User "My Actions" view
        ├── MyWorkView.tsx                               # Assigned tests, pending reviews, open review notes
        ├── NotFoundView.tsx                             # Hash-route 404 fallback screen
        ├── OrganizationHistoryView.tsx                  # Organization-wide History view
        ├── ProfileRoleMenu.tsx                          # Profile menu & role preview switcher
        ├── ProjectSettingsView.tsx                      # Project Types, Risk Scales, Custom Fields, Org/AI settings
        ├── ProjectsView.tsx                             # Projects list, objectives, lifecycle & detail modal
        ├── RcmImportModal.tsx                           # Simulated RCM Excel import & validation modal
        ├── ReportsAnalyticsView.tsx                     # Scoped reports, filters, print & export controls
        ├── RiskAssessmentView.tsx                       # Risk scoring matrix/heatmap view
        ├── RiskControlMatrixView.tsx                    # Risk Control Matrix view
        ├── RiskRegisterView.tsx                         # Risk Register view
        ├── RoleDashboardView.tsx                        # Role-specific dashboard view
        ├── Sidebar.tsx                                  # Collapsible desktop sidebar & mobile drawer navigation
        └── TeamManagementView.tsx                       # Team directory & simulated invite UI
```

---

## Current Implementation Boundaries

| Area | Current Frontend Behaviour | Backend / Production Requirement |
| :--- | :--- | :--- |
| **Persistence** | React state in memory only; resets on refresh | PostgreSQL with pgvector via Django Models |
| **Authentication & Lockout** | Demo credentials (`admin@opengrc.demo` / `Demo@123`) and in-memory 15-min lockout preview | Django authentication, session security, real password verification, rate limiting/lockout |
| **Authorization & Tenant Isolation** | Client-side role preview switching (`src/config/roles.ts`) | Server-side Django decorators, mixins, scoped querysets, `/my-actions/` Business User isolation, HTTP 404 on cross-org access (**KAN-63**) |
| **Email & Invitations** | Copyable simulated `/invite/accept/<token>/` links | Real token generation and email delivery (local test inbox config pending Sodiq) |
| **Evidence Files** | Client-side extension filter, 10 MB warning, local blob image preview | Content-based file validation, persistent storage, malware scanning, PDF/TXT/EML/CSV text extraction (no OCR) |
| **Excel / Word Processing** | Simulated RCM Excel import/export and simulated `.docx` / `.xlsx` report buttons (only CSV exports run client-side) | Server-side Excel parsing/generation and Word report generation in Django |
| **CSV Data Checks** | 6 generic placeholder rules executed in-browser (`isPlaceholderSpec: true`) | Backend execution of the approved 6 AP/access CSV Data Checks rules |
| **AI Features** | Governance toggles only under `Organization & AI Governance` | Plain-text drafting, Evidence Checker, Auditor-only Action Checker, Similar Issues, AI Run Log |
| **URL Routing** | Client-side React state with partial hash sync (`#login`, `#invite`, 404 fallback on unknown hashes) | Django server routes (including finalizing `/admin/` namespace replacements under **KAN-66**) |

> **Out of Date Note:** `OpenGRC_Frontend_Architecture_Compliance_Review.md` was authored against an earlier commit baseline before subsequent additions (such as Data Checks, project lifecycle transitions, control testing samples/sign-off, History views, Draft issues, and 404 handling) were implemented. Use the current source code in `src/` as the source of truth until that review document is refreshed.

---

## Pending Features and Team Dependencies

Items tracked as pending or requiring confirmation before production implementation:

| ID | Item | Status / Dependency |
| :--- | :--- | :--- |
| **G-06** | **AI Screens & Features** (AI Not Set Up / Unavailable states, plain-text Drafter, Evidence Checker with truncation metadata, Auditor-only Action Checker, Similar Issues, AI Run Log with Viewer who-ran-what scope) | Pending **Rehan's AI service contracts** |
| **G-09** | **Admin Restore Deleted Records** (centralized recovery view for soft-deleted records; currently only objective soft-delete and project-type archive/restore exist individually) | Pending **Ravi's KAN-66 confirmation** (replacement route names for `/admin/` namespace) |
| **G-10** | **Project Types Advanced Configuration** (testing rounds, issue severity labels, configurable terminology/labels, preview-before-publish) | Pending **backend environment/schema confirmation** |
| **G-12** | **One-to-Many Remediation Actions** (Draft/Publish workflow is implemented in the UI, but multi-action sub-table per issue is not yet modeled) | Pending **backend schema confirmation** |
| **G-04** | **Key Control Flag & Frequency-to-Sample-Size Mapping** (bulk test creation, sample grid, justification, and sign-off gating exist; dedicated Key Control flag and auto-default sample size mapping are pending) | Pending **Keith Sir / Ravi confirmation** |
| **G-14** | **Viewer Evidence & Related Permissions** (Viewer currently has Evidence hidden; custom fields are defined in settings but not yet rendered inside `AddRiskModal` / `AddControlModal`) | Pending **Keith Sir / Ravi confirmation** |

Additional documented architecture/team dependencies from **Frontend Architecture v2.4.2**:
- **CSV Data Checks production rules:** Replace the 6 client-side placeholder checks with backend execution of the approved 6 rules.
- **Route placement & Django layout (Ravi):** Confirm final file-level placement inside the root-level Django repo and `/admin/` namespace replacements (**KAN-66**).
- **Local test inbox & deployment environment (Sodiq):** Confirm email test inbox, deployment setup, and environment variables.
- **Visual refinements (Keith Sir & UI/UX team):** Final visual sign-off before template porting.

---

## Production Migration Direction

Following frontend review, team confirmations, and requirement sign-off, production implementation and backend integration will transition the approved UI workflows and design into the **Django 5.2 + Django Templates + HTMX + Bootstrap 5** architecture backed by **PostgreSQL with pgvector** and **django-q2**.

- This migration has **not** started in this repository.
- This repository remains the frontend prototype reference until the Django template integration phase begins.
- Production security, persistence, file handling, Excel/Word exports, Data Checks processing, and AI orchestration will be owned by the Django backend during migration.
