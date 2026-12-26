const allowedEmails = [
  import.meta.env.VITE_FIREBASE_ALLOWED_EMAIL_1?.trim(),
  import.meta.env.VITE_FIREBASE_ALLOWED_EMAIL_2?.trim(),
].filter((email): email is string => Boolean(email))

export function isAllowlistConfigured(): boolean {
  return (
    allowedEmails.length === 2 &&
    new Set(allowedEmails.map((email) => email.toLowerCase())).size === 2
  )
}

export function isAllowedEmail(email: string | null): boolean {
  if (!email || !isAllowlistConfigured()) {
    return false
  }

  return allowedEmails.some(
    (allowedEmail) => allowedEmail.toLowerCase() === email.toLowerCase(),
  )
}
