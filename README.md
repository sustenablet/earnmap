# Earnmap
A mobile-first app for tracking Amazon Flex blocks, budgeting, and managing personal accounts. The live app is at [earnmap.vercel.app](https://earnmap.vercel.app).

## Development
- Install dependencies with `npm ci`.
- Run service tests with `npm test` and backup merge tests with `node tests/import-merge.cjs`.
- Start the development app with `node tests/mock-server.mjs`, then open http://localhost:8761. This uses a temporary test database, not production data.

## Production
The front end is a progressive web app. Vercel serves the static files and the account API, which uses private Vercel Blob storage. Production credentials are configured separately in Vercel. Do not commit environment files, account backups, or real user data.
