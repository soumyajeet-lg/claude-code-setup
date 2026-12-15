# Adapter: frontend work

Load this when the feature adds or changes UI (web, mobile, desktop). Examples are labeled; the principles apply to any framework.

## Discover first (Phase 1)

- Framework, router, state management, data-fetching layer, form library, and styling/design system in use.
- The most similar existing screen or component. Copy its structure, naming, and test style.
- Shared components, hooks, tokens, and utilities that already cover the need.
- Navigation: where the feature is reached from (menu path or route), and who may see it (role or permission gating).
- Which backend endpoints it calls, their response shapes, and pagination.

## Design checklist (put answers in the plan)

| Area | Requirement |
|---|---|
| States | Every data-driven view has loading, error (with retry), empty, and populated states. Forms have pending, validation-error, and success states. |
| Data fetching | One request per need: no duplicate or waterfall fetches, cancel or ignore stale responses, cache or dedupe through the existing data layer, paginate or virtualize long lists. |
| Failure | Network failure, slow response, and 401/403/404/5xx each produce a clear user-facing result, never a blank screen or a silent failure. |
| Accessibility | Semantic elements, labels for every input, keyboard operation with visible focus, focus management in dialogs and route changes, sufficient contrast, text alternatives, announcements for async status. |
| Responsive | Works at phone, tablet, and desktop widths; no horizontal page scroll; touch targets large enough. |
| Design system | Reuse existing components, tokens, spacing, and typography. No new UI library for something that exists. |
| Performance | No unnecessary re-renders, no large imports for small needs, lazy-load heavy routes, clean up listeners, timers, and subscriptions. |
| Security | No secrets in the bundle, escape or sanitize user-supplied content, never trust client-side validation or role checks as the security boundary, careful token storage per the repo's convention. |
| i18n and formats | Use the repo's translation and date/number formatting helpers if it has them. |
| Analytics | Emit events only if the plan includes them, with no PII. |

## Implementation notes

- Gate incomplete or risky UI behind the feature flag named in the plan, so it can ship dark.
- Keep components small and focused; lift state only as far as needed.
- Validate on the client for user experience, and rely on the server for enforcement. Show server validation errors next to the fields.
- Do not change existing screens' layout or flow unless the plan lists it under "Changes to existing behavior".

## Tests

- **Component/unit:** rendering for each state, user interactions, form validation, conditional rendering by role.
- **Integration:** component with mocked API for success, failure, slow, and empty responses.
- **E2E** (if the repo has an e2e tool): the main journey for the feature, including one failure path.
- **Accessibility:** run the repo's a11y checks if present (for example an axe-based test), plus a keyboard-only walkthrough.
- **Manual:** list the exact steps (menu path, role, data needed) in the final summary.
