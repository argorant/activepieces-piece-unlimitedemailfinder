# Unlimited Email Finder for Activepieces

Find work email addresses inside your Activepieces flows with [Unlimited Email Finder](https://unlimitedemailfinder.com). Give it a name and a company domain and get back the work email, a status and a confidence. **Every plan is unlimited; plans differ only in speed.** Find emails for every lead, every account list and every new contact as often as you like.

Each person comes back `found`, `catch_all` or `not_found`, with a confidence from 0 to 100 and the address format of the company (`pattern`).

## Install

Activepieces lets you add community pieces published on npm.

1. In Activepieces open **Settings**, then **My Pieces** (on a platform, **Platform Admin**, then **Pieces**).
2. Click **Install Piece**, choose npm and enter the package name `@argorant/piece-unlimitedemailfinder`.
3. Add the Unlimited Email Finder step to a flow and create a connection with your API key.

Create the key in Unlimited Email Finder under [API keys](https://app.unlimitedemailfinder.com/api-keys). It starts with `uf_`.

## Actions

| Action | What it does |
| --- | --- |
| Find Email | Finds the work email of one person and returns email, status, confidence and pattern. |
| Find List | Sends up to 100,000 people as one list. The same person at the same company is looked up once. Optionally waits until the list is done and returns up to 10,000 rows, filtered by status if you like. |
| Get Job | Progress and counts of a list (queued, running, waiting, done or failed). |
| Get Job Results | One page of 1,000 rows, or up to 10,000 rows at once, with an optional status filter. Continue with `next_after`. |
| Get Account | Your plan and its speed per minute. |
| Custom API Call | Any other call to the Unlimited Email Finder API with your key already set. |

Find Email and Find List take the same fields.

- **Name Format** is either First and Last Name (two fields, like Maya and Chen) or Full Name (one field, like Maya Chen; titles like Dr. are dropped).
- **First Name**, **Last Name** or **Full Name** hold the name.
- **Company Domain** is the domain, like `amazon.com`. A website link or any address at the company works too.

In Find List, add one item per person, or map a list from an earlier step. Items with `first_name`, `last_name`, `full_name`, `domain`, `company_domain` or `website` are read as they are, so a Google Sheet or CRM export fits without a mapping step. Rows without a name or a domain are skipped and counted in `skipped`.

All actions also work as tools for Activepieces AI agents.

For a handful of people, use Find Email. For dozens or more, use Find List. A list moves at the full speed of your plan and needs one call instead of one per person.

## Output

Find Email returns the name you sent plus the result:

```json
{
  "first_name": "Maya",
  "last_name": "Chen",
  "email": "maya.chen@amazon.com",
  "status": "found",
  "confidence": 96,
  "pattern": "first.last",
  "domain": "amazon.com",
  "checked": "2026-12-01T10:00:00.000Z",
  "has_email": true
}
```

Each row of Find List and Get Job Results has `first_name`, `last_name`, `domain`, `email`, `status`, `confidence`, `pattern` and `has_email`. Find List also returns the job (`id`, `status`, `is_done`, `total`, `processed`, `found`, `catch_all`, `not_found`, `skipped`) plus `results_count`, `has_more_results` and `next_after`.

| status | Meaning | Typical next step |
| --- | --- | --- |
| `found` | A work email was found for this person. | Use it. |
| `catch_all` | The company accepts every address, so `email` is the most likely address, with a lower confidence. | Use it with care, or check it again later. |
| `not_found` | No email was found for this person. `email` is null. | Try another contact at the company. |

`confidence` goes from 0 to 100 and says how sure the answer is that the email reaches this person. `pattern` is the address format, like `first.last`, `flast` or `first`, and null when nothing was found.

## Quick start

1. Trigger **New Row** in Google Sheets, a new HubSpot contact or a webhook with a name and a company.
2. Step **Unlimited Email Finder, Find Email** with First Name `Maya`, Last Name `Chen` and Company Domain `amazon.com` mapped from the trigger.
3. Step **Router**. When `status` is `found`, write the email back and add the lead to the sequence. When it is `catch_all`, tag it for a softer touch. Anything else stops.

## Use cases

- **Fill in missing emails in a Google Sheet.** A schedule picks the rows with a name and a company but no email, finds them as one list and writes email, status and confidence back.
- **Turn a list of names into a sendable list.** Send the names from a trade show, LinkedIn or a webinar as one list and keep the rows where `has_email` is true.
- **Add the work email to every new lead.** A form or CRM sends a name and a website, and the piece finds the work email before the lead reaches your sequence.
- **Build account lists for outbound.** Map the decision makers of your target accounts, find their emails as one list and keep only `found` rows for your opening email.

## Errors and limits

When Unlimited Email Finder answers busy (429 with `Retry-After`, or 502, 503 or 504), the piece waits and tries again by itself, up to five times. Other errors stop the step with a message that says what to do, for a wrong key, no active plan, a domain without a mail server or too many lists in progress. Up to five lists can be in progress at once, and a list holds up to 100,000 people.

## Develop

This repo holds the piece in the layout of the Activepieces monorepo. To build it, copy the folder into an Activepieces checkout as `packages/pieces/community/unlimitedemailfinder`, then run these commands.

```bash
bun install
npx turbo run build lint --filter=@argorant/piece-unlimitedemailfinder
cd packages/pieces/community/unlimitedemailfinder && npx vitest run
npm run build-piece unlimitedemailfinder
```

`npm run build-piece` packs only the bundle, so run `node scripts/pack.mjs` in the piece folder next. It copies README.md and LICENSE into `dist` and packs the tarball that goes to npm, from `dist`.

The tests use a mocked `fetch`, block every network connection and make no outside calls. `scripts/live-check.mjs` runs each action once against the live API when `UNLIMITED_EMAIL_FINDER_API_KEY` is set and skips otherwise.

## Links

- [Unlimited Email Finder](https://unlimitedemailfinder.com)
- [API docs](https://unlimitedemailfinder.com/docs)
- [Support](https://unlimitedemailfinder.com/support)

License MIT.
