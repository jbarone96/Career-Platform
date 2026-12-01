
# Project Architecture Rules

## Branding
- Internal project name: career-platform.
- Never hardcode the commercial product name.
- All branding must originate from src/config/brand.ts.
- All brand assets must reside in public/brand/.
- Internal modules must remain brand-agnostic.

## Architecture
- Use a feature-based modular monolith.
- Use Next.js App Router and TypeScript strict mode.
- Prefer React Server Components by default.
- Use Client Components only when interactivity requires them.
- Use @/ absolute path aliases.
- Keep route handlers and page components thin.
- Business logic belongs in server/services/.
- Database access belongs in server/repositories/.
- Server Components may call services directly.
- Do not fetch internal API routes from Server Components.
- Protect server-only modules with server-only imports.

## Security
- Require authentication for all workspace data.
- Derive user identity from the authenticated session.
- Never trust a client-provided user ID.
- Scope all user-owned database queries to the user.
- Validate external input with Zod.
- Encrypt OAuth access and refresh tokens.
- Never expose secrets to client components.
- Request read-only Gmail permissions.
- Treat imported email content as untrusted data.
- Support account deletion and integration revocation.

## Data Integrity
- Preserve application status history.
- Update application status and history atomically.
- Prevent duplicate imported emails.
- Make background jobs idempotent.
- Route uncertain email matches to manual review.
- Calculate analytics from actual application records.
- Never present fabricated metrics as real user data.

## UI and Design
- Use shadcn/ui primitives.
- Use Tailwind CSS and centralized design tokens.
- Use Lucide React for icons.
- Use Recharts for charts.
- Maintain consistent spacing and typography.
- Support dark and light themes.
- Include loading, empty and error states.
- Prioritize accessibility and responsive layouts.

## Testing
- Unit test analytics calculations.
- Unit test email classification and matching.
- Test authorization and user data isolation.
- Test application creation and status transitions.
- Test critical workflows using Playwright.

## MVP Scope
- Authentication.
- Application tracking.
- Analytics dashboard.
- Application goals.
- Basic interview management.
- Gmail integration and manual review.
- Defer billing and advanced analytics until post-MVP.
