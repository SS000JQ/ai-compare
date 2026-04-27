# Compare

Self-hosted multi-model AI comparison app built with Next.js 14, Prisma, SQLite, and Vercel AI SDK v4.

## Setup

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run create-admin -- --username admin --password "your-password"
npm run dev
```

Generate `APP_SECRET` with at least 32 random characters and keep it backed up. Changing it makes stored API keys impossible to decrypt.

## Docker

```bash
docker compose up -d --build
docker compose exec app npm run create-admin -- --username admin --password "your-password"
```

The compose file mounts `./data` into the container for SQLite and uploads.

## Usage

1. Sign in as admin.
2. Create invitations from `/api/admin/invitations` or use the admin account directly.
3. Add provider API keys in `/settings`.
4. Use `/chat` for single-model streaming.
5. Use `/compare` to stream multiple models in parallel.

## Security Notes

API keys are encrypted with AES-256-GCM before storage. API key lists never return plaintext or ciphertext. User-owned resources are queried with `userId` isolation. Uploaded files are stored under generated paths in `data/uploads` and only metadata is exposed.
