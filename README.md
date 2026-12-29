# Nuvora

A bilingual B2B marketplace platform built with a modern full-stack TypeScript architecture.

Nuvora brings together customers, suppliers, and administrators in one marketplace experience. The project focuses on role-based workflows, tender management, real-time communication, and AI-assisted interactions.

> **Portfolio project:** This repository is public so that employers and reviewers can explore the implementation and engineering decisions. It is not an open-source project and is not licensed for reuse.

## Overview

Nuvora is designed around three main areas:

- **Customer experience** — browse the marketplace and participate in purchasing and tender workflows.
- **Supplier experience** — manage supplier-side activity and respond to business opportunities.
- **Administration** — manage platform operations through role-aware administrative interfaces.

The application supports both Persian (RTL) and English (LTR), with localization and layout direction handled throughout the frontend.

## Key Engineering Highlights

- Bilingual Persian/English interface with RTL/LTR support.
- Role-based access control for customer, supplier, and administrator areas.
- Multi-step tender workflows and related management screens.
- Real-time ticket/chat communication using WebSockets.
- AI-assisted, streamed UI interactions.
- Server-rendered and statically generated frontend routes where appropriate.
- Client-side data fetching and state management for interactive workflows.
- Authentication flows built around secure, opaque server-side sessions.
- Form validation and structured API integration.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| Styling & UI | Tailwind CSS, shadcn/ui-style components, Lucide |
| Localization | next-intl, Persian RTL and English LTR |
| Data & State | TanStack Query, Zustand |
| Forms & Validation | React Hook Form, Zod |
| Backend | NestJS, Node.js, TypeScript |
| Database & ORM | PostgreSQL, Prisma |
| Real-time | WebSockets |
| AI UI | Vercel AI SDK |
| Email | Resend |

## Repository Structure

The project is organized as a monorepo:

- `store/frontend` — Next.js frontend application.
- `store/backend` — NestJS backend application.

Each application has its own dependencies, configuration, and environment variables.

## Architecture Notes

The frontend communicates with the backend through API endpoints. Authentication is session-based, with the server responsible for validating sessions and enforcing access rules. Data access and business logic are handled by the backend, while the frontend focuses on localized user experiences and interactive workflows.

The application uses PostgreSQL for persistent data and Prisma as its database access layer. WebSockets support real-time communication, while AI-assisted interactions are presented through streamed UI updates.

## Running Locally

The repository contains separate frontend and backend applications. To run the project locally:

1. Install a supported Node.js version.
2. Install dependencies in each application directory.
3. Configure the environment variables required by the frontend and backend.
4. Configure a PostgreSQL database and apply the project's Prisma migrations.
5. Start the backend and frontend using the scripts defined in their respective `package.json` files.

Environment variable names and values should be taken from the relevant example/configuration files. Never commit real credentials, API keys, database URLs, session secrets, or production data.

## Security

- Do not commit `.env` files or real secrets.
- Use local development credentials and a separate development database.
- Do not use real customer, supplier, or production data in local environments.
- Report suspected security issues privately rather than publishing sensitive details in a public issue.

## Project Status

Nuvora is an actively developed portfolio project. The repository is provided for technical review and demonstration of the implementation.

## License

The original source code in this repository is proprietary and all rights are reserved by the copyright holder. Public availability does not make the project open source. See [LICENSE](./LICENSE) for the applicable terms.

Third-party packages, tools, and assets remain subject to their respective licenses and terms.
