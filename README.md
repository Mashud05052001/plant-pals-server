# 🌿 Plant Pals — Server (REST API)

The backend for **Plant Pals**, a social platform where gardeners share posts, photos and tips. It handles accounts, posts, comments, votes, follows, favourites, premium (verified) content, payments and email.

| | |
|---|---|
| **API (live)** | https://plant-pals-server.vercel.app |
| **Website (live)** | https://plant-pals-client.vercel.app |
| **Client repository** | https://github.com/Mashud05052001/plant-pals-client |
| **Base path** | `/api/v1` |

---

## Table of contents

1. [Tech stack](#tech-stack)
2. [Getting started](#getting-started)
3. [Environment variables](#environment-variables)
4. [Scripts](#scripts)
5. [Project structure](#project-structure)
6. [API guidelines](#api-guidelines) — auth, responses, errors, pagination, uploads
7. [API reference](#api-reference)
   - [Auth](#auth--apiv1auth)
   - [Users](#users--apiv1users)
   - [Posts](#posts--apiv1posts)
   - [Comments](#comments--apiv1comments)
   - [Categories](#categories--apiv1category)
   - [Payments](#payments--apiv1payment)
8. [Business rules](#business-rules)
9. [Data models](#data-models)
10. [Deployment (Vercel)](#deployment-vercel)

---

## Tech stack

| Area | Tools |
|---|---|
| Runtime / language | Node.js 24, TypeScript |
| Web framework | Express |
| Database | MongoDB with Mongoose (transactions for multi-document changes) |
| Validation | Zod |
| Auth | JSON Web Tokens (access + refresh), bcryptjs password hashing |
| Images | Cloudinary through `multer` + `multer-storage-cloudinary` |
| Email | Nodemailer (Gmail SMTP with an App Password) |
| Payments | aamarPay (sandbox or live) |
| Hosting | Vercel (`@vercel/node`) |

---

## Getting started

### Prerequisites

- **Node.js 24** (the version pinned in `package.json → engines`)
- **pnpm** (recommended — a `pnpm-lock.yaml` is committed) or npm
- A **MongoDB** database (MongoDB Atlas works well). Transactions are used, so it must be a replica set — every Atlas cluster is.
- A **Cloudinary** account (image uploads)
- A **Gmail** account with an **App Password** (password-reset and contact emails)
- An **aamarPay** store (the public sandbox credentials work for testing)

### Install and run

```bash
git clone https://github.com/Mashud05052001/plant-pals-server.git
cd plant-pals-server
pnpm install            # or: npm install
# create .env (see the next section)
pnpm start:dev          # http://localhost:5000
```

Open `http://localhost:5000` — you should see:

```json
{ "success": true, "message": "🔥 Welcome to the PlantPals API" }
```

On the first start the server **seeds the super-admin** account from the `ADMIN_*` variables if it doesn't exist yet.

---

## Environment variables

Create a `.env` file in the project root. **Never commit it.**

```env
# ── App ─────────────────────────────────────────────
NODE_ENV=development
PORT=5000
BACKEND_API=http://localhost:5000/api/v1
# allowed website origins for CORS (comma-separated); the first one is used
# for links back to the site (e.g. after a payment)
FRONTEND_URL=http://localhost:3000,https://plant-pals-client.vercel.app

# ── Database ────────────────────────────────────────
DATABASE_URL=mongodb+srv://<user>:<password>@<cluster>/PlantPals?retryWrites=true&w=majority

# ── Security ────────────────────────────────────────
BCRYPT_SALT_ROUNDS=12
JWT_ACCESS_SECRET=<long-random-string>
JWT_ACCESS_EXPIRES_IN=1d
JWT_REFRESH_SECRET=<another-long-random-string>
JWT_REFRESH_EXPIRES_IN=30d

# ── Super-admin (created automatically on first start) ──
ADMIN_NAME=Your Name
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<strong-password>
ADMIN_PROFILE_PICTURE=https://...
ADMIN_COVER_PICTURE=https://...
ADMIN_MOBILE_NUMBER=01XXXXXXXXX

# ── Cloudinary ──────────────────────────────────────
CLOUDINARY_CLOUD_NAME=<cloud-name>
CLOUDINARY_API_KEY=<api-key>
CLOUDINARY_API_SECRET=<api-secret>

# ── Email (Gmail + App Password) ────────────────────
SENDER_EMAIL=youraccount@gmail.com
SENDER_APP_PASS=<16-character-app-password>
# inbox that receives Contact Us messages (optional, defaults to SENDER_EMAIL)
CONTACT_US_EMAIL=support@example.com

# ── aamarPay ────────────────────────────────────────
AAMARPAY_STORE_ID=aamarpaytest
AAMARPAY_SIGNATURE_ID=dbb74894e82415a2f7ff0ec3a97e4183
AAMARPAY_URL=https://sandbox.aamarpay.com/jsonpost.php
AAMARPAY_VERIFY_URL=https://sandbox.aamarpay.com/api/v1/trxcheck/request.php

# ── Social login (optional — leave empty to hide the button) ──
GOOGLE_CLIENT_ID=<id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<secret>
GITHUB_CLIENT_ID=<id>
GITHUB_CLIENT_SECRET=<secret>
```

| Variable | Required | What it's for |
|---|:-:|---|
| `NODE_ENV` | ✔ | `development` adds the error stack to error responses |
| `PORT` | ✔ | Local port (Vercel ignores it) |
| `BACKEND_API` | ✔ | Public URL of this API **including `/api/v1`** — aamarPay sends the user back here after paying |
| `FRONTEND_URL` | ✔ | Website origin(s), comma-separated. Used for CORS and for "back to the site" links |
| `DATABASE_URL` | ✔ | MongoDB connection string (include the database name, e.g. `/PlantPals`) |
| `BCRYPT_SALT_ROUNDS` | ✔ | Cost of password hashing (10–12 is typical) |
| `JWT_ACCESS_SECRET` / `JWT_ACCESS_EXPIRES_IN` | ✔ | Signing secret and lifetime of access tokens |
| `JWT_REFRESH_SECRET` / `JWT_REFRESH_EXPIRES_IN` | ✔ | Signing secret and lifetime of refresh tokens |
| `ADMIN_*` | ✔ | The super-admin seeded on start. This account can't be deleted or demoted |
| `CLOUDINARY_*` | ✔ | Where post and profile images are stored |
| `SENDER_EMAIL` / `SENDER_APP_PASS` | ✔ | Gmail account + App Password used to send emails |
| `CONTACT_US_EMAIL` | – | Inbox for the Contact Us form (falls back to `SENDER_EMAIL`) |
| `AAMARPAY_*` | ✔ | aamarPay store credentials and endpoints |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | – | "Continue with Google". The website hides the button when these are empty |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | – | "Continue with GitHub". Same as above |

> Tip: generate JWT secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

---

## Scripts

| Command | What it does |
|---|---|
| `pnpm start:dev` | Run with auto-reload (`ts-node-dev`) — use this while developing |
| `pnpm build` | Compile TypeScript to `dist/` |
| `pnpm start:prod` | Run the compiled server (`node dist/server.js`) |
| `pnpm start` | Compile in watch mode and run with nodemon |
| `pnpm lint` / `pnpm lint:fix` | ESLint |
| `pnpm prettier:fix` | Format the source |

---

## Project structure

```
src/
├── server.ts                 # connects MongoDB, seeds the admin, starts Express
├── app.ts                    # CORS, JSON/cookie parsers, routes, error handlers
└── app/
    ├── config/               # reads .env
    ├── routes/               # mounts every module under /api/v1
    ├── modules/
    │   ├── auth/             # register, login, tokens, password reset, contact email
    │   ├── user/             # profiles, follow, admin user management, dashboard stats
    │   ├── post/             # posts, votes, favourites
    │   ├── comment/
    │   ├── category/
    │   └── payment/          # aamarPay verification payments
    ├── middleware/           # auth / optionalAuth, validation, rate limit, errors
    ├── builder/QueryBuilder.ts   # search, filter, sort, paginate, fields
    ├── errors/               # Zod / Mongoose / Multer error formatters
    ├── utils/                # JWT, email, Cloudinary cleanup, seeding, verification
    └── zod/                  # image upload validation
public/payment.html           # page shown after a payment (success / failed)
```

Each module follows the same pattern: `*.route.ts → *.validation.ts → *.scontroller.ts → *.service.ts → *.model.ts`.

---

## API guidelines

### Base URL

```
Local:  http://localhost:5000/api/v1
Live:   https://plant-pals-server.vercel.app/api/v1
```

### Authentication

1. Log in with `POST /auth/login`. The response contains an **`accessToken`** and a **`refreshToken`**.
2. Send the access token on protected requests:

   ```http
   Authorization: Bearer <accessToken>
   ```

3. When the access token expires, get a new one from `POST /auth/refresh-token`. This endpoint reads the **`refreshToken` cookie**, so send the request with the cookie (`credentials: "include"`).
4. Tokens issued **before a password change** stop working immediately. The user must log in again.

Access levels used in the tables below:

| Label | Meaning |
|---|---|
| **Public** | No token needed |
| **Optional** | Works without a token; with a valid token the response is personalised (e.g. premium posts for verified members) |
| **User** | Any logged-in account (`USER` or `ADMIN`) |
| **Admin** | `ADMIN` role only |

### Request bodies

- JSON bodies need `Content-Type: application/json`.
- **Uploads use `multipart/form-data`.** When a request has both data and files (creating a post), put the JSON in a text field called **`data`**:

  ```
  data   = {"title":"My monstera","category":"<categoryId>","description":"<p>…</p>","isPremium":false}
  images = <file>   (repeat up to 4 times)
  ```

- Image rules: **PNG / JPG / JPEG**, **max 3 MB each**, **max 4 images per post**. If validation fails, uploaded files are removed from Cloudinary automatically.

### Success response

```json
{
  "success": true,
  "message": "Posts retrieved successfully",
  "data": { }
}
```

List endpoints with pagination return `data: { data: [...], meta: {...} }`:

```json
{
  "success": true,
  "message": "…",
  "data": {
    "data": [ /* items */ ],
    "meta": { "totalData": 42, "limit": 10, "page": 2, "skip": 10, "totalPage": 5 }
  }
}
```

### Error response

```json
{
  "success": false,
  "message": "Title must be at least 4 characters long",
  "errorSources": [{ "path": "title", "message": "Title must be at least 4 characters long" }],
  "stack": null
}
```

| Status | When |
|---|---|
| `400` | Validation failed, bad IDs, or invalid action (e.g. voting on your own post) |
| `401` | Missing, invalid or outdated token, or wrong role |
| `403` | Not allowed: wrong password, someone else's post or comment, or premium content without verification |
| `404` | Resource not found |
| `406` | Protected action (e.g. changing the super-admin's role) |
| `409` | Conflict (e.g. duplicate category, category still used by posts) |
| `429` | Too many requests (Contact Us form) |
| `500` | Unexpected server error |

### Query parameters for lists

| Param | Example | Notes |
|---|---|---|
| `searchTerm` | `?searchTerm=monstera care` | Case-insensitive text search on the endpoint's searchable fields. Treated literally (no regex) and cut to 100 characters |
| `page` | `?page=2` | Starts at 1 |
| `limit` | `?limit=5` | Default 10 |
| `sort` | `?sort=-createdAt` or `?sort=-upvote,title` | Comma-separated; `-` = descending |
| `fields` | `?fields=title,images` | Return only these fields |
| *any other field* | `?category=<id>` or `?category=<id1>,<id2>` | Exact-match filter; comma = "any of" |

---

## API reference

### Auth — `/api/v1/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/register` | Public | Create an account (always role `USER`) |
| POST | `/login` | Public | Log in, returns tokens |
| POST | `/change-password` | User | Change your password |
| POST | `/refresh-token` | Public (cookie) | New access token from the `refreshToken` cookie |
| POST | `/forget-password` | Public | Email a 6-digit reset code |
| POST | `/check-reset-code` | Public | Check that a reset code is valid |
| POST | `/reset-password` | Public | Set a new password with the code |
| POST | `/send-contact-email` | Public · **5 per hour per IP** | Send a Contact Us message to the site inbox |
| GET | `/oauth/providers` | Public | Which social logins are set up: `{ "google": true, "github": false }` |
| GET | `/oauth/:provider/url` | Public | Consent-page URL for `google` / `github` (`?redirectUri=&state=`) |
| POST | `/oauth/:provider` | Public · 30 per 10 min per IP | Swap the provider's one-time `code` for Plant Pals tokens |

<details>
<summary><b>Request / response examples</b></summary>

**POST `/auth/register`**
```json
{ "name": "Rafi Ahmed", "email": "rafi@example.com", "password": "secret123" }
```
A `role` field, if sent, is ignored.

**POST `/auth/login`**
```json
{ "email": "rafi@example.com", "password": "secret123" }
```
Response `data`:
```json
{ "accessToken": "eyJhbGciOi…", "refreshToken": "eyJhbGciOi…" }
```
The access token payload contains `email`, `role`, `name`, `profilePicture` and the user's `_id`.

**POST `/auth/change-password`** (User)
```json
{ "oldPassword": "secret123", "newPassword": "evenMoreSecret456" }
```
Accounts created with Google/GitHub have no password yet. They send only `newPassword` to set their first one. `GET /users/me` returns `hasPassword` so the website knows which form to show.

**POST `/auth/refresh-token`** — no body; requires the `refreshToken` cookie. Returns `{ "accessToken": "…" }`.

**POST `/auth/forget-password`**
```json
{ "email": "rafi@example.com" }
```
Emails a 6-digit code. The code is valid for **10 minutes**, allows **5 wrong attempts**, and a new code can be requested once per **minute**.

**POST `/auth/check-reset-code`**
```json
{ "email": "rafi@example.com", "code": "482913" }
```

**POST `/auth/reset-password`**
```json
{ "email": "rafi@example.com", "code": "482913", "password": "brandNewPass789" }
```

**POST `/auth/send-contact-email`**
```json
{ "userName": "Rafi", "userEmail": "rafi@example.com", "message": "Hi! I have a question about…" }
```
Name 3–100 characters, message 3–3000. The message always goes to `CONTACT_US_EMAIL`; any recipient field sent by the client is ignored.
</details>

<details>
<summary><b>Google / GitHub login</b></summary>

The authorization-code flow. Client secrets never leave the server.

```
Website                          API                               Google / GitHub
  │ GET /oauth/google/url ───────▶ │ checks redirectUri               │
  │ ◀──────── { url } ──────────── │                                  │
  │ browser → consent page ───────────────────────────────────────────▶ │
  │ ◀──── back to <site>/api/auth/oauth/google/callback?code&state ─── │
  │ checks state (cookie)          │                                  │
  │ POST /oauth/google {code,…} ─▶ │ code → access token ────────────▶ │
  │                                │ ◀──── verified email + profile ── │
  │ ◀── { accessToken, refreshToken } (find / link / create account)   │
```

**Request formats**
```json
// GET /auth/oauth/google/url?redirectUri=https://plant-pals-client.vercel.app/api/auth/oauth/google/callback&state=<random 16-200 chars>
// POST /auth/oauth/google
{ "code": "<code from provider>", "redirectUri": "https://plant-pals-client.vercel.app/api/auth/oauth/google/callback" }
```

**Rules**
- `redirectUri` must be `<an origin in FRONTEND_URL>/api/auth/oauth/<provider>/callback`; anything else is rejected.
- The provider must report a **verified email**. For GitHub, the primary verified address is used.
- **Same provider account again** → logs into the same Plant Pals account.
- **Email already registered** → the provider is linked to that account. The password still works, and an empty avatar is filled from the provider. A second, different account from the same provider can't be linked to one email.
- **New email** → a `USER` account is created with the provider's name and avatar, and no password. Email/password login tells such users to use the button, or set a password with "Forgot password" or "Set password" in their profile.
- Provider IDs (`authProviders`) are never returned by the API.

**Setting up the providers**
1. **Google:** [Google Cloud Console](https://console.cloud.google.com/) → *APIs & Services* → *OAuth consent screen*, then *Credentials* → *Create OAuth client ID* (Web application). Authorized redirect URIs:
   - `http://localhost:3000/api/auth/oauth/google/callback`
   - `https://plant-pals-client.vercel.app/api/auth/oauth/google/callback`
2. **GitHub:** *Settings* → *Developer settings* → *OAuth Apps* → *New OAuth App*. A GitHub OAuth app has **one** callback URL, so make one app for local and one for live:
   - Homepage URL: your site
   - Callback URL: `<site>/api/auth/oauth/github/callback`
3. Put the IDs and secrets in the server's `.env` (and in Vercel), and restart or redeploy. The buttons appear within 5 minutes.
</details>

---

### Users — `/api/v1/users`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/me` | User | Your own account. Add `?populate=myPosts,favouritePosts,following,followers` to expand any of these |
| PATCH | `/update-me` | User | Update `name` and/or `bio` |
| PATCH | `/update-profile-picture` | User | Upload a new profile picture (`multipart`, field **`image`**) |
| POST | `/follow/:id` | User | **Toggle** follow / unfollow the user `:id` |
| GET | `/:id` | Optional | Public profile with the user's posts |
| DELETE | `/:id` | User | Delete an account (yourself; admins can delete anyone except the super-admin) |
| GET | `/all` | Admin | All users — supports `searchTerm` (name, email), `page`, `limit` (max 50) and filters like `role=ADMIN` |
| GET | `/dashboard` | Admin | Monthly stats for a year: `?year=2026` (defaults to the current year) |
| PATCH | `/change-role/:id` | Admin | Toggle a user between `USER` and `ADMIN` |

<details>
<summary><b>Details</b></summary>

**PATCH `/users/update-me`**
```json
{ "name": "Rafi A.", "bio": "Balcony gardener 🌱" }
```
At least one field is required.

**PATCH `/users/update-profile-picture`** — `multipart/form-data` with one file in the field `image`.

**GET `/users/:id`** — the email is only included for **the user themself or an admin**. Premium posts in `myPosts` are only included for the owner, verified members and admins.

**GET `/users/dashboard?year=2026`** — returns 12 items (January–December):
```json
[{ "month": 1, "newUsers": 4, "newPosts": 9, "countPayments": 2, "totalPaymentsCollection": 10 }, …]
```

**PATCH `/users/change-role/:id`** — no body. You can't change your own role or the super-admin's.

**DELETE `/users/:id`** — runs in one transaction. It removes:
- the user's posts, and the comments on those posts
- the user's own comments
- those posts from everyone's favourites
- the user's votes, with vote counts corrected
- the user from everyone's followers and following lists

Payment records are kept for accounting; the admin payment list shows them as "Deleted user".
</details>

---

### Posts — `/api/v1/posts`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Optional | List posts (search, filter, sort, paginate) |
| GET | `/:id` | Optional | One post. Premium posts return **403** unless you're the author, verified or an admin |
| POST | `/` | User | Create a post (`multipart`: `data` + 1–4 `images`) |
| PATCH | `/:id` | User | Edit your own post (only the author can edit) |
| DELETE | `/:id` | User | Delete your post (admins can delete any) |
| POST | `/vote` | User | Upvote or downvote a post |
| POST | `/favourite/:id` | User | Add or remove a post from your favourites |

<details>
<summary><b>Details</b></summary>

**GET `/posts`** query examples:

```
/posts?page=1&limit=5&sort=-createdAt                 newest first
/posts?searchTerm=succulent&sort=-upvote              search in title + description
/posts?category=<categoryId>                          one category
/posts?isPremium=true                                 premium only (verified/admin)
/posts?user=<userId>                                  one author's posts
/posts?fields=gallery_images&limit=100                only image URLs (used by the gallery)
```

Premium posts are **never** returned to visitors or unverified users, whatever the query. Author emails are never included.

**POST `/posts`** (`multipart/form-data`)
```
data   = {"title":"Repotting a monstera","category":"<categoryId>","description":"<p>Step 1…</p>","isPremium":false}
images = file1.jpg, file2.png      (1–4 files, ≤ 3 MB each)
```
- `title` at least 4 characters
- `description` (HTML from the editor) at least 4 characters
- `isPremium` is optional (default `false`). The website only shows the premium switch to verified members.

**PATCH `/posts/:id`** — any of `title`, `description`, `category`, `isPremium` (at least one):
```json
{ "title": "Repotting a monstera (updated)" }
```

**POST `/posts/vote`**
```json
{ "postId": "<postId>", "value": 1 }
```
`1` means upvote and `-1` means downvote.
- You can't vote on your own post.
- You can vote on a post only once, and the vote can't be changed.
- Premium posts need verification.

**POST `/posts/favourite/:id`**
```json
{ "value": "add" }
```
`"add"` or `"remove"`.
</details>

---

### Comments — `/api/v1/comments`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/:postId` | Public | All comments of a post (with author name and picture) |
| POST | `/` | User | Add a comment |
| PATCH | `/:commentId` | User | Edit **your** comment |
| DELETE | `/:commentId` | User | Delete **your** comment |

```json
// POST /comments
{ "post": "<postId>", "message": "Lovely leaves! How often do you water it?" }

// PATCH /comments/:commentId
{ "message": "Edited message" }
```

---

### Categories — `/api/v1/category`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public | All categories |
| POST | `/` | Admin | Create a category |
| PATCH | `/:id` | Admin | Rename a category |
| DELETE | `/:id` | Admin | Delete a category (**409** if any post uses it) |
| DELETE | `/` | Admin | Delete all categories (only when no post uses any category) |

```json
// POST /category   or   PATCH /category/:id
{ "name": "indoor plants" }
```
Names are trimmed and capitalised ("Indoor plants"). Duplicates are rejected ignoring letter case.

---

### Payments — `/api/v1/payment`

Users pay a **$5 verification fee** through aamarPay to become **verified for one month**. If they're still verified when they pay again, the new month is added to the end of the current one. Verified users can read and write premium posts and get a badge.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/` | User | Start a payment — returns the aamarPay checkout URL |
| POST | `/success` | aamarPay | Gateway callback after a successful payment |
| POST | `/failed` | aamarPay | Gateway callback after a failed payment |
| GET / POST | `/cancel` | aamarPay | Gateway "Cancel" button — removes the unfinished payment and returns to `/profile` |
| GET | `/` | Admin | All payments (newest first) |

**POST `/payment`**
```json
{ "customerPhone": "01712345678" }
```
The phone must be a Bangladeshi mobile number (`01XXXXXXXXX` or `+8801XXXXXXXXX`). The price and return links are set by the server; `totalAmount` and `cancleUrl` from older clients are ignored.

Response `data` is the aamarPay checkout response. Send the user's browser to its `payment_url`.

**Flow**

```
Website ──POST /payment──▶ API ──▶ aamarPay checkout
                                       │
         ┌─────────────────────────────┼──────────────────────────┐
     success                        failed                     cancel
 POST /payment/success        POST /payment/failed       /payment/cancel
 • checks the transaction     • result page              • unpaid record deleted
   with aamarPay              • "Back to my profile"     • redirect to /profile
 • marks the payment paid
 • extends verification by 1 month
 • result page → "Back to my profile"
```

Unpaid payment records older than **1 hour** are cleaned up automatically.

---

## Business rules

| Topic | Rule |
|---|---|
| Posts | Only the author can edit a post; the author or an admin can delete it |
| Roles | `USER` and `ADMIN`. New accounts are always `USER`. Admins can promote or demote others, but not themselves or the super-admin |
| Super-admin | The `ADMIN_EMAIL` account is seeded on start and can't be deleted or demoted |
| Verification | Paid monthly ($5). When it expires, the badge is removed automatically on the user's next request |
| Premium content | Visible only to the author, verified members and admins. Hidden from lists, profiles and favourites for everyone else, and blocked (403) for single-post views and votes |
| Privacy | Other people's emails are never returned by public endpoints |
| Votes | One vote per user per post, final; no voting on your own post |
| Following | `POST /users/follow/:id` toggles; you can't follow yourself |
| Categories | Unique ignoring letter case; can't be deleted while posts use them |
| Contact form | Max 5 messages per IP per hour; always delivered to the site inbox |
| Password reset | 6-digit code, 10 minutes, 5 attempts, 1 new code per minute |
| Social login | Verified email required; links to an existing account with the same email; new accounts start without a password |

---

## Data models

<details>
<summary><b>User</b></summary>

| Field | Type | Notes |
|---|---|---|
| `name`, `email` | String | email unique |
| `password` | String | hashed, never returned |
| `bio`, `profilePicture` | String | |
| `role` | `USER` \| `ADMIN` | default `USER` |
| `myPosts`, `favouritePosts` | ObjectId[] → Post | |
| `following`, `followers` | ObjectId[] → User | |
| `isVerified` | Boolean | |
| `verifiedValidity` | Date | end of the paid month |
| `changePasswordAt` | Date | older tokens are rejected |
| `resetPasswordCode` + attempt and expiry fields | | password reset |
</details>

<details>
<summary><b>Post</b></summary>

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → User | author |
| `title`, `description` | String | description is HTML |
| `category` | ObjectId → Category | |
| `images` | String[] | Cloudinary URLs |
| `upvote`, `downvote` | Number | |
| `voatingUsers` | `{ user, value: 1 \| -1 }[]` | |
| `comments` | ObjectId[] → Comment | |
| `isPremium` | Boolean | |
| `createdAt`, `updatedAt` | Date | |
</details>

<details>
<summary><b>Comment, Category, Payment</b></summary>

- **Comment** — `user` (→ User), `post` (→ Post), `message`, timestamps
- **Category** — `name`
- **Payment** — `user` (→ User), `amount`, `userPhone`, `transactionId`, `isPaid`, timestamps
</details>

---

## Deployment (Vercel)

The project deploys to Vercel as a Node function (`vercel.json` → `src/server.ts`, with `public/**` included for the payment result page).

1. Import the GitHub repository in Vercel. Every push to `main` deploys automatically.
2. Add **all** environment variables from the table above in *Project → Settings → Environment Variables*:
   - Set `BACKEND_API` to `https://<your-api>.vercel.app/api/v1`.
   - Set `FRONTEND_URL` to your website URL.
3. Node.js version comes from `package.json → engines` (`24.x`).
4. In MongoDB Atlas → *Network Access*, allow Vercel to connect (e.g. `0.0.0.0/0`).

---

Made with 🌿 for plant lovers everywhere.
