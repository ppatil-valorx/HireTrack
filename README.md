# HireTrack

HireTrack is a role-based hiring application for candidates and recruiters. It includes an Angular frontend and a local REST API for authentication, jobs, applications, interviews, profiles, and notifications.

## Requirements

- Node.js 20 or newer
- npm

## Run the application locally

Run the API from the repository root in one terminal:

```bash
cd backend/hiretrack-api
npm install
npm run start:calm
```

The API base URL is `http://localhost:3000/api`. `start:calm` turns off the mock API's delays and random failures. `npm start` enables simulated delays and occasional failures. On first start, the API creates demo data in `backend/hiretrack-api/data/db.json`.

Run the frontend from the repository root in another terminal:

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:4200`. The frontend API URL is configured in `frontend/src/environments/environment.ts`.

To regenerate demo records, stop the API and run `npm run reset` from `backend/hiretrack-api`.

## Demo accounts

The seeded accounts use `Password@123`.

| Role | Email |
| --- | --- |
| Recruiter | `priya@hiretrack.test` |
| Candidate | `aarav@hiretrack.test` |

The backend README lists all seeded accounts and their sample data.

## Application routes

| Route | Access | Use |
| --- | --- | --- |
| `/jobs` | Public | Browse and filter open jobs. Signed-in candidates also see their application status. |
| `/jobs/:id` | Public | Read job details. |
| `/login` and `/register` | Public | Sign in or create an account. |
| `/candidate/profile` | Candidate | Manage profile and resumes. |
| `/candidate/applications` | Candidate | Review submitted applications. |
| `/candidate/applications/:applicationId` | Candidate | View application details. |
| `/candidate/apply/:jobId` | Candidate | Submit an application. |
| `/candidate/interviews` | Candidate | View and respond to interviews. |
| `/recruiter` | Recruiter | View owned jobs and dashboard counts. |
| `/recruiter/jobs/new` | Recruiter | Create a job. |
| `/recruiter/jobs/:id/details` | Recruiter | View a job and manage applicants. |
| `/recruiter/jobs/:jobId/applicants` | Recruiter | Review applicants and update application stages. |
| `/recruiter/jobs/:jobId/applicants/:applicationId` | Recruiter | Review an applicant and their interview. |
| `/recruiter/jobs/:jobId/edit` | Recruiter | Edit an owned job. |

Angular route guards check authentication and role. The API performs its own authorization and business-rule checks.

## Feature status

### Implemented

- Candidate and recruiter registration, login, session restoration, and logout
- Public job search, filters, sorting, pagination, and job details
- Candidate applications, profile editing, resume upload, saved jobs, and notifications
- Recruiter job creation, editing, closing, reopening, and deletion
- Recruiter applicant review, application-stage updates, interview scheduling, and rescheduling
- Candidate interview view and response actions
- Role-protected routes and API authorization
- IndexedDB session persistence in the browser
- Local API data persisted in a JSON file, with resume files stored by the backend



## Repository structure

```text
HireTrack/
├── backend/
│   └── hiretrack-api/
│       ├── src/
│       │   ├── core/          # Express setup, auth, JSON database, errors and utilities
│       │   ├── features/      # API routes for jobs, applications, interviews and profiles
│       │   ├── seed/          # Demo data generation
│       │   └── views.js       # API response shaping
│       ├── postman/           # Importable API request collection
│       ├── samples/           # Sample upload files
│       ├── scripts/           # Demo data reset utility
│       ├── data/              # Generated JSON database at runtime
│       └── README.md          # API setup, endpoints, rules and test accounts
├── docs/                      # Project notes and supporting documentation
└── frontend/
    └── src/app/
        ├── core/
        │   ├── auth/
        │   │   ├── guards/    # Authentication, role and candidate-job guards
        │   │   └── models/    # User, session and API error types
        │   ├── confirmation/  # Reusable confirmation dialog
        │   ├── error-pages/   # No-access and not-found pages
        │   ├── http/          # Auth, loading and error interceptors
        │   ├── loading/       # Global loading indicator and state
        │   ├── notifications/ # Toast service and toast component
        │   ├── storage/       # IndexedDB-backed storage service
        │   └── theme/         # Theme service
        ├── features/
        │   ├── auth/components/{login,register}/
        │   ├── candidate/
        │   │   ├── applications/
        │   │   │   ├── components/{application-details,application-withdrawal,apply-to-job,my-applications}/
        │   │   │   ├── models/
        │   │   │   └── services/ # Candidate application state and API calls
        │   │   ├── interviews/components/upcoming-interviews/
        │   │   └── profile/
        │   │       ├── components/candidate-profile/
        │   │       ├── guards/
        │   │       ├── models/
        │   │       └── services/
        │   ├── interviews/{models,services}/ # Shared interview API types and service
        │   ├── jobs/
        │   │   ├── job-details/
        │   │   └── job-list/{job-card,job-filters}/
        │   └── recruiter/
        │       ├── components/
        │       │   ├── applicant-board/interview-scheduler/
        │       │   ├── applicant-details/
        │       │   ├── job-form/
        │       │   └── recruiter-dashboard/
        │       ├── guards/
        │       ├── models/
        │       └── services/
        ├── layout/            # Header and back-button navigation
        ├── shared/            # Reusable UI and utilities
        ├── app.config.ts      # App-wide providers and initialization
        └── app.routes.ts      # Top-level lazy-loaded routes
```

Each Angular component folder generally contains its TypeScript class, HTML template, SCSS styles, and component spec. Feature route files define lazy-loaded pages. API services and models live with their feature, except shared interview types and operations under `features/interviews/`.

The frontend uses standalone Angular components, signals for reactive UI state, and RxJS for HTTP workflows. The backend uses Express and a local JSON-file database.

## Frontend checks

Run from `frontend`:

```bash
npm test -- --watch=false
npm run build
```

For API options, endpoint schemas, business rules, and Postman usage, see `backend/hiretrack-api/README.md`.
