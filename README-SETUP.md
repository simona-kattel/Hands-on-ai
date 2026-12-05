# Hands On AI setup

## Contact and booking requests

Book Now and Ask a Question requests are saved in Supabase. The server sends notifications to `handsonainp@gmail.com` using Resend when `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` are configured. These values must stay server-only and must not use a `NEXT_PUBLIC_` prefix. Without them, the request is still saved and the page clearly reports that email delivery is not configured.

## Student access codes

Set `HANDS_ON_AI_ACCESS_CODES` on the server to a comma-separated list of `CODE:COURSE` values, where `COURSE` is `1-day` or `3-day`. Example format: `SCHOOL-A:1-day,SCHOOL-B:3-day`. Do not commit real codes. The validation endpoint fails closed when no codes are configured. Course notes and progress are currently stored in the student's browser; they are not an authenticated server-side student record.

## Social profiles

Set any confirmed profile URLs in `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_TIKTOK_URL`, `NEXT_PUBLIC_LINKEDIN_URL`, `NEXT_PUBLIC_INSTAGRAM_URL`, and `NEXT_PUBLIC_YOUTUBE_URL`. Blank values render disabled icons and do not link to invented accounts.

## Team certificates

Place certificates in `public/images/team-certificates/` using `<member-name>-<number>.jpg`, for example `simona-kattel-1.jpg`. Each team member has seven compact slots. Click a thumbnail to open the certificate. Empty slots display a plus placeholder; the lightbox closes by click-outside or Escape.
