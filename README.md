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

## Deployment

Live site: https://neighborhood-listing-platform-iota.vercel.app/ 


## Lab 2 component hierarchy

```mermaid
flowchart TD
    A["Home page: src/app/page.tsx"] --> B["Existing introduction and features"]
    A --> C["Property listings section"]
    C --> D["SearchFilters"]
    C --> E["Listing grid"]
    E --> F["PropertyCard for each matching property"]
    A --> G["SponsorBanner"]
```

## Security and production hardening

See [the security audit notes](docs/security-hardening-audit.md) for the adapted
Next.js/Supabase controls, Docker Compose configuration, and verification scope.

## Go-to-market quality gate

See [CI verification](docs/go-to-market-ci.md) and the [operations runbook](RUNBOOK.md).
