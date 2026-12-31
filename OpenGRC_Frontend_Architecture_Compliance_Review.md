# OpenGRC Frontend Architecture Compliance Review

**Revision Date:** 31 December 2026 *(replaces earlier 30 December 2026 baseline at commit `80b1ebf`)*  
**Latest Audited Frontend Commit:** `ca834a8` (`feat: add 404 error handling, draft issue status, and UI enhancements`)  
**Local Working-Tree UI Notes:** Includes two local uncommitted UI-only adjustments (`src/components/IssuesActionsView.tsx` centered Issue Detail modal; `src/components/ReportsAnalyticsView.tsx` responsive filters & actions bar) and newly created `README.md`. All status assessments below reflect the current workspace source code.  
**Current Working Frontend:** React 19 + TypeScript 7 + Vite 8 + Tailwind CSS 4 + Lucide React  
**Primary Requirements Source of Truth:** `openGRC – Frontend Architecture v2.4.2`  
**GitHub Repository:** `https://github.com/harshal-patil-dev/opengrc-ui-prototype-design.git`  
**Live Frontend Preview:** `https://opengrc-ui-prototype.vercel.app/`  
**Prepared For:** Keith Sir, Ravi, Rehan, Sodiq & OpenGRC Engineering Team  
**Audit Type:** Documentation update only — no application source files modified in this revision

---

## Summary of Changes in This Revision

The previous review baseline (`80b1ebf`) marked numerous modules and workflows as missing. Based on inspection of the latest repository state (`ca834a8` and current workspace files), this revision updates every status to match what is actually implemented in the frontend while keeping incomplete and backend-dependent items honestly separated:

