# Known issues

## PROD-001 — Production dashboard fails after sign-in

- Status: open; investigation deferred at the user's request.
- Reported: 26 December 2026 (Africa/Lagos).
- Deployment: `https://church-attendance-system-jet.vercel.app`.
- Affected page: `/dashboard`.
- Impact: dashboard displays an application error instead of the staff workspace.
- Evidence: two user-provided browser screenshots, including a responsive viewport of 400 × 1001.

### Observed errors

1. The page reports a server-side exception, with digest **431702244**.
2. `POST /api/audit/login` returns **500 Internal Server Error**.
3. A Supabase Auth password-token request returns **400 Bad Request**. Its response body is not shown, so the reason is unknown. It may be separate from the dashboard failure.
4. The browser warns that the `Permissions-Policy` feature `interest-cohort` is unrecognized. The warning alone does not establish the cause of the server exception.

### When investigation resumes

- Capture the deployed commit and Vercel runtime logs for the failed audit request and dashboard render. Correlate with digest `431702244` and the actual request time.
- Check the server exception and underlying database error before changing code. Verify the hosted database connection and applied migrations; these are possible causes, not confirmed diagnoses.
- Inspect the Auth 400 response's error code/message independently, without logging passwords, tokens, cookies, or private keys.
- Check audit table availability, constraints, and authorization against the server logs.
- Remove the obsolete policy directive as a separate cleanup task.
- Verify successful sign-in, audit recording, and dashboard rendering at mobile and desktop widths after the actual cause is resolved.

No production fix or root-cause verification was attempted while recording this note. The screenshots contain authentication headers; their raw contents and images are intentionally not stored in the repository.
