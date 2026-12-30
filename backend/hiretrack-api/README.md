# HireTrack mock API

A REST API for the HireTrack Angular capstone. It uses a JSON file for data, can run locally or on Railway, and enforces the application business rules on the server.

The API supports local development and a single Railway backend instance with a persistent volume.

**Contents**

1. [Run it](#1-run-it)
2. [Demo accounts](#2-demo-accounts)
3. [How the API works](#3-how-the-api-works)
4. [Endpoints](#4-endpoints)
5. [Business rules](#5-business-rules)
6. [Response examples](#6-response-examples)
7. [Testing with Postman](#7-testing-with-postman)

---

## 1. Run it

You need **Node.js 20 or newer**.

```bash
npm install
npm start
```

The API is now at **http://localhost:3000/api**. The first start creates demo data in `data/db.json`.

| Command | What it does |
| --- | --- |
| `npm start` | Normal mode: every request waits 300-1500 ms and about 1 in 15 requests fail |
| `npm run start:calm` | No delays and no random failures |
| `npm run start:short-session` | Sessions expire after 2 minutes, to test what happens when a session ends |
| `npm run reset` | Destructively replaces all data with fresh demo data. Stop the server first, then start it again |

Settings can be combined after `--`, for example `npm start -- --port=3005 --token-ttl=5`.

| Option | Default | Meaning |
| --- | --- | --- |
| `--port` | `3000` | Port to listen on |
| `--chaos=off` | on | Turns off delays and random failures |
| `--min-delay`, `--max-delay` | `300`, `1500` | Delay range in milliseconds |
| `--fail-rate` | `0.0667` | Share of requests that fail, from 0 to 1 |
| `--token-ttl` | `60` | Session length in minutes (minimum 0.1) |

The same settings work as environment variables: `PORT`, `CHAOS`, `MIN_DELAY_MS`, `MAX_DELAY_MS`, `FAIL_RATE`, `TOKEN_TTL_MINUTES`, `TOKEN_SECRET`, and `CORS_ORIGINS`.

Dates in the demo data (job deadlines, upcoming interviews) are calculated when the data is created. Run `npm run reset` before a demo so they are current.

**Where the data lives.** There is no database to install. By default, data is kept in `data/db.json` and uploaded resumes in `uploads/resumes/`. When `DATA_DIR` is set, both are stored under that root: the database at `<DATA_DIR>/db.json` and resumes at `<DATA_DIR>/uploads/resumes/`. The server reads the JSON database at startup and writes changes back to it.

### Railway deployment

Configure the Railway service to use the `backend/hiretrack-api` directory as its root and set the start command to:

```text
npm run start:calm
```

Attach a persistent volume mounted at **`/data`**, then set:

| Variable | Required value |
| --- | --- |
| `DATA_DIR` | `/data` |
| `NODE_ENV` | `production` |
| `TOKEN_SECRET` | A private, randomly generated secret of at least 32 characters |
| `CORS_ORIGINS` | Exact Angular frontend origin(s), comma-separated, e.g. `https://hiretrack-qa.example` |

Railway supplies `PORT`; the API uses it and listens on `0.0.0.0`. Production startup fails if `TOKEN_SECRET` or `CORS_ORIGINS` is missing or invalid. CORS allows only configured origins; local development defaults to `http://localhost:4200` and `http://127.0.0.1:4200`. Non-browser requests without an `Origin` header are allowed without CORS response headers.

With `DATA_DIR=/data`, the database is `/data/db.json` and uploaded or seeded resumes are under `/data/uploads/resumes/`. Normal startup creates demo data only if the database file is absent, and does not remove existing resumes. Keep the deployment to **one backend instance**: the JSON store has no cross-process locking.

Existing local `data/` and resume files are ignored by Git and are not included in a deployment. A new, empty Railway volume will therefore receive demo data on its first start. To preserve QA data, copy the existing `db.json` and the complete resume directory to the volume before starting the deployed service.

Back up both `/data/db.json` and `/data/uploads/resumes/` together. Use a Railway volume snapshot or stop the service before copying so the JSON file and resumes represent a consistent point in time. Keep backups outside the volume as well.

**Do not run `npm run reset` against the QA volume unless intentional data deletion is required.** The reset command replaces the database and deletes/recreates the resume directory.

**Resume access note:** Resume URLs remain unauthenticated static links to preserve the existing API behavior. Anyone who obtains a resume URL can download that file; do not use this deployment for confidential resumes without a separately planned access-control change.

---

## 2. Demo accounts

The password for every demo account is **`Password@123`**. You can also register new accounts.

| Email | Role | What is interesting about it |
| --- | --- | --- |
| `priya@hiretrack.test` | recruiter | Nimbus Tech. Owns job 1 (Angular Developer) with 11 applicants across every stage |
| `rahul@hiretrack.test` | recruiter | Kite Labs |
| `ananya@hiretrack.test` | recruiter | BlueOrbit Analytics |
| `vikram@hiretrack.test` | recruiter | Saffron Fintech |
| `neha@hiretrack.test` | recruiter | GreenLeaf Retail |
| `karan@hiretrack.test` | recruiter | Tidal Health |
| `aarav@hiretrack.test` | candidate | Complete profile, 4 applications, an upcoming interview, saved jobs, unread notifications |
| `diya@hiretrack.test` | candidate | Profile 40% complete, so she cannot apply yet |
| `rohan@hiretrack.test` | candidate | Fresher with an 80% profile (no work experience) |
| `ishaan`, `kavya`, `vivaan`, `sneha`, `aditya`, `meera`, `tanvi`, `arjun`, `pooja` (all `@hiretrack.test`) | candidate | Complete profiles with applications |

The data has 60 jobs from 6 companies (some closed), 36 applications and 4 upcoming interviews.

---

## 3. How the API works

### Base URL

`http://localhost:3000/api`. Requests from any origin are allowed (CORS is open).

If you prefer to call the API through the Angular dev server, add `proxy.conf.json` to the Angular project and start it with `ng serve --proxy-config proxy.conf.json`:

```json
{ "/api": { "target": "http://localhost:3000", "secure": false } }
```

### Logging in

`POST /auth/login` and `POST /auth/register` return:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "tokenType": "Bearer",
  "expiresAt": "2026-12-15T16:13:50.000Z",
  "user": { "id": 7, "name": "Aarav Patel", "email": "aarav@hiretrack.test", "role": "candidate", "company": null, "createdAt": "2026-09-06T04:30:00.000Z" }
}
```

Send the token on every later request in the header `Authorization: Bearer <accessToken>`.

- The token is a JWT and lasts 60 minutes by default. When it has expired, **any** endpoint that receives it answers `401` with the code `TOKEN_EXPIRED`, including public ones.
- Login and register ignore the Authorization header, so an old token never blocks logging in again.
- Public endpoints (jobs and lookups) also work with no token at all.

### Dates and money

- Date-times are ISO 8601 in UTC, for example `"2026-12-16T05:30:00.000Z"`. When you send one, include a time zone (`toISOString()` output is fine) or send local time without one.
- Date-only fields (`lastDateToApply`, experience dates) use `YYYY-MM-DD`. Experience dates also accept `YYYY-MM`.
- Salaries are yearly amounts in rupees, as whole numbers.
- Interview hours (09:00 to 18:00, Monday to Friday) are checked in the time zone of the computer running the server.

### Lists

Endpoints that return many records use pages:

```json
{ "data": [ ... ], "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
```

| Query parameter | Meaning |
| --- | --- |
| `page` | Page number, from 1 |
| `limit` | Records per page (each endpoint lists its default and maximum) |
| `sort` | Field to sort by (each endpoint lists the allowed fields) |
| `order` | `asc` or `desc` |

Filters that accept several values take them repeated or comma-separated: `type=full-time&type=contract` or `type=full-time,contract`. A value outside a fixed list (such as `type=freelance`), an unknown sort field or an invalid number returns `400 INVALID_QUERY`.

### Errors

Every error has the same shape:

```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "Some fields are invalid. Fix them and try again.",
  "fieldErrors": {
    "name": "Name must be at least 2 characters.",
    "email": "Enter a valid email address.",
    "password": "Password must be at least 8 characters."
  }
}
```

`fieldErrors` appears when specific fields are wrong. Nested fields use paths such as `experience[0].endDate`. `details` appears when there is more to know (for example, which interview clashes).

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | One or more fields are invalid (see `fieldErrors`) |
| 400 | `INVALID_QUERY` | A query parameter has an invalid value |
| 400 | `INVALID_JSON` | The request body is not valid JSON |
| 400 | `FILE_REQUIRED`, `UPLOAD_ERROR` | A resume upload has no file, or the file is in the wrong form field |
| 401 | `UNAUTHENTICATED` | No token was sent to an endpoint that needs one |
| 401 | `TOKEN_EXPIRED` | The session has expired |
| 401 | `INVALID_TOKEN` | The token is malformed or was not issued by this server |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password |
| 403 | `FORBIDDEN` | Wrong role, or the record belongs to someone else |
| 404 | `NOT_FOUND` | The record does not exist |
| 404 | `ROUTE_NOT_FOUND` | No endpoint matches the method and path |
| 409 | see [section 5](#5-business-rules) | A business rule blocked the action |
| 413 | `FILE_TOO_LARGE` | The resume is bigger than 2 MB |
| 415 | `UNSUPPORTED_FILE_TYPE` | The resume is not a PDF |
| 422 | `PROFILE_INCOMPLETE` | The profile is below 70% when applying |
| 500 | `SERVER_ERROR` | A simulated random failure. Nothing was changed, so it is safe to try again |

### Slow and failing requests

In normal mode, every request under `/api` waits 300-1500 ms, and about 1 in 15 fail with `500 SERVER_ERROR` before anything is saved. `GET /api/health` and resume files are never delayed.

To test a specific failure, send the header `X-Simulate-Error` with a status code, for example `X-Simulate-Error: 503`. That one request fails with that status and the code `SIMULATED_ERROR`. To test "network down", stop the server.

---

## 4. Endpoints

All paths start with `/api`. "Owner" means the recruiter who posted the job.

### Auth

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | anyone | `{ name, email, password, role: "candidate" \| "recruiter", company }`. `company` is required for recruiters. Returns `201` with a session |
| POST | `/auth/login` | anyone | `{ email, password }` |
| GET | `/auth/me` | logged in | The current user |

Passwords need at least 8 characters, with at least one letter and one number. Emails are not case-sensitive.

### Lookups

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/meta` | anyone | Locations, job types, experience levels, application stages, interview durations and modes, business hours, profile and resume rules |
| GET | `/meta/skills?q=ang` | anyone | Skill suggestions. 10 results when `q` is set, all skills otherwise (`limit` up to 200) |

### Jobs

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/jobs` | anyone | Search. Parameters in the next table |
| GET | `/jobs/:id` | anyone | Full job with description and recruiter |
| GET | `/me/jobs` | recruiter | Own jobs, each with `applicantCounts` per stage. `status=open\|closed\|all` (default `all`), `q`, `sort=postedAt\|title\|lastDateToApply\|applicants`, default limit 10, maximum 50 |
| POST | `/jobs` | recruiter | Create a job. Body below. Returns `201` |
| PATCH | `/jobs/:id` | owner | Change any of the job fields |
| POST | `/jobs/:id/close` | owner | Stop accepting applications |
| POST | `/jobs/:id/reopen` | owner | Accept applications again |
| DELETE | `/jobs/:id` | owner | Returns `204` |

`GET /jobs` parameters:

| Parameter | Meaning |
| --- | --- |
| `q` | Words to look for in the title, company, location and skills. Every word must match |
| `location` | One or more locations |
| `type` | `full-time`, `part-time`, `internship`, `contract` |
| `experienceLevel` | `fresher`, `junior`, `mid`, `senior` |
| `skill` | Jobs that have all of these skills |
| `salaryMin`, `salaryMax` | Jobs whose salary range overlaps this range |
| `status` | `open` (default), `closed` or `all` |
| `sort` | `postedAt` (default, newest first), `salary`, `title`, `lastDateToApply` |
| `page`, `limit` | Default 1 and 10. Maximum limit 50 |

Job body for `POST /jobs` (and any subset for `PATCH`):

```json
{
  "title": "Angular Developer",
  "description": "At least 30 characters describing the role...",
  "location": "Pune",
  "type": "full-time",
  "experienceLevel": "junior",
  "salaryMin": 600000,
  "salaryMax": 900000,
  "skills": ["Angular", "RxJS", "TypeScript"],
  "lastDateToApply": "2027-01-31"
}
```

### Candidate profile

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/me/profile` | candidate | Profile with `completeness` and `totalExperienceYears` |
| PATCH | `/me/profile` | candidate | Send only the fields that change. A list you send replaces the whole list |
| POST | `/me/profile/resumes` | candidate | `multipart/form-data` with the PDF in a field named `file`. Returns `201` with the resume |
| DELETE | `/me/profile/resumes/:resumeId` | candidate | Returns `204` |

Profile fields for `PATCH /me/profile`:

```json
{
  "name": "Aarav Patel",
  "phone": "9876543210",
  "location": "Pune",
  "headline": "Frontend developer building Angular apps",
  "skills": ["Angular", "TypeScript", "RxJS"],
  "experience": [
    { "id": "exp-aarav0", "company": "Pixel Forge Studios", "title": "Frontend Developer", "startDate": "2023-07-01", "endDate": null, "current": true, "description": "..." }
  ],
  "education": [
    { "id": "edu-aarav0", "institute": "Deccan College of Engineering", "degree": "B.E.", "fieldOfStudy": "Computer Engineering", "startYear": 2019, "endYear": 2023, "grade": "8.4 CGPA" }
  ]
}
```

Leave out `id` for new experience or education entries; the server creates one. Keep the `id` of existing entries.

Resume links look like `/api/files/resumes/<file>.pdf`. Open them with the server's address in front (`http://localhost:3000/api/files/...`), or directly when using the proxy. No token is needed.

### Applications

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/jobs/:id/applications` | candidate | `{ resumeId, coverNote }`. `coverNote` is optional, up to 500 characters. Returns `201` |
| GET | `/me/applications` | candidate | Own applications with job and interviews. `stage` filter, `sort=appliedAt\|updatedAt`, default limit 20, maximum 100 |
| GET | `/applications/:id` | the candidate, or the job owner | Candidates see their own view. Recruiters also see the full candidate profile, the rejection reason and the complete stage history |
| POST | `/applications/:id/withdraw` | the candidate | Withdraw an application |
| GET | `/jobs/:id/applications` | owner | The applicant board, described below |
| PATCH | `/applications/:id/stage` | owner | `{ stage, reason, offerSalary }`. `reason` is required to reject, `offerSalary` to make an offer |
| GET | `/applications/:id/notes` | owner | Private recruiter notes, oldest first |
| POST | `/applications/:id/notes` | owner | `{ text }`, up to 1000 characters. Returns `201` |

The applicant board `GET /jobs/:id/applications` returns `{ job, counts, data }`. `counts` always covers all applications of the job; `data` is filtered by:

| Parameter | Meaning |
| --- | --- |
| `stage` | One or more stages |
| `skill` | Candidates who have all of these skills |
| `minExperience` | Minimum total years of experience |
| `q` | Part of the candidate's name |
| `sort` | `appliedAt` (default, oldest first), `updatedAt`, `name`, `experience` |

### Interviews

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/applications/:id/interviews` | owner | `{ startAt, durationMinutes, mode, location }`. Returns `201` |
| PATCH | `/interviews/:id` | the recruiter | Reschedule: send any of the same fields. The candidate's earlier response is cleared |
| POST | `/interviews/:id/cancel` | the recruiter | `{ reason }`, optional |
| POST | `/interviews/:id/respond` | the candidate | `{ response: "confirm" \| "reschedule", note }`. `note` is required to ask for a reschedule |
| GET | `/me/interviews` | candidate or recruiter | Own interviews. `when=upcoming` (default), `past` or `all`; `from` and `to` (YYYY-MM-DD, by start date); `status`. Default limit 50, maximum 200 |
| GET | `/interviews/:id` | the candidate or the recruiter | One interview |

- `durationMinutes`: 30, 45 or 60.
- `mode`: `online` (then `location` is a meeting link starting with http:// or https://) or `onsite` (then `location` is an address of 5-200 characters).
- `status`: `scheduled`, `confirmed`, `reschedule-requested` or `cancelled`.

### Saved jobs

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/me/saved-jobs` | candidate | Saved jobs with job summaries, newest first. Default limit 20 |
| PUT | `/me/saved-jobs/:jobId` | candidate | Save a job. Saving it again is fine |
| DELETE | `/me/saved-jobs/:jobId` | candidate | Returns `204` |

### Notifications

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/me/notifications` | logged in | Newest first. `unread=true` for unread only. `meta.unreadCount` is always included. Default limit 20 |
| GET | `/me/notifications/unread-count` | logged in | `{ "count": 3 }` |
| POST | `/me/notifications/:id/read` | the owner | Mark one as read |
| POST | `/me/notifications/read-all` | logged in | `{ "updated": 3 }` |

Each notification has a `target` such as `{ "type": "application", "id": 12 }` or `{ "type": "interview", "id": 4 }` that says what it is about. The server creates them when:

- a recruiter moves a candidate's application, or schedules, reschedules or cancels an interview (sent to the candidate);
- a candidate applies, withdraws, or confirms or asks to reschedule an interview (sent to the recruiter).

---

## 5. Business rules

The server enforces these rules even if the app forgets to.

**Jobs**

- A job is `closed` when its recruiter closes it, or after its `lastDateToApply` has passed. `closedReason` is `closed-by-recruiter` or `deadline-passed`.
- `salaryMin` must be lower than `salaryMax`. A job has 1-15 skills, with no repeats.
- `lastDateToApply` cannot be set to a past date.
- Recruiters can change only their own jobs (`403`).
- Recruiters can permanently delete their own jobs. Related applications, interviews, notes, notifications and saved-job records are removed with the job.
- A job whose last date has passed cannot be reopened until the date is changed: `409 DEADLINE_PASSED`.

**Profile**

- Completeness has 5 parts worth 20% each: personal details (phone and location), at least 3 skills, at least 1 work experience entry, at least 1 education entry, and at least 1 resume.
- Phone: exactly 10 digits. Skills: no repeats, up to 30.
- Experience: dates cannot be in the future, and the end date cannot be before the start date. A current job has no end date; any other job needs one.
- Education: the end year cannot be before the start year.
- Resumes: PDF only, 2 MB at most, up to 5 per candidate.

**Applying**

- The profile must be at least 70% complete: `422 PROFILE_INCOMPLETE`, with `details.missing` listing what to add.
- A candidate can apply to a job once, even after withdrawing: `409 ALREADY_APPLIED` (with `details.applicationId`).
- The job must be open: `409 JOB_CLOSED`.
- `resumeId` must be one of the candidate's resumes. An application keeps its own link to the resume, so deleting a resume from the profile later does not break it.

**Stages**

- Applications move forward one step at a time: `applied` → `screening` → `interview` → `offer` → `hired`.
- `rejected` can be reached from any stage that is not final. `hired`, `rejected` and `withdrawn` are final.
- Any other move: `409 INVALID_STAGE_TRANSITION`, with `details.allowed` listing the valid next stages.
- Rejecting needs a reason (5-300 characters). An offer needs `offerSalary` (a whole number). Rejecting also cancels the application's upcoming interviews.
- Candidates can withdraw only while the application is `applied` or `screening`: `409 WITHDRAW_NOT_ALLOWED`.
- Candidates never see the rejection reason or the recruiter's notes.

**Interviews**

- The application must be in the `interview` stage: `409 NOT_IN_INTERVIEW_STAGE`.
- The time must be in the future, Monday to Friday, starting at or after 09:00 and ending by 18:00. Otherwise `400 VALIDATION_ERROR` on `startAt`.
- Neither the recruiter nor the candidate can have two interviews that overlap: `409 INTERVIEW_CLASH`. `details.clashes` lists each clash with `conflictFor` (`recruiter`, `candidate` or `both`). `interviewId` is `null` when the clash is with another recruiter's interview. Cancelled interviews never clash.
- A cancelled interview cannot be changed or answered: `409 INTERVIEW_CANCELLED`. An interview that has started cannot be answered: `409 INTERVIEW_IN_PAST`.

---

## 6. Response examples

A job in a list (`GET /jobs`):

```json
{
  "id": 15,
  "title": "Technical Support Engineer",
  "company": "Nimbus Tech",
  "location": "Pune",
  "type": "part-time",
  "experienceLevel": "junior",
  "salaryMin": 300000,
  "salaryMax": 400000,
  "skills": ["Troubleshooting", "Linux", "Networking", "Communication", "Jira"],
  "shortDescription": "Nimbus Tech is hiring a Technical Support Engineer to join our customer support team...",
  "postedAt": "2026-12-14T12:15:00.000Z",
  "lastDateToApply": "2027-02-06",
  "status": "open",
  "closedReason": null
}
```

Profile completeness (Diya, `GET /me/profile`):

```json
{
  "percent": 40,
  "sections": [
    { "key": "personal", "label": "Personal details", "done": true },
    { "key": "skills", "label": "Skills", "done": true },
    { "key": "experience", "label": "Work experience", "done": false },
    { "key": "education", "label": "Education", "done": false },
    { "key": "resume", "label": "Resume", "done": false }
  ],
  "missing": ["Add at least one work experience entry.", "Add at least one education entry.", "Upload a resume (PDF)."]
}
```

The applicant board (`GET /jobs/1/applications`), with one card shown:

```json
{
  "job": { "id": 1, "title": "Angular Developer", "status": "open" },
  "counts": { "applied": 3, "screening": 2, "interview": 2, "offer": 1, "hired": 1, "rejected": 1, "withdrawn": 1, "total": 11 },
  "data": [
    {
      "id": 7,
      "stage": "interview",
      "appliedAt": "2026-12-09T12:37:27.827Z",
      "updatedAt": "2026-12-11T22:37:27.827Z",
      "candidate": {
        "id": 11,
        "name": "Vivaan Gupta",
        "headline": "DevOps engineer working with AWS and Kubernetes",
        "location": "Gurugram",
        "skills": ["AWS", "Docker", "Kubernetes", "Terraform", "Linux", "CI/CD"],
        "totalExperienceYears": 8.3
      },
      "nextInterviewAt": null
    }
  ]
}
```

An interview:

```json
{
  "id": 1,
  "applicationId": 1,
  "startAt": "2026-12-16T05:30:00.000Z",
  "endAt": "2026-12-16T06:15:00.000Z",
  "durationMinutes": 45,
  "mode": "online",
  "location": "https://meet.example.com/ht-1145",
  "status": "scheduled",
  "candidateResponse": null,
  "cancelReason": null,
  "job": { "id": 1, "title": "Angular Developer", "company": "Nimbus Tech" },
  "candidate": { "id": 7, "name": "Aarav Patel" },
  "recruiter": { "id": 1, "name": "Priya Sharma" },
  "createdAt": "2026-12-12T11:42:52.667Z",
  "updatedAt": "2026-12-12T11:42:52.667Z"
}
```

A stage move that skips a step (`409`):

```json
{
  "status": 409,
  "code": "INVALID_STAGE_TRANSITION",
  "message": "An application in \"applied\" can only move to: screening, rejected.",
  "details": { "from": "applied", "to": "offer", "allowed": ["screening", "rejected"] }
}
```

An interview clash (`409`):

```json
{
  "status": 409,
  "code": "INTERVIEW_CLASH",
  "message": "This time clashes with your interview with Aarav Patel for Angular Developer (Wed, 16 Dec, 11:00-11:45).",
  "details": {
    "clashes": [
      {
        "interviewId": 1,
        "startAt": "2026-12-16T05:30:00.000Z",
        "endAt": "2026-12-16T06:15:00.000Z",
        "conflictFor": "recruiter",
        "summary": "your interview with Aarav Patel for Angular Developer (Wed, 16 Dec, 11:00-11:45)"
      }
    ]
  }
}
```

---

## 7. Testing with Postman

1. In Postman, choose **Import** and select `postman/HireTrack.postman_collection.json`.
2. Open the folder **1. Start here** and send the login requests. They save the tokens that the other folders use.
3. Send any request. For the upload request, choose a PDF for the `file` field in the Body tab (for example `samples/sample-resume.pdf`; `samples/not-a-pdf.txt` shows the `415` error).

Every request has a check in its Tests tab. To run the whole collection with **Run collection** and see every check pass, stop the server, run `npm run reset`, start it with `npm run start:calm`, then run the collection.

To watch live changes in the app (an application moving, a new notification), log in as a candidate in one browser window and as a recruiter in a private window, then change something as the recruiter.
