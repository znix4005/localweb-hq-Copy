This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## LocalWeb HQ setup

### Database migrations

Run these files in Supabase SQL Editor, in this order:

1. `supabase/migrations/202612010002_service_role_membership_access.sql`
2. `supabase/migrations/202612020001_operations_suite.sql`

The second migration adds project tasks, customer request links, approval records, website monitoring history, privacy-conscious page-view analytics, invoice records, and managed-user last-login timestamps.

### Scheduled website monitoring

The Vercel cron job in `vercel.json` checks live websites daily at 08:00 UTC. Add a strong random `CRON_SECRET` environment variable to the Vercel project. Vercel sends it as a bearer token to `/api/cron/monitor`. Without that variable, scheduled checks return 401. Owners and admins can also run a manual check from Operations.

### AI workspace

The AI assistant can extract text from PDF, DOCX, and XLSX attachments. Scanned PDFs need OCR and are not automatically transcribed. Image analysis requires an Ollama model with vision capability; the current `qwen2.5-coder:7b` model is text-only.

The AI can propose source-file replacements. A proposal enters the approval queue and is not written until the workspace owner approves and applies it from the local application. Each applied change is backed up in `.localwebhq-backups/`. Applying source changes is intentionally disabled on Vercel.

### Integrations still requiring credentials

GitHub publishing, Vercel deployment controls, and payment processing still require their respective account connections and credentials. To make customer request forms and analytics scripts publicly reachable, the deployed LocalWeb HQ domain must be accessible to website visitors; Vercel deployment protection currently blocks unauthenticated visitors. Analytics also requires adding the generated tracking snippet to each customer website. Invoice records in Operations are tracking records only; they do not charge customers.
