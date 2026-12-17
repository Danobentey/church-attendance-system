const unavailable = "We couldn’t reach the sign-in service. Please try again shortly. If this continues, contact your church administrator.";

/** Keep network/service failures distinct from rejected credentials. */
export function loginErrorMessage(error: { message?: string; code?: string; status?: number; name?: string }): string {
  if (error.code === "invalid_credentials") return "The email or password is incorrect. Please try again.";
  if (error.code === "email_not_confirmed") return "Please confirm your email address before signing in.";
  if (error.status === 429) return "Too many sign-in attempts. Please wait a few minutes and try again.";
  if (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500 ||
      /failed to fetch|fetch failed|network|load failed/i.test(error.message ?? "")) return unavailable;
  return "Sign-in failed. Please try again. If this continues, contact your church administrator.";
}
