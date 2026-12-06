# Restyle

Restyle is an AI interior design app for iOS, Android, and the web. Take or upload a room photo, choose a room type and design style, and generate a redesign. Compare the original and redesigned room with a before-and-after slider, then revisit or share the result from My Designs.

## How it works

- **App** — Expo SDK 58, React Native, Expo Router, and NativeWind.
- **Accounts** — Self-hosted Better Auth with email and password and Google sign-in. Resend handles password reset emails when configured.
- **Storage** — Original photos and generated designs are stored in a private AWS S3 bucket. Native clients upload through short-lived signed URLs. The web app uploads through an authenticated Expo API route.
- **Generation** — OpenAI edits the room photo. The Expo development server runs the generation handler locally. Deployed apps use the Neon `generate` function.
- **Database** — Neon Postgres and Drizzle store accounts and design history. Each account can generate up to five designs per UTC day. Optional Neon Realtime updates the quota display.

## Local development

You’ll need Node.js 24, a Neon Postgres development database, an AWS S3 bucket, and an OpenAI API key with image generation access.

1. Install the dependencies.

   ```bash
   npm ci
   ```

2. Create `.env.local` in the project root. Set the following values for your development environment and keep the file private.

   | Variable | What to set |
   | --- | --- |
   | `DATABASE_URL` | Your Neon Postgres connection string. |
   | `DATABASE_URL_UNPOOLED` | Your direct Neon connection string for schema changes. |
   | `BETTER_AUTH_SECRET` | A random secret, for example the output of `openssl rand -base64 32`. |
   | `BETTER_AUTH_URL` | The Expo API origin, usually `http://localhost:8081` for local web or an iOS simulator. Use the origin your device can reach when testing on a physical device. |
   | `OPENAI_API_KEY` | Your server-side OpenAI API key. |
   | `AW_ACCESS_KEY_ID`, `AW_SECRET_ACCESS_KEY` | AWS credentials with permission to list the relevant prefix and read, write, and delete its objects. |
   | `AW_BUCKET`, `AW_REGION`, `AW_PATH` | The bucket name, AWS region, and object key prefix, such as `restyle/dev` for the prefix. |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client credentials if you use Google sign-in. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as an authorized redirect URI. |
   | `RESEND_API_KEY`, `EMAIL_FROM` | Resend credentials and sender address if you enable password reset emails. |
   | `EXPO_PUBLIC_NEON_REALTIME_URL`, `NEON_REALTIME_SECRET` | The public WebSocket URL and server-side secret for the optional live quota display. |
   | `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT` | Optional credentials and endpoint for viewing designs stored before the S3 migration. |

3. Initialize the schema in your development database and start the app.

   ```bash
   npm run db:push
   npm start
   ```

   Press `w` for the web app. For native development, use an Expo development build. The project also provides `npm run ios` and `npm run android` for local native builds.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run test:validate
npm run build
```

`npm run build` type-checks the project and exports the web app and its Expo server routes.

## Deployment

Deploy the Expo web app and API routes to hosting that supports Expo server output. Set `BETTER_AUTH_URL` on the server to its public origin. For standalone native builds, replace the preview and production `EXPO_PUBLIC_API_URL` placeholders in [eas.json](eas.json) with the corresponding hosted API origins.

Deploy the `generate` function to the same Neon branch used by the Expo backend. From a terminal linked to that Neon project and branch, run:

```bash
npx neon deploy --env .env.local
npx neon env pull --file .env.local
```

Set the branch’s `NEON_BRANCH_ID` and `NEON_FUNCTION_HOST_SUFFIX` in the hosted Expo backend so it can locate the deployed function. Keep AWS, OpenAI, database, and authentication secrets in server environments.

## Project layout

| Path | Purpose |
| --- | --- |
| [`src/app/`](src/app/) | Expo Router screens and API routes |
| [`src/components/`](src/components/) | Shared UI and before-and-after comparison |
| [`src/lib/`](src/lib/) | API client, authentication, storage, and database schema |
| [`functions/generate.ts`](functions/generate.ts) | Authenticated image generation and result storage |
| [`neon.ts`](neon.ts) | Neon branch and function configuration |

## License

See [LICENSE](LICENSE).
