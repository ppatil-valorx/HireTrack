# HireTrack development instructions

## Architecture

- Keep application-wide services and infrastructure in `src/app/core/`.
- Keep reusable UI and utilities in `src/app/shared/`.
- Keep business-specific UI in `src/app/features/<feature>/`.
- Keep authentication infrastructure under `src/app/core/auth/` and authentication UI under `src/app/features/auth/`.
- Use standalone Angular components, lazy-load features where appropriate, and preserve the existing route and API contracts.
- Create only files required by the feature. Generate a matching `.spec.ts` file for Angular artifacts, but do not implement tests unless requested.
- Do not modify backend files as part of frontend tasks.

## Angular and TypeScript

- Use strict TypeScript and never use `any`; prefer `unknown` when a value is uncertain.
- Use PascalCase for classes and interfaces, camelCase for members, kebab-case for filenames, and UPPER_SNAKE_CASE for constants.
- Use Angular Signals for synchronous UI and service state, and RxJS for HTTP and asynchronous streams.
- Prefer `inject()` in valid Angular injection contexts, especially class field initializers, functional guards, interceptors, and provider factories. Do not call it from arbitrary methods or lifecycle hooks.
- Use `input()`, `output()`, and `model()` where component APIs need them.
- Use built-in control flow (`@if`, `@for`, `@switch`) and import only the directives and pipes components use.
- Keep components focused and business logic in services. Avoid unnecessary abstractions and duplicate logic.

## Authentication persistence

- Use the reusable storage service backed by LocalForage with IndexedDB only.
- Do not use `localStorage` or `sessionStorage` for authentication persistence.
- Store the complete typed session under `AUTH_STORAGE_KEY = 'hiretrack_session'`; never store passwords.
- Ensure session restoration checks token expiration and verifies restored tokens with `GET /auth/me` before marking the user authenticated.
- Await authentication initialization before guards evaluate access. The interceptor must load tokens asynchronously and attach them only to HireTrack API requests.
- On logout remove only the authentication-session key; do not clear unrelated app data.
- Handle storage and API failures explicitly, without silently substituting another storage driver.

## Forms

- Login and registration intentionally use Angular Template-driven Forms. This is an approved project exception.
- Keep using `FormsModule`, `ngForm`, and `ngModel`; do not convert these forms to Reactive Forms.
- Preserve validation, accessible field labels, field-level messages, password visibility controls, and backend error feedback.

## RxJS and subscriptions

- Prefer the `async` pipe or `toSignal()` for Observable data rendered in templates.
- Keep one-shot HttpClient subscriptions in their event handlers when that best preserves user-triggered behavior; HttpClient requests complete automatically.
- For long-lived component or directive streams, use `takeUntilDestroyed()` with an injected `DestroyRef`.
- Do not move subscriptions blindly into `ngOnInit`; preserve when and why work is triggered.
- Avoid duplicate subscriptions and manage long-lived streams in appropriate lifecycle logic.

## Accessibility

- Target WCAG AA with semantic structure, associated labels, keyboard-operable controls, visible focus states, sufficient contrast, and appropriate ARIA attributes.
- Provide accessible names for icon-only buttons and associate validation/error messages with their fields where appropriate.