- **Updated to `PASS` *(frontend prototype UI only — backend execution remains backend-owned)*:** **G-03** (Project lifecycle transitions, closure blockers, closed read-only mode), **G-07** (Evidence upload filter, 10 MB warning, local image preview, no-OCR notice), **G-08** (on-screen copyable invite link preview & login demo lockout countdown), **G-11** (Word `.docx` and Excel `.xlsx` export button interfaces alongside live CSV export & Print), and **G-13** (client-side 404 view & semantic `<nav aria-label="Breadcrumb"><ol>`).
- **Updated to `PARTIAL`:** **G-02** (3-step CSV Data Checks UI implemented with 6 generic placeholder rules marked `isPlaceholderSpec: true` — not the documented 6 AP/access rules), **G-04** (bulk test creation, sample grid, justification, and sign-off gating implemented — `Key Control` flag & frequency-to-sample-size mapping pending Keith Sir/Ravi), **G-05** (standalone `History` view & `RecordDetailTabs` implemented across 6 record types — missing AI Run Log section and History tabs on Evidence/Team Management), and **G-12** (`Draft`/`Publish` workflow implemented — one-to-many remediation actions sub-table pending Ravi's schema confirmation).
- **Kept `BLOCKED`:** **G-06** (AI screens awaiting Rehan's contracts), **G-09** (Admin Restore awaiting Ravi's KAN-66 route/scope confirmation), **G-10** (advanced Project Types fields awaiting backend env/schema confirmation), and **G-14** (Viewer Evidence access, custom field rendering across forms, and Auditor RCM edit scope awaiting Keith Sir/Ravi confirmation).
- **Confirmed fixed:** Duplicate `<h1>` in `ReportsAnalyticsView.tsx` has been resolved (zero `<h1>` elements inside that component).
- **Status taxonomy standardized** to `PASS`, `PARTIAL`, `BLOCKED`, `NOT IMPLEMENTED`, and `NOT APPLICABLE`.

---

## 1. Executive Summary

The OpenGRC frontend is a **working interactive React application prototype** implementing core GRC workflows using **in-memory synthetic/demo data**: Dashboard, My Work, Projects (with lifecycle transitions and closure checks), My Actions (Business User contributor view), Risk Register, Risk Assessment, Controls, Risk Control Matrix (with simulated Excel import/export), Control Testing (with bulk creation, sample grid, and sign-off gating), Evidence, CSV Data Checks (placeholder rule engine), Issues & Actions (with `Draft`/`Publish`), Reports & Analytics (with CSV, Print, and simulated `.docx`/`.xlsx` buttons), History, Global Search, Team Management (with simulated invite link copy), Project Types & Settings, Login (with demo lockout preview), Accept Invitation, and a client-side 404 fallback.

### Current Working Frontend vs. Planned Production Architecture

| Dimension | Current Working Frontend (This Repo) | Planned Production Architecture (v2.4.2) |
| :--- | :--- | :--- |
| **Stack** | React 19, TypeScript 7, Vite 8, Tailwind CSS 4, Lucide React | **Django 5.2**, **Django Templates**, **HTMX**, **Bootstrap 5** (zero JS build step) |
| **Data & Persistence** | In-memory synthetic/demo state (resets on reload) | **PostgreSQL with pgvector** via Django Models & migrations |
| **Background Jobs** | None (synchronous client-side state updates) | **django-q2** |
| **Auth & Security** | Client-side demo login, simulated lockout, role preview switcher (`src/config/roles.ts`) | Django auth, HttpOnly sessions, server-side lockout, **KAN-63** authorization & HTTP 404 |
| **Files / Exports / Checks** | Client-side CSV exports, blob image preview, 6 placeholder CSV rules, simulated `.xlsx`/`.docx` buttons | Server-side validation, text extraction (no OCR), real `.xlsx`/`.docx` generation, 6 AP/access CSV rules |
| **AI Features** | Governance toggles only in Settings | Plain-text drafting, Evidence Checker, Auditor-only Action Checker, Similar Issues, AI Run Log |

This React codebase is **not** the production Django implementation. Production development will follow review sign-off and resolution of the team dependencies listed in Section 8.

---

## 2. Review Scope and Methodology

### Reference Sources Checked
1. **Requirements Document:** `openGRC – Frontend Architecture v2.4.2` (`public/assets/aistudio/Paste_December_31__2026_-_8_52PM_7410cfa4`).
2. **Project README:** `README.md` (created in this workspace).
3. **Current Frontend Source:** Verified against `git log` commit `ca834a8` and current files including `package.json`, `src/types/grc.ts`, `src/config/roles.ts`, `src/App.tsx`, `src/utils/projectLifecycle.ts`, `src/utils/dataChecks.ts`, `src/utils/testing.ts`, `src/components/ui/DesignSystem.tsx`, `src/components/NotFoundView.tsx`, `src/components/HistoryTimeline.tsx`, `src/components/OrganizationHistoryView.tsx`, `src/components/DataChecksView.tsx`, `src/components/ControlTestingView.tsx`, `src/components/EvidenceView.tsx`, `src/components/IssuesActionsView.tsx`, `src/components/ReportsAnalyticsView.tsx`, `src/components/TeamManagementView.tsx`, `src/components/LoginView.tsx`, `src/components/ProjectSettingsView.tsx`, `src/components/ProjectsView.tsx`, `src/components/DashboardDemoModals.tsx`, `src/components/RiskControlMatrixView.tsx`, and `src/components/RcmImportModal.tsx`.
4. **Build & Type Check State:** Verified previously with `vite build` and `tsc --noEmit`.

### Limitations
- **No headless browser binary in container:** Live interactive click-through in Chromium/Playwright was not re-executed during this documentation update; verification is source-based (plus previously verified build/type-check results).
- **Separate Django repository not present:** Server-side views, **KAN-63** authorization guards, **KAN-66** `/admin/` namespace replacement, and existing env-var Project Types implementation cannot be inspected here.

### Status Label Definitions

| Status | Meaning |
| :--- | :--- |
| **`PASS`** | Requirement is implemented and verified in the current **frontend** scope. Does **not** imply backend/production completion. |
| **`PARTIAL`** | Meaningful frontend functionality exists, but part of the requirement remains incomplete or uses placeholder logic pending alignment. |
| **`BLOCKED`** | Implementation cannot be completed without confirmation, schema, routing, or API/service contracts from another team member. |
| **`NOT IMPLEMENTED`** | Requirement is not currently implemented in this repository. |
| **`NOT APPLICABLE`** | Requirement does not apply to this React frontend prototype phase (for example, planned Django-only stack items or server-side infrastructure). |

---

## 3. Architecture Requirement-by-Requirement Compliance Matrix

| Ref | Requirement (v2.4.2) | Status | Verification / Notes |
| :--- | :--- | :--- | :--- |
| **§1, §2** | Django 5.2, Django Templates, HTMX, Bootstrap 5, **no JS build step** | `NOT APPLICABLE` | Planned production architecture. Current repo is intentionally a React 19 + Vite 8 + Tailwind CSS 4 prototype used for UI/workflow sign-off (**G-01**). |
| **§2** | Django Models, PostgreSQL + pgvector, `django-q2` background tasks | `NOT APPLICABLE` | Backend-owned production layer; outside this frontend repository. |
| **§2, §13** | `pytest` verification of roles, org isolation, cross-org HTTP 404 | `NOT APPLICABLE` | Backend test suite; no Python/Django codebase exists in this repo. |
| **§4.1** | Authentication layout: Sign In & Invite Acceptance views | `PASS` | `LoginView.tsx` and `AcceptInvitationView.tsx` (supporting `#invite`, `#invite?state=expired`, `#invite?state=invalid`). |
| **§4.1, §6.1** | Admin generates invitation and displays link on screen (**G-08**) | `PASS` *(UI simulation)* | `TeamManagementView.tsx` displays a copyable simulated `/invite/accept/<token>/` URL with honest "no email sent or real token issued" notice. Real tokens & email delivery are backend-owned. |
| **§4.1, §6.1** | Local test inbox email delivery | `NOT IMPLEMENTED` *(Backend)* | Backend-owned; inbox config and env vars pending **Sodiq**. |
| **§4.2** | Main layout: role-filtered sidebar, top header, global search, profile menu, toast notifications | `PASS` | `Sidebar.tsx`, `ProfileRoleMenu.tsx`, `App.tsx`, `DesignSystem.tsx` (`Toast` with `role="status"` and `aria-live="polite"`). |
| **§4.2** | Semantic breadcrumb navigation (**G-13**) | `PASS` | `PageHeader` in `src/components/ui/DesignSystem.tsx:202-229` renders `<nav aria-label="Breadcrumb"><ol>` with interactive parent link support and `aria-current="page"`. |
| **§4.2, §7** | Business User restricted strictly to My Actions (navigation visibility) | `PASS` *(UI only)* | `src/config/roles.ts:479-481` limits nav to `['my-tasks']`. Dead unused `targetView` references remain in `roles.ts:482-510` (see Section 5). |
| **§4.2, §7** | Business User direct URL blocking outside `/my-actions/` | `NOT IMPLEMENTED` *(Backend)* | Server-side enforcement owned by **Ravi (KAN-63)**. |
| **§5** | Django URL patterns (`/login/`, `/projects/<id>/...`, `/admin/...`) | `NOT APPLICABLE` | Prototype uses React state + partial hash routing (`App.tsx:245-280`). Real Django routes and `/admin/` replacements pending **Ravi (KAN-66)**. |
| **§5, §12** | Cross-organization / missing record **404 Not Found** UI page (**G-13**) | `PASS` *(UI only)* | `NotFoundView.tsx` renders a styled 404 screen for unmatched hash routes with honest prototype notice. Real HTTP 404 enforcement is backend-owned (**KAN-63**). |
| **§5.1, §6.8** | Organization-level change history (`/history/`) (**G-05**) | `PARTIAL` | Standalone `OrganizationHistoryView.tsx` exists using curated demo data (`src/data/historyData.ts`). Missing the AI Run Log section (blocked by **G-06** / Rehan). |
| **§5.1, §6.3, §6.7** | Per-record **History tab** across workspace records (**G-05**) | `PARTIAL` | Reusable `RecordDetailTabs` + `HistoryTimeline` implemented on **Projects**, **Risks**, **Controls**, **Control Tests**, **Issues**, and **Project Types**. Not yet added to **Evidence** or **Team Management**; intermediate edits are not persisted. |
| **§6.1** | Sign-in form + **5 failed attempts in 15 min → 15-min lockout UI** (**G-08**) | `PASS` *(UI simulation)* | `LoginView.tsx:34-36, 59-140, 303-320` implements an in-memory 5-attempt/15-min demo lockout with live countdown and reset button. Server-side lockout is backend-owned. |
| **§6.1** | User activation, deactivation, and organization role assignment | `PASS` *(UI only)* | `TeamManagementView.tsx` manages Active/Pending/Deactivated states, role changes, project assignments, resend/revoke, and detail views in session state. |
| **§6.1, §7** | Admin **Restore Deleted Records** view (`/admin/restore/`) (**G-09**) | `BLOCKED` | Objective soft-delete and Project Type archive/restore exist individually, but no centralized restore view exists. Blocked pending **Ravi's KAN-66** `/admin/` namespace replacement and restore-scope confirmation. |
| **§6.2** | Dashboard widgets (KPIs, risk trajectory, progress, activity) | `PARTIAL` | `DashboardView.tsx` & `RoleDashboardView.tsx` deliver executive and role KPIs, trajectory chart, and summaries. Some v2.4.2-specific breakdowns (e.g., consolidated open issues by severity × project matrix on the dashboard itself) live in Reports/RCM instead. |
| **§6.2** | My Work view (assigned tests, pending reviews, open review notes) | `PASS` | `MyWorkView.tsx` implements all 3 queues cleanly. |
| **§6.2** | Global Search across accessible workspace records | `PASS` | `GlobalSearchView.tsx` provides role-scoped search with category tabs, counts, loading skeleton, and empty states. |
| **§6.3** | Project listing, search, creation, team assignment, objectives CRUD | `PASS` | `ProjectsView.tsx` & `DashboardDemoModals.tsx` cover CRUD, objectives, filtering, and progress tracking. |
| **§6.3** | Project lifecycle rules: 1-step forward, backward with written reason, closure blockers, closed read-only mode, manager reopening (**G-03**) | `PASS` *(UI only)* | `src/utils/projectLifecycle.ts` & `ProjectsView.tsx` implement `Active → In Review → Closed (Completed)`, mandatory reason on backward/reopen, blocker checks (unreviewed tests + draft issues), and read-only closed states. |
| **§6.3** | Post-publish sample size / due date change mandatory written reason (**G-04**) | `PASS` *(UI only)* | Implemented in `ControlTestingView.tsx` with latest edit reason displayed in test history metadata. |
| **§6.3, §6.6** | **Bulk test creation** + **Key Control flag & frequency-to-sample-size mapping** (**G-04**) | `PARTIAL` | Bulk test creation modal exists (`ControlTestingView.tsx:1012`). **Blocked/Missing:** dedicated `Key Control` flag and frequency-to-sample-size auto-default mapping (explicitly noted at `ControlTestingView.tsx:1097-1098`) pending **Keith Sir / Ravi confirmation**. |
| **§6.4** | Project Types: create, edit, archive, restore | `PASS` *(UI only)* | Implemented in `ProjectSettingsView.tsx` with delete guard for in-use types. |
| **§6.4** | Project Types: impact & likelihood rating scales applied across screens | `PASS` *(UI only)* | Overrides apply across Risk Register, Risk Assessment, RCM, and Reports. |
| **§6.4** | Project Types: custom fields configuration & form rendering (**G-14**) | `PARTIAL` | Full configuration tab exists in `ProjectSettingsView.tsx`. `DashboardDemoModals.tsx:140` consumes project custom fields, but `AddRiskModal.tsx` and `AddControlModal.tsx` do not yet render custom fields dynamically. |
| **§6.4** | Project Types: **testing rounds, issue severity labels, terminology/labels, preview before publish** (**G-10**) | `BLOCKED` | Not yet implemented; requires backend environment/schema confirmation before designing and wiring the configuration fields. |
| **§6.5** | Planning (objectives, risks, controls, mappings) & Risk Control Matrix | `PASS` *(UI only)* | Full interactive views with link/unlink and project-type scale badges. Confirm Auditor RCM edit scope (**G-14**). |
| **§6.5** | RCM Excel (`.xlsx`) export button (**G-11**) | `PASS` *(Simulated UI)* | `RiskControlMatrixView.tsx:674` renders `Export Excel` with honest simulation feedback. Real `.xlsx` generation is backend-owned. |
| **§6.5** | Excel import: template preview, row-wise errors, all-or-nothing rule | `PASS` *(Simulated UI)* | `RcmImportModal.tsx` enforces `invalidCount === 0 && validCount > 0` before commit. Real `.xlsx` parsing & DB transaction rollback are backend-owned. |
| **§6.6** | Control Testing: **per-sample grid** (`MAX_DEMO_SAMPLE_GRID_ROWS = 50`) (**G-04**) | `PASS` *(UI only)* | Interactive sample rows implemented in `ControlTestingView.tsx` (capped at 50 rows in demo grid). |
| **§6.6** | Control Testing: review-note sign-off gating, sign-off clearing on edit, Effective-with-exceptions justification (**G-04**) | `PASS` *(UI only)* | `canReviewerSignOffTest` gates reviewer sign-off; substantive edits display sign-off clearing notices (`ControlTestingView.tsx:506, 2633`); Effective-with-exceptions requires >= 8-char justification (`ControlTestingView.tsx:371, 1643`). |
| **§6.6** | Evidence upload UI: `accept` filter, 10 MB warning, inline image preview, no-OCR notice (**G-07**) | `PASS` *(UI only)* | `EvidenceView.tsx:102-115, 272, 572, 605, 707, 733` implements extension allowlist (`.pdf,.txt,.eml,.csv,.xlsx,.png,.jpg,.jpeg`), 10 MB UI warning, local blob image preview (`URL.createObjectURL` + cleanup), and no-OCR/malware notice. Real content validation & text extraction are backend-owned. |
| **§6.6** | **CSV Data Checks** workflow & six rules (**G-02**) | `PARTIAL` | `DataChecksView.tsx` + `src/utils/dataChecks.ts` implement upload (5 MB demo cap) → column mapping → results → sample promotion → formula-safe CSV export. **However**, the 6 implemented checks are generic placeholders (`missing_values`, `duplicate_ids`, `invalid_amounts`, `invalid_dates`, `high_value_items`, `blank_owner`, each flagged `isPlaceholderSpec: true`), **not** the 6 documented AP/access checks. Rule execution, thresholds, and CSV column contracts require **Ravi's confirmation**. |
| **§6.7** | Org-wide issues, project issues, review toggles, task sync (`ISS-308` ↔ `TSK-102`) | `PASS` *(UI only)* | Implemented in `IssuesActionsView.tsx` with centered Issue Detail modal (`Details`/`History` tabs) and `Edit`/`Reopen Issue`/`Mark Resolved` actions. |
| **§6.7** | Issue **Draft → Publish** workflow (**G-12**) | `PASS` *(UI only)* | `Save as Draft`, `Publish Issue`, inline `Publish`, Draft filter/KPI, and integration with project closure blockers are implemented. |
| **§6.7** | **One-to-many remediation action** sub-records per issue (**G-12**) | `BLOCKED` | Issues currently model 1:1 action fields rather than a one-to-many remediation action sub-list. Pending **Ravi's backend schema confirmation**. |
| **§6.8** | Reports & Analytics 5-tab views | `PASS` | `ReportsAnalyticsView.tsx` covers `Executive Summary`, `Risk Posture`, `Control Testing`, `Evidence Readiness`, and `Issues & Remediation` with live scoped metrics and responsive filter/action controls. |
| **§6.8** | **Word (`.docx`)** & **Excel (`.xlsx`)** report export buttons (**G-11**) | `PASS` *(Simulated UI)* | `ReportsAnalyticsView.tsx:848, 858` renders `Export Word Report (.docx)` and `Export Issues & Actions (.xlsx)` with honest backend-owned notices alongside live CSV export and `Print`. Actual file generation is backend-owned. |
| **§6.9** | AI Not Set Up / Unavailable + retry, plain-text Drafter, Accept/Edit/Discard, attribution, Evidence Checker, **Auditor-only Action Checker**, Similar Issues, AI Run Log (`/ai/runs/`) (**G-06**) | `BLOCKED` | Only governance toggles exist in `ProjectSettingsView.tsx` (`Organization & AI Governance`). Full Phase 3 UI and payload design depend on **Rehan's AI service contracts**. |
| **§8** | Existing root-level Django repository structure | `NOT APPLICABLE` | Prototype stands alone as a Vite project; Django layout (`accounts/`, `controls/`, `core/`, `notifications/`, `opengrc/`, `static/`, `templates/`) applies during production migration. |
| **§9** | Reusable UI components / partials | `PARTIAL` | Reusable React equivalents exist (`Sidebar`, `DesignSystem`, `CompactFilterToolbar`, `HistoryTimeline`, `RecordDetailTabs`). AI partials, Admin Restore, and one-to-many remediation action partials remain pending. |
| **§10, §11** | Server-side sessions, HttpOnly cookies, lockout tracking, cross-org 404 enforcement, `HX-Redirect` | `NOT IMPLEMENTED` *(Backend)* | Backend-owned (**Ravi / Sodiq**). |
| **§12** | Desktop-first responsive layout, tabular alignment, empty/loading/validation states | `PASS` | Consistent white-and-green design system, responsive grids/toolbars, `prefers-reduced-motion`, clean inline validation. *(See Section 6 for minor a11y items.)* |
| **§16** | Unresolved items flagged honestly in UI | `PASS` | Simulated exports, placeholder Data Checks, demo lockout, no-OCR notice, client-side 404 notice, and pending Key Control mapping are explicitly disclosed in-app. |

---

## 4. Gap Tracker Summary (G-01 through G-14)

| ID | Gap / Requirement | Current Status | Notes & Next Owner |
| :--- | :--- | :--- | :--- |
| **G-01** | React/Vite/Tailwind SPA vs. Django 5.2 + Templates + HTMX + Bootstrap 5 | `NOT APPLICABLE` *(Prototype boundary)* | Formally confirm React repo is UI/workflow reference only — **Keith Sir / Ravi**. |
| **G-02** | CSV Data Checks (`/data-checks/`) | `PARTIAL` | 3-step UI implemented; **6 generic placeholder checks** (`isPlaceholderSpec: true`) must be aligned with v2.4.2's 6 AP/access rules. Execution, thresholds, and CSV column contracts require **Ravi's confirmation**. |
| **G-03** | Project lifecycle status rules UI | `PASS` *(Frontend UI)* | 1-step forward, backward written reason, closure blockers, closed read-only mode, manager reopen implemented in `projectLifecycle.ts` & `ProjectsView.tsx`. Server-side checks remain **Backend-Owned**. |
| **G-04** | Control Testing samples grid, sign-off gating, bulk creation, Key Control & sample-size defaults | `PARTIAL` | Bulk create, per-sample grid (max 50), post-publish edit reason, Effective-with-exceptions justification, sign-off gating & clearing notices implemented. **Key Control flag & frequency-to-sample-size mapping** blocked pending **Keith Sir / Ravi confirmation**. |
| **G-05** | Organization History (`/history/`) & per-record History tabs | `PARTIAL` | `OrganizationHistoryView.tsx` and `RecordDetailTabs` (6 modules) implemented. Missing AI Run Log section (**G-06** / Rehan) and History tabs on Evidence/Team Management. |
| **G-06** | Phase 3 AI Screens & Auditor-only Action Checker | `BLOCKED` | Only governance toggles exist. Requires **Rehan's AI contracts** (plain-text drafting, Evidence Checker truncation metadata, Action Checker, Similar Issues, Viewer AI Run Log payload). |
| **G-07** | Evidence file-type filter, 10 MB warning & inline preview | `PASS` *(Frontend UI)* | `accept` filter, 10 MB UI warning, blob image preview, and no-OCR/malware notice implemented in `EvidenceView.tsx`. Real validation, storage & text extraction remain **Backend-Owned**. |
| **G-08** | On-screen invite link copy flow & login lockout preview | `PASS` *(Frontend UI)* | Copyable `/invite/accept/<token>/` simulation and 5-in-15-min lockout countdown preview implemented. Real tokens, email delivery & lockout remain **Backend-Owned**. |
| **G-09** | Admin Restore Deleted Records (`/admin/restore/`) | `BLOCKED` | No centralized restore screen yet. Blocked on **Ravi's KAN-66** `/admin/` namespace replacement and restore-scope confirmation. |
| **G-10** | Project Types advanced configuration | `BLOCKED` | Testing rounds, issue severity labels, terminology/labels, and preview-before-publish require **backend environment/schema confirmation**. |
| **G-11** | Word (`.docx`) & Excel (`.xlsx`) export interfaces | `PASS` *(Simulated UI)* | Buttons placed in Reports & Analytics (`Export Word Report (.docx)`, `Export Issues & Actions (.xlsx)`) and RCM (`Export Excel`). Real file generation remains **Backend-Owned**. |
| **G-12** | Issue Draft/Publish workflow & one-to-many remediation actions | `PARTIAL` | `Draft`/`Publish` workflow and closure-blocker integration implemented. **One-to-many remediation action schema** blocked pending **Ravi's confirmation**. |
| **G-13** | 404 Not Found view & semantic breadcrumbs | `PASS` *(Frontend UI)* | `NotFoundView.tsx` (hash-route fallback) and `<nav aria-label="Breadcrumb"><ol>` (`DesignSystem.tsx`) implemented. Real HTTP 404 remains **Backend-Owned (KAN-63)**. |
| **G-14** | Viewer Evidence access, custom field rendering & Auditor RCM edit scope | `BLOCKED` | Viewer hides Evidence (`visibleEvidenceIds: []`) and disables CSV export; custom fields not rendered in `AddRiskModal`/`AddControlModal`; Auditor can edit RCM mappings (`App.tsx:3103`). Requires **Keith Sir / Ravi confirmation**. |

---

## 5. Five-Role UI Visibility and Permission Summary

Based on `src/config/roles.ts` (client-side presentation only — never a security boundary):

| Feature / Page (v2.4.2 §7) | Admin | Project Manager | Auditor | Viewer | Business User | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Dashboard / Global Search** | Visible | Visible | Visible | Visible | Hidden | `PASS` *(UI only)* |
| **My Work** | Visible | Visible | Visible | Hidden | Hidden | `PASS` *(UI only)* |
| **My Actions** | Hidden | Hidden | Hidden | Hidden | Visible *(sole nav)* | `PASS` *(UI only)* |
| **Projects (incl. Lifecycle)** | All (5) | Assigned (4) | Assigned (3) | Assigned (3, read-only) | Hidden | `PASS` *(UI only)* |
| **Planning & RCM** | Full | Full | Read/Link *(confirm)* | Read-only | Hidden | `BLOCKED` (**G-14**: Auditor edit scope) |
| **Control Testing** | Full | Full | Create/Edit | Read-only | Hidden | `PARTIAL` (**G-04**) |
| **Evidence** | Full | Full | Review only | **Hidden (`[]`)** | Hidden *(nav)* | `BLOCKED` (**G-14**: Viewer access) |
| **Data Checks** | Visible | Visible | Visible | Visible | Hidden | `PARTIAL` (**G-02**: placeholder rules) |
| **Issues & Actions** | Manage (All) | Manage (Assigned) | Review (Assigned) | Read-only | Hidden *(nav)* | `PARTIAL` (**G-12**: 1:N actions) |
| **Action Checker Results** | Not built | Not built | Not built | Not built | Hidden | `BLOCKED` (**G-06**: Auditor-only in §7) |
| **Reports & Analytics** | Yes (CSV + sim `.docx`/`.xlsx`) | Yes (CSV + sim `.docx`/`.xlsx`) | Yes (CSV + sim `.docx`/`.xlsx`) | View only (`canExportRiskCsv: false`) | Hidden | `PARTIAL` *(confirm Viewer export)* |
| **History** | Visible | Visible | Visible | Visible | Hidden | `PARTIAL` (**G-05**: AI Run Log missing) |
| **Team Management & Settings** | Visible | Hidden | Hidden | Hidden | Hidden | `PASS` *(Admin restore **G-09** blocked)* |
| **Restore Deleted Records** | Not built | Hidden | Hidden | Hidden | Hidden | `BLOCKED` (**G-09** / **KAN-66**) |
| **AI Run Log (`/ai/runs/`)** | Not built | Not built | Not built | Not built | Hidden | `BLOCKED` (**G-06** / Rehan) |

### Minor Config Note
- `src/config/roles.ts:482-510`: Unused `business_user` dashboard/quick-action config fields still reference `targetView: 'evidence'`, `'controls'`, and `'issues-actions'`. Sidebar navigation properly restricts Business Users to `my-tasks`, but these unused entries should be cleaned up during Django handoff.

---

## 6. Accessibility & Frontend Hygiene Notes

**Verified strengths:**
- Duplicate `<h1>` in `ReportsAnalyticsView.tsx` has been **fixed** (0 `<h1>` tags remain inside that component).
- Semantic `<nav aria-label="Breadcrumb"><ol>` implemented in `DesignSystem.tsx`.
- Evidence `<input type="file">` now declares `accept` extensions and 10 MB warning feedback.
- `prefers-reduced-motion: reduce` rule present in `src/index.css`; `Toast` uses `role="status"` and `aria-live="polite"`; `RecordDetailTabs` uses roving `tabIndex` and arrow-key navigation.
- Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `window.alert`/`confirm`/`open`.

**Remaining optional frontend improvements:**
- Add a `"Skip to main content"` link at the top of the shell.
- Add unified keyboard Tab focus trapping across `role="dialog"` modals.
- Reconcile hash/back-button behavior in `src/App.tsx:258-261` (clearing hash or going back to `#` signs the user out while sidebar navigation does not update `window.location.hash`).
- Remove unused starter template packages (`@google/genai`, `express`, `dotenv`, `@types/express`) and starter `.env.example` keys when preparing a production handoff repo.

---

## 7. Backend-Owned & Not-Verifiable Requirements

The following are **not** frontend prototype failures and belong to backend/production implementation:

- **Database & Jobs:** Django 5.2 Models, schema migrations, PostgreSQL with pgvector, `django-q2` background tasks.
- **Auth & Lockout:** Real password hashing, HttpOnly server sessions, session expiry / `HX-Redirect`, persistent 5-in-15-min lockout tracking.
- **Authorization (`KAN-63` — Ravi):** Server-side view guards/mixins, blocking Business Users from direct URL access outside `/my-actions/`, Auditor-only Action Checker gating, Viewer AI Run Log scoping (`who ran what`), organization isolation, and **HTTP 404** responses on cross-organization lookups.
- **Routing (`KAN-66` — Ravi):** Replacing `/admin/` custom namespace conflicts with Django's built-in admin site.
- **File Processing & Exports:** Real `.xlsx` parsing/rollback (RCM import), real `.xlsx` and `.docx` generation, content-based evidence validation, malware scanning, 10 MB server-enforced limit, PDF/TXT/EML/CSV text extraction (no OCR).
- **CSV Data Checks Rules:** Server-side execution and scoring of the 6 approved AP/access rules.
- **AI Orchestration (Rehan):** Prompt safety, truncation metadata, plain-text generation, persistent AI Run Log.
- **Email & Environment (Sodiq):** Local test inbox setup, deployment configuration, and environment variables.
- **Automated Tests:** `pytest` suite covering permissions, org isolation, and cross-org 404 behavior.

---

## 8. Unresolved Team Dependencies (For Jira & Review Tracking)

| ID | Dependency | Owner(s) | Unblocks |
| :--- | :--- | :--- | :--- |
| **G-01** | Formal confirmation that React repo is UI/workflow reference only and production proceeds in Django 5.2 + Templates + HTMX + Bootstrap 5 | **Keith Sir, Ravi** | Production migration handoff |
| **G-02** | Alignment of the 6 generic placeholder CSV Data Checks with the 6 documented AP/access checks, execution rules, thresholds, and CSV column contracts | **Ravi** | Data Checks production spec & backend wiring |
| **G-04** | Confirmation of `Key Control` flag definition and frequency-to-sample-size auto-default mapping | **Keith Sir, Ravi** | Bulk Control Testing defaults |
| **G-06** | AI service contracts (plain-text drafting, Evidence Checker truncation metadata, Auditor-only Action Checker, Similar Issues, Viewer AI Run Log payload) | **Rehan** | Phase 3 AI UI screens & History AI Run Log section |
| **G-09** | `/admin/` route namespace replacement (**KAN-66**) and centralized restore-scope rules | **Ravi** | Admin Restore Deleted Records view |
| **G-10** | Confirmation of existing env-var Project Types implementation and schema for testing rounds, issue severity labels, terminology, and preview-before-publish | **Ravi** | Advanced Project Types configuration UI |
| **G-12** | Backend schema confirmation for one-to-many remediation action sub-records per issue | **Ravi** | Multi-action sub-list inside Issue Detail modal |
| **G-14** | Decisions on Viewer read-only Evidence access, Viewer CSV export, custom field rendering in Risk/Control forms, and Auditor RCM edit scope | **Keith Sir, Ravi** | Role alignment & dynamic custom fields |
| **Infra** | Local test inbox setup, deployment configuration, and environment variables | **Sodiq** | Invite/reset email testing & staging setup |
| **UX** | Final visual layout sign-off prior to Django template porting | **Keith Sir** | Phase 2/3 template conversion |

---

## 9. Overall Readiness Verdict

**Verdict: Ready for Phase 2 UI/Workflow Review & Backend Alignment — NOT Production-Complete.**

- Core frontend workflows across workspace, administration, project lifecycle, control testing, evidence, issues (`Draft`/`Publish`), reports (`.docx`/`.xlsx`/CSV interfaces), history, and 404/breadcrumb handling are implemented as an interactive React prototype.
- Production readiness remains contingent on (1) closing the team confirmations above (especially **G-02**, **G-04**, **G-06**, **G-09**, **G-10**, **G-12**, **G-14**), (2) confirming the **G-01** prototype-to-Django boundary, and (3) implementing all backend-owned security, persistence, export, file processing, Data Checks, and AI capabilities in **Django 5.2 + Django Templates + HTMX + Bootstrap 5 + PostgreSQL with pgvector + `django-q2`**.

---

*End of OpenGRC Frontend Architecture Compliance Review (Revision: 31 December 2026).*
