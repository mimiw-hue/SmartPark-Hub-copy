<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/31b48471-35e1-4b87-8b06-6fadbff165f3

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Admin Login

The dashboard supports Administrator and Petugas login roles. Set at least one account pair:
`ADMIN_USERNAME` + `ADMIN_PASSWORD` for Administrator, or `PETUGAS_USERNAME` +
`PETUGAS_PASSWORD` for Petugas. Set `ADMIN_SESSION_SECRET` in the local `.env` file
and in the deployment environment.
`ADMIN_SESSION_SECRET` must be at least 32 characters; generate one with
`openssl rand -base64 48`.

Do not commit the values or send them in chat. The login uses an HTTP-only,
12-hour session cookie. On Vercel, add all three values in the project's
Environment Variables settings and redeploy.
