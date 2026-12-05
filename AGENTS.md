<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## FolioQR project notes

- Stack: Next.js 16 App Router (`src/app`), React 19, Tailwind v4 (`@tailwindcss/postcss`), Drizzle + `@neondatabase/serverless` (WebSocket Pool, needed for transactions), built-in auth (scrypt passwords + Google OAuth, sessions in Postgres, httpOnly `folioqr_session` cookie).
- Commands: `npm run dev` (port 3000), `npm run build`, `npm start`, `npm run lint` (`tsc --noEmit`), `npm test` (vitest).
- `dev`/`build` pass `--webpack`: Turbopack failed on this machine because junction creation on the `D:` drive errors (os error 1392). Drop the flag where junctions work.
- Install: the repo lockfile is `bun.lock`. With npm use `npm install --legacy-peer-deps --no-package-lock`.
- Layout:
  - `src/app/**/page.tsx` are thin server components (metadata + render) around client screens in `src/views` (do not rename to `src/pages`; Next would treat it as the Pages Router).
  - `src/app/api/**/route.ts` are the HTTP API. Build handlers with `publicRoute` / `authRoute` / `adminRoute` from `src/server/http.ts`; throw `HttpError` or `DomainError` instead of building error responses.
  - `src/proxy.ts` resolves `/q/:code` (307 redirect, or page with 200/404/410) and sets the status for `/hub/:code` and `/review/:code`.
  - `/dashboard/*` and `/admin/*` are guarded client-side by `RouteGuard` in their layouts; the API enforces auth independently.
- Tests call the route handlers and proxy through `tests/helpers/app-server.ts`; auth is mocked with `tests/helpers/auth-mock.ts`.
- Auth: `src/server/auth.ts` (guards), `src/server/session.ts`, `src/server/google-oauth.ts`, routes under `src/app/api/auth`. Cookie-authenticated writes are checked with `assertSameOrigin`. Admins are rows in the `admins` table (checked on every request); create one with `npm run admin:create -- <email>`. Customers are rows in `users`. There is no admin sign-up.
- Schema changes are applied with `npx drizzle-kit push --config src/db/drizzle.config.ts` (no migrations folder).
- The dev server needs a Neon `DATABASE_URL` in `.env` for anything that reads data; without it those routes return 500.
