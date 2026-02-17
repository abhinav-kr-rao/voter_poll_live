# 🗳️ Voter Polling App

A real-time polling application built with **Next.js 16**, **Supabase**, and **Tailwind CSS**. Create polls, share them with a link, and watch votes roll in live.

---

## Features

- **Create polls** with a question and multiple options
- **One-click voting** with instant UI feedback (optimistic updates)
- **Live results** — vote counts update in real time across all viewers
- **Share polls** via a shareable URL with one-click copy
- **Duplicate vote prevention** via IP-based and localStorage checks
- **Dark mode** support via `next-themes`

---

## Tech Stack

| Layer       | Technology                          |
| ----------- | ----------------------------------- |
| Framework   | Next.js 16 (App Router, Turbopack)  |
| Database    | Supabase (PostgreSQL)               |
| Realtime    | Supabase Realtime (Postgres Changes)|
| Styling     | Tailwind CSS + shadcn/ui            |
| Icons       | Lucide React                        |

---

## Getting Started

### Prerequisites

- **Node.js** v18+
- **npm** (or pnpm)
- A **Supabase** project ([create one here](https://supabase.com/dashboard))

### 1. Clone and install

```bash
git clone <your-repo-url>
cd app-wiht-supabase
npm install
```

### 2. Set up environment variables

Copy the example env file and fill in your Supabase credentials:

```bash
cp .env.example .env
```

Edit `.env`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

You can find these in your [Supabase project settings → API](https://app.supabase.com/project/_/settings/api).

### 3. Set up the database

Run the following SQL in the **Supabase SQL Editor** to create the required tables:

```sql
-- Polls table
create table polls (
  id uuid default gen_random_uuid() primary key,
  question text not null,
  created_at timestamptz default now()
);

-- Options table
create table options (
  id uuid default gen_random_uuid() primary key,
  text text not null,
  poll_id uuid references polls(id) on delete cascade,
  vote_count int default 0
);

-- Votes table (for IP-based duplicate prevention)
create table votes (
  id uuid default gen_random_uuid() primary key,
  poll_id uuid references polls(id) on delete cascade,
  ip_address text not null,
  created_at timestamptz default now(),
  unique(poll_id, ip_address)
);
```

Then create the RPC function for safe vote incrementing:

```sql
create or replace function increment_vote(option_id uuid)
returns void as $$
begin
  update options
  set vote_count = vote_count + 1
  where id = option_id;
end;
$$ language plpgsql security definer;
```

### 4. Enable Realtime

In the Supabase dashboard, go to **Database → Tables → `options`** and toggle **Enable Realtime** on.

### 5. Set up Row Level Security (RLS)

```sql
-- Allow public read access
alter table polls enable row level security;
create policy "Allow public read on polls" on polls for select using (true);
create policy "Allow public insert on polls" on polls for insert with check (true);

alter table options enable row level security;
create policy "Allow public read on options" on options for select using (true);
create policy "Allow public insert on options" on options for insert with check (true);

alter table votes enable row level security;
create policy "Allow public insert on votes" on votes for insert with check (true);
```

### 6. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to start creating polls.

---

## Fairness Mechanisms

Two layers prevent duplicate voting:

### 1. IP-Based Check (Server-Side)

When a user votes, the API route (`app/api/vote/route.ts`) extracts their IP address from the `x-forwarded-for` header and attempts to insert a row into the `votes` table with a `(poll_id, ip_address)` unique constraint.

- If the IP has **not** voted on this poll → the row is inserted, and the vote count is incremented via the `increment_vote` RPC.
- If the IP has **already** voted → the unique constraint rejects the insert (error code `23505`), and the API returns `403 Forbidden`.

This is the **primary** anti-fraud mechanism and cannot be bypassed from the client.

### 2. localStorage Check (Client-Side)

After a successful vote, the client stores `poll_voted_{id} = true` in `localStorage`. On page load, the component checks for this key and disables the vote buttons if it exists.

- Provides **instant feedback** — users see they've already voted without making an API call.
- Acts as a **UX convenience layer** on top of the server-side IP check.
- Can be bypassed by clearing browser storage (but the IP check still prevents the vote).

---

## Realtime Implementation

Vote counts update live via **three complementary mechanisms**:

### 1. Optimistic Update

When a user clicks an option, the UI **immediately** increments the count by 1 before the API responds. If the API returns an error (e.g., "already voted"), the count is reverted.

### 2. Supabase Realtime (WebSocket)

The poll page subscribes to Postgres Changes on the `options` table, filtered by `poll_id`:

```ts
supabase
  .channel(`poll-${id}-options`)
  .on("postgres_changes", {
    event: "*",
    schema: "public",
    table: "options",
    filter: `poll_id=eq.${id}`,
  }, () => {
    fetchOptions(); // Refetch from DB on any change
  })
  .subscribe();
```

When any option's `vote_count` is updated, Supabase pushes the event to all connected clients, which triggers a fresh data fetch.

### 3. Polling Fallback

A `setInterval` refetches options from the database every **5 seconds**. This ensures the UI updates even if the Realtime WebSocket connection wasn't properly established (e.g., after client-side navigation).

---

## Known Limitations

| Limitation | Details |
| --- | --- |
| **Shared IP addresses** | Users on the same Wi-Fi, VPN, or corporate network share a public IP. Only the first person can vote — all others will be blocked. |
| **localStorage bypass** | Clearing browser storage removes the client-side vote check. However, the server-side IP check still prevents the actual vote from being recorded. |
| **No authentication** | The app doesn't use user accounts. Vote fairness relies entirely on IP addressing. |
| **IPv6 vs IPv4** | Different network configurations may expose different IP formats. A user switching between Wi-Fi and mobile data could potentially vote twice (different IPs). |
| **localhost IP** | When running locally, all requests come from `127.0.0.1` or `::1`, so only one vote per poll is possible during local development. Use incognito + clear the `votes` table to test multiple votes. |

---

## Project Structure

```
app/
├── page.tsx                  # Homepage — poll creation form
├── api/vote/route.ts         # API route — handles voting with IP check
├── poll/[id]/
│   ├── layout.tsx            # Suspense wrapper for the poll page
│   ├── page.tsx              # Server component — resolves params
│   └── poll-client.tsx       # Client component — voting UI + Realtime
lib/
├── types.ts                  # TypeScript interfaces (Poll, Option, Vote)
└── supabase/
    ├── client.ts             # Browser Supabase client
    └── server.ts             # Server Supabase client
```
