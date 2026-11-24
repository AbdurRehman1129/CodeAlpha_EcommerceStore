# Auth Boilerplate (CodeAlpha)

Reusable Express + MongoDB + JWT starter. Copy the folders into each project.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in `MONGO_URI` and `JWT_SECRET`
3. `npm run dev`

## Endpoints
| Method | Route | Auth | Body |
|---|---|---|---|
| GET | /api/health | no | — |
| POST | /api/auth/register | no | name, email, password |
| POST | /api/auth/login | no | email, password |
| GET | /api/auth/me | Bearer token | — |
