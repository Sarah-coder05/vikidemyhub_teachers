# Vikidemy Teachers

A self-serve platform where independent tutors manage their own private students, schedule sessions, and teach live classes in the browser. Sister product to [Vikidemy Hub](https://vikidemyhub.com), served at **teachers.vikidemyhub.com**.

## Stack

- **Next.js** (App Router) + **TypeScript**
- **Tailwind CSS**
- **Supabase**: auth & database
- **Paystack**: payments
- **Resend**: transactional email
- **Vercel**: hosting

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

Open http://localhost:3000.

## Structure

```
src/
  app/
    (marketing)/   public pages
    (auth)/        sign-in / sign-up
    (dashboard)/   tutor dashboard
  components/
  lib/
  types/
```
