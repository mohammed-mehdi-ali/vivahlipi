# VivahLipi

An illustrated Indian wedding invitation studio with a responsive catalogue, invitation editor, shareable invitations, RSVPs, enquiry forms and studio order management.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm start
```

Open http://localhost:3000. The local server creates private studio access data under `data/`. Keep that directory private and backed up. To set your own studio key, configure `CONTACT_ADMIN_TOKEN` with at least 24 random characters.

## Cloudflare deployment

The Worker uses a D1 database and static assets. Install Wrangler, sign in, create a D1 database and replace the placeholder database ID in `wrangler.jsonc`. Configure a verified email sender for your Cloudflare account in `CLOUDFLARE_EMAIL_FROM`.

```sh
npx wrangler login
npx wrangler d1 create vivahlipi
npx wrangler d1 migrations apply vivahlipi --remote
npx wrangler secret put CONTACT_ADMIN_TOKEN
npx wrangler secret put ENQUIRY_EMAIL
npx wrangler deploy
```

Set secrets privately using the platform tools. Email delivery requires a configured and verified sender. Configure Razorpay credentials separately if enabling automated payments. Manual order confirmation is available in the studio.

## Privacy and security

Never commit environment files, private access keys, customer enquiries, invitation records or database exports. The included ignore rules exclude local runtime data. Configure HTTPS and persistent storage for production. Review the privacy policy and retention practices before accepting real customer data.

## Assets

Illustration SVGs are included in `public/assets/`. Font license files are in the same directory.
