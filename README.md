# SceneCapture – Angular demo (MVP 1 + MVP 2)

Front-end demo of SceneCapture, the accident-statement platform for Auto claims (Australian market).
All data is dummy data held in the browser; there is no backend or API.

## Run it

Requirements: Node.js 20.19+ or 22.12+ (LTS) and npm.

```bash
npm install
npm start          # opens http://localhost:4200
```

Production build: `npm run build` (output in `dist/scenecapture/browser`).

## Sign in

Staff sign in at `/login` (password for all: `demo123`):

| Account | Roles | Sees |
|---|---|---|
| adjuster@demo.com.au | Adjuster | Claims dashboard, claims, diaries, files |
| admin@demo.com.au | Admin | LOV setup, Insurer group setup, SceneCapture setup, User management |
| both@demo.com.au | Admin + Adjuster | Everything |

Parties (insured and third parties) don’t sign in. They open the secure link sent by SMS or email:
`/party/<code>`, for example `/party/ins-227`. The page `/party-access` lists every link that has been sent.

## Try the full flow

1. Sign in as the adjuster and initiate a request from the dashboard (e.g. SC-000230).
2. On the claim’s SceneCapture tab, choose **Open party link** (opens the party portal in a new tab).
3. Complete the statement: accident details, vehicle type and damage points, evidence, AI or hand-drawn diagram, signature.
4. Back in the adjuster tab, the statement shows as Received, with a notification and a “Review statement” diary. Review, play the diagram and approve it.

Data is shared between tabs of the same browser through `localStorage`. Use **Reset demo data** on the sign-in page to start again.

## Structure

```
src/app
  core/           models, seed data, store (signals + localStorage), auth and guards, toasts, utilities
  layout/         staff shell (header, role-based navigation, notification bell)
  auth/           staff sign-in, party access page
  dashboard/      claims dashboard, bulk initiation, add contact
  claims/         create claim (manual + bulk upload), claim workspace tabs:
                  details, SceneCapture, diaries, files & documents
  admin/          LOV setup, insurer group setup, SceneCapture setup, user management
  notifications/  notification settings
  party/          party portal: landing, 3-step form, confirmation
  shared/         diagram + replay, drawing tool, vehicle damage marking, signature pad, diaries
```

Built with Angular 22 (standalone components, signals, built-in control flow, lazy-loaded routes, role guards).

## MVP 2 features included

| Feature | Where to try it |
|---|---|
| WhatsApp channel | SceneCapture setup › Mode preference (order, on/off, first or all available channels); SceneCapture tab › Will be sent by |
| WhatsApp templates with Meta approval | SceneCapture setup › Message templates › Channel: WhatsApp › Publish (approval is simulated, about 6 seconds) |
| Template versioning | SceneCapture setup › Message templates: Save draft, Publish, Version history (View, Duplicate, Set active) for first request, follow-up and change request messages |
| Per-request channel override | SceneCapture tab › Requests › Change / Reset to rule |
| Request changes from the party | SceneCapture tab › flag sections with ⚑ › Request changes (message, respond-by, preview). The party gets a change-request landing, pre-filled form, flagged sections with notes, “I can’t provide this”, a “What you changed” summary and signs again. The adjuster sees a Change request outcome table. Can be turned off in SceneCapture setup › Change requests. |
| Re-initiate after a submission | SceneCapture tab › Re-initiate on a Received party. The party is asked for a new version with their answers pre-filled. |
| Multiple submission versions | SceneCapture tab › Version selector and “Compare with” (previous version or other party); Files & documents › SceneCapture › party › Version n |

Try the change-request flow with SC-000231: the Insured already has Versions 1 and 2. Flag “Your vehicle” and “Evidence”, request changes, then open `/party/ins-231` in another tab.
