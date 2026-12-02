
career-platform/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
│
├── public/
│   ├── brand/
│   │   ├── logo.svg
│   │   ├── logo-dark.svg
│   │   ├── logo-light.svg
│   │   ├── icon.svg
│   │   └── wordmark.svg
│   ├── images/
│   │   ├── illustrations/
│   │   └── placeholders/
│   └── favicon.ico
│
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
│
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── features/
│   │   │   │   └── page.tsx
│   │   │   ├── pricing/
│   │   │   │   └── page.tsx
│   │   │   ├── privacy/
│   │   │   │   └── page.tsx
│   │   │   └── terms/
│   │   │       └── page.tsx
│   │   │
│   │   ├── (auth)/
│   │   │   ├── layout.tsx
│   │   │   ├── login/
│   │   │   │   └── page.tsx
│   │   │   ├── register/
│   │   │   │   └── page.tsx
│   │   │   └── onboarding/
│   │   │       └── page.tsx
│   │   │
│   │   ├── (workspace)/
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── loading.tsx
│   │   │   │   └── error.tsx
│   │   │   ├── applications/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── loading.tsx
│   │   │   │   ├── new/
│   │   │   │   │   └── page.tsx
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx
│   │   │   │       └── edit/
│   │   │   │           └── page.tsx
│   │   │   ├── analytics/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── conversion/
│   │   │   │   │   └── page.tsx
│   │   │   │   ├── compensation/
│   │   │   │   │   └── page.tsx
│   │   │   │   ├── sources/
│   │   │   │   │   └── page.tsx
│   │   │   │   └── trends/
│   │   │   │       └── page.tsx
│   │   │   ├── interviews/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── calendar/
│   │   │   │   │   └── page.tsx
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx
│   │   │   ├── companies/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx
│   │   │   ├── contacts/
│   │   │   │   └── page.tsx
│   │   │   ├── inbox/
│   │   │   │   ├── page.tsx
│   │   │   │   └── review/
│   │   │   │       └── page.tsx
│   │   │   ├── goals/
│   │   │   │   └── page.tsx
│   │   │   ├── reports/
│   │   │   │   └── page.tsx
│   │   │   └── settings/
│   │   │       ├── layout.tsx
│   │   │       ├── page.tsx
│   │   │       ├── profile/
│   │   │       │   └── page.tsx
│   │   │       ├── preferences/
│   │   │       │   └── page.tsx
│   │   │       ├── integrations/
│   │   │       │   └── page.tsx
│   │   │       ├── notifications/
│   │   │       │   └── page.tsx
│   │   │       ├── billing/
│   │   │       │   └── page.tsx
│   │   │       └── security/
│   │   │           └── page.tsx
│   │   │
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   └── [...nextauth]/
│   │   │   │       └── route.ts
│   │   │   ├── applications/
│   │   │   │   ├── route.ts
│   │   │   │   ├── bulk/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── import/
│   │   │   │   │   └── route.ts
│   │   │   │   └── [id]/
│   │   │   │       ├── route.ts
│   │   │   │       ├── status/
│   │   │   │       │   └── route.ts
│   │   │   │       └── history/
│   │   │   │           └── route.ts
│   │   │   ├── analytics/
│   │   │   │   ├── overview/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── conversion/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── activity/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── compensation/
│   │   │   │   │   └── route.ts
│   │   │   │   └── trends/
│   │   │   │       └── route.ts
│   │   │   ├── interviews/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/
│   │   │   │       └── route.ts
│   │   │   ├── companies/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/
│   │   │   │       └── route.ts
│   │   │   ├── contacts/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/
│   │   │   │       └── route.ts
│   │   │   ├── integrations/
│   │   │   │   └── gmail/
│   │   │   │       ├── connect/
│   │   │   │       │   └── route.ts
│   │   │   │       ├── callback/
│   │   │   │       │   └── route.ts
│   │   │   │       ├── disconnect/
│   │   │   │       │   └── route.ts
│   │   │   │       ├── sync/
│   │   │   │       │   └── route.ts
│   │   │   │       └── status/
│   │   │   │           └── route.ts
│   │   │   ├── inbox/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/
│   │   │   │       ├── approve/
│   │   │   │       │   └── route.ts
│   │   │   │       └── reject/
│   │   │   │           └── route.ts
│   │   │   ├── goals/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/
│   │   │   │       └── route.ts
│   │   │   ├── reports/
│   │   │   │   ├── route.ts
│   │   │   │   └── export/
│   │   │   │       └── route.ts
│   │   │   ├── user/
│   │   │   │   ├── profile/
│   │   │   │   │   └── route.ts
│   │   │   │   ├── preferences/
│   │   │   │   │   └── route.ts
│   │   │   │   └── delete/
│   │   │   │       └── route.ts
│   │   │   ├── billing/
│   │   │   │   ├── checkout/
│   │   │   │   │   └── route.ts
│   │   │   │   └── portal/
│   │   │   │       └── route.ts
│   │   │   ├── webhooks/
│   │   │   │   ├── stripe/
│   │   │   │   │   └── route.ts
│   │   │   │   └── gmail/
│   │   │   │       └── route.ts
│   │   │   ├── inngest/
│   │   │   │   └── route.ts
│   │   │   └── health/
│   │   │       └── route.ts
│   │   │
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   ├── global-error.tsx
│   │   ├── not-found.tsx
│   │   ├── robots.ts
│   │   ├── sitemap.ts
│   │   └── opengraph-image.tsx
│   │
│   ├── components/
│   │   ├── ui/
│   │   │   ├── accordion.tsx
│   │   │   ├── alert.tsx
│   │   │   ├── alert-dialog.tsx
│   │   │   ├── avatar.tsx
│   │   │   ├── badge.tsx
│   │   │   ├── button.tsx
│   │   │   ├── calendar.tsx
│   │   │   ├── card.tsx
│   │   │   ├── chart.tsx
│   │   │   ├── checkbox.tsx
│   │   │   ├── command.tsx
│   │   │   ├── dialog.tsx
│   │   │   ├── dropdown-menu.tsx
│   │   │   ├── form.tsx
│   │   │   ├── input.tsx
│   │   │   ├── label.tsx
│   │   │   ├── popover.tsx
│   │   │   ├── progress.tsx
│   │   │   ├── scroll-area.tsx
│   │   │   ├── select.tsx
│   │   │   ├── separator.tsx
│   │   │   ├── sheet.tsx
│   │   │   ├── sidebar.tsx
│   │   │   ├── skeleton.tsx
│   │   │   ├── sonner.tsx
│   │   │   ├── switch.tsx
│   │   │   ├── table.tsx
│   │   │   ├── tabs.tsx
│   │   │   ├── textarea.tsx
│   │   │   └── tooltip.tsx
│   │   │
│   │   ├── layout/
│   │   │   ├── app-shell.tsx
│   │   │   ├── app-sidebar.tsx
│   │   │   ├── app-header.tsx
│   │   │   ├── mobile-navigation.tsx
│   │   │   ├── breadcrumbs.tsx
│   │   │   ├── user-menu.tsx
│   │   │   ├── command-palette.tsx
│   │   │   └── page-container.tsx
│   │   │
│   │   ├── brand/
│   │   │   ├── logo.tsx
│   │   │   ├── wordmark.tsx
│   │   │   └── brand-icon.tsx
│   │   │
│   │   ├── shared/
│   │   │   ├── page-header.tsx
│   │   │   ├── empty-state.tsx
│   │   │   ├── error-state.tsx
│   │   │   ├── loading-state.tsx
│   │   │   ├── confirm-dialog.tsx
│   │   │   ├── date-range-picker.tsx
│   │   │   ├── search-input.tsx
│   │   │   ├── status-badge.tsx
│   │   │   ├── company-avatar.tsx
│   │   │   └── theme-toggle.tsx
│   │   │
│   │   └── data-table/
│   │       ├── data-table.tsx
│   │       ├── data-table-pagination.tsx
│   │       ├── data-table-toolbar.tsx
│   │       ├── data-table-column-header.tsx
│   │       ├── data-table-faceted-filter.tsx
│   │       └── data-table-view-options.tsx
│   │
│   ├── features/
│   │   ├── dashboard/
│   │   │   ├── components/
│   │   │   │   ├── dashboard-overview.tsx
│   │   │   │   ├── dashboard-header.tsx
│   │   │   │   ├── kpi-grid.tsx
│   │   │   │   ├── kpi-card.tsx
│   │   │   │   ├── application-activity-chart.tsx
│   │   │   │   ├── application-status-chart.tsx
│   │   │   │   ├── conversion-funnel.tsx
│   │   │   │   ├── salary-distribution-chart.tsx
│   │   │   │   ├── top-roles-chart.tsx
│   │   │   │   ├── recent-applications.tsx
│   │   │   │   ├── upcoming-interviews.tsx
│   │   │   │   ├── goal-progress.tsx
│   │   │   │   └── dashboard-skeleton.tsx
│   │   │   ├── hooks/
│   │   │   │   └── use-dashboard.ts
│   │   │   ├── dashboard.types.ts
│   │   │   └── dashboard.utils.ts
│   │   │
│   │   ├── applications/
│   │   │   ├── components/
│   │   │   │   ├── application-table.tsx
│   │   │   │   ├── application-columns.tsx
│   │   │   │   ├── application-form.tsx
│   │   │   │   ├── application-detail.tsx
│   │   │   │   ├── application-card.tsx
│   │   │   │   ├── application-filters.tsx
│   │   │   │   ├── application-kanban.tsx
│   │   │   │   ├── application-timeline.tsx
│   │   │   │   ├── application-notes.tsx
│   │   │   │   ├── application-status-select.tsx
│   │   │   │   ├── application-actions.tsx
│   │   │   │   ├── quick-add-dialog.tsx
│   │   │   │   ├── bulk-actions.tsx
│   │   │   │   └── import-dialog.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── use-applications.ts
│   │   │   │   ├── use-application.ts
│   │   │   │   └── use-application-filters.ts
│   │   │   ├── application.types.ts
│   │   │   ├── application.schema.ts
│   │   │   ├── application.constants.ts
│   │   │   └── application.utils.ts
│   │   │
│   │   ├── analytics/
│   │   │   ├── components/
│   │   │   │   ├── analytics-overview.tsx
│   │   │   │   ├── analytics-filters.tsx
│   │   │   │   ├── response-rate-chart.tsx
│   │   │   │   ├── interview-rate-chart.tsx
│   │   │   │   ├── offer-rate-chart.tsx
│   │   │   │   ├── rejection-rate-chart.tsx
│   │   │   │   ├── application-velocity-chart.tsx
│   │   │   │   ├── time-to-response-chart.tsx
│   │   │   │   ├── source-performance-chart.tsx
│   │   │   │   ├── compensation-chart.tsx
│   │   │   │   ├── role-performance-chart.tsx
│   │   │   │   ├── cohort-analysis-chart.tsx
│   │   │   │   ├── weekly-comparison.tsx
│   │   │   │   ├── activity-heatmap.tsx
│   │   │   │   └── analytics-insights.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── use-analytics.ts
│   │   │   │   └── use-analytics-filters.ts
│   │   │   ├── analytics.types.ts
│   │   │   ├── analytics.constants.ts
│   │   │   └── analytics.utils.ts
│   │   │
│   │   ├── interviews/
│   │   │   ├── components/
│   │   │   │   ├── interview-list.tsx
│   │   │   │   ├── interview-card.tsx
│   │   │   │   ├── interview-form.tsx
│   │   │   │   ├── interview-detail.tsx
│   │   │   │   ├── interview-calendar.tsx
│   │   │   │   ├── interview-timeline.tsx
│   │   │   │   ├── interview-preparation.tsx
│   │   │   │   └── interview-feedback.tsx
│   │   │   ├── hooks/
│   │   │   │   └── use-interviews.ts
│   │   │   ├── interview.types.ts
│   │   │   └── interview.schema.ts
│   │   │
│   │   ├── companies/
│   │   │   ├── components/
│   │   │   │   ├── company-list.tsx
│   │   │   │   ├── company-card.tsx
│   │   │   │   ├── company-detail.tsx
│   │   │   │   └── company-form.tsx
│   │   │   ├── hooks/
│   │   │   │   └── use-companies.ts
│   │   │   ├── company.types.ts
│   │   │   └── company.schema.ts
│   │   │
│   │   ├── contacts/
│   │   │   ├── components/
│   │   │   │   ├── contact-list.tsx
│   │   │   │   ├── contact-card.tsx
│   │   │   │   └── contact-form.tsx
│   │   │   ├── hooks/
│   │   │   │   └── use-contacts.ts
│   │   │   ├── contact.types.ts
│   │   │   └── contact.schema.ts
│   │   │
│   │   ├── inbox/
│   │   │   ├── components/
│   │   │   │   ├── inbox-list.tsx
│   │   │   │   ├── inbox-message.tsx
│   │   │   │   ├── email-review-card.tsx
│   │   │   │   ├── email-review-queue.tsx
│   │   │   │   ├── classification-badge.tsx
│   │   │   │   ├── confidence-indicator.tsx
│   │   │   │   └── sync-status.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── use-inbox.ts
│   │   │   │   └── use-email-sync.ts
│   │   │   └── inbox.types.ts
│   │   │
│   │   ├── goals/
│   │   │   ├── components/
│   │   │   │   ├── goal-card.tsx
│   │   │   │   ├── goal-form.tsx
│   │   │   │   ├── goal-list.tsx
│   │   │   │   ├── daily-target.tsx
│   │   │   │   ├── weekly-target.tsx
│   │   │   │   └── goal-streak.tsx
│   │   │   ├── hooks/
│   │   │   │   └── use-goals.ts
│   │   │   ├── goal.types.ts
│   │   │   └── goal.schema.ts
│   │   │
│   │   ├── reports/
│   │   │   ├── components/
│   │   │   │   ├── report-builder.tsx
│   │   │   │   ├── report-preview.tsx
│   │   │   │   ├── weekly-report.tsx
│   │   │   │   └── export-dialog.tsx
│   │   │   └── report.types.ts
│   │   │
│   │   ├── settings/
│   │   │   ├── components/
│   │   │   │   ├── profile-form.tsx
│   │   │   │   ├── preferences-form.tsx
│   │   │   │   ├── notification-settings.tsx
│   │   │   │   ├── gmail-integration-card.tsx
│   │   │   │   ├── billing-settings.tsx
│   │   │   │   └── security-settings.tsx
│   │   │   └── settings.schema.ts
│   │   │
│   │   └── onboarding/
│   │       ├── components/
│   │       │   ├── onboarding-wizard.tsx
│   │       │   ├── career-preferences.tsx
│   │       │   ├── compensation-target.tsx
│   │       │   ├── application-target.tsx
│   │       │   └── connect-email.tsx
│   │       └── onboarding.schema.ts
│   │
│   ├── server/
│   │   ├── auth/
│   │   │   ├── session.ts
│   │   │   ├── permissions.ts
│   │   │   └── require-user.ts
│   │   │
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   └── transaction.ts
│   │   │
│   │   ├── repositories/
│   │   │   ├── application.repository.ts
│   │   │   ├── analytics.repository.ts
│   │   │   ├── interview.repository.ts
│   │   │   ├── company.repository.ts
│   │   │   ├── contact.repository.ts
│   │   │   ├── email.repository.ts
│   │   │   ├── integration.repository.ts
│   │   │   ├── goal.repository.ts
│   │   │   ├── report.repository.ts
│   │   │   └── user.repository.ts
│   │   │
│   │   ├── services/
│   │   │   ├── application.service.ts
│   │   │   ├── dashboard.service.ts
│   │   │   ├── analytics.service.ts
│   │   │   ├── interview.service.ts
│   │   │   ├── company.service.ts
│   │   │   ├── contact.service.ts
│   │   │   ├── goal.service.ts
│   │   │   ├── report.service.ts
│   │   │   ├── notification.service.ts
│   │   │   ├── billing.service.ts
│   │   │   └── user.service.ts
│   │   │
│   │   ├── integrations/
│   │   │   ├── gmail/
│   │   │   │   ├── gmail.client.ts
│   │   │   │   ├── gmail.auth.ts
│   │   │   │   ├── gmail.sync.ts
│   │   │   │   ├── gmail.parser.ts
│   │   │   │   ├── gmail.watch.ts
│   │   │   │   ├── gmail.constants.ts
│   │   │   │   └── gmail.types.ts
│   │   │   └── stripe/
│   │   │       ├── stripe.client.ts
│   │   │       ├── stripe.checkout.ts
│   │   │       └── stripe.webhooks.ts
│   │   │
│   │   ├── email/
│   │   │   ├── classification/
│   │   │   │   ├── classifier.ts
│   │   │   │   ├── rules.ts
│   │   │   │   ├── patterns.ts
│   │   │   │   ├── confidence.ts
│   │   │   │   └── classification.types.ts
│   │   │   ├── extraction/
│   │   │   │   ├── company.extractor.ts
│   │   │   │   ├── role.extractor.ts
│   │   │   │   ├── salary.extractor.ts
│   │   │   │   └── interview.extractor.ts
│   │   │   ├── matching/
│   │   │   │   ├── application.matcher.ts
│   │   │   │   ├── company.matcher.ts
│   │   │   │   └── matching.utils.ts
│   │   │   ├── processing/
│   │   │   │   ├── email.processor.ts
│   │   │   │   ├── deduplication.ts
│   │   │   │   └── review-queue.ts
│   │   │   └── templates/
│   │   │       ├── welcome.tsx
│   │   │       ├── weekly-summary.tsx
│   │   │       └── interview-reminder.tsx
│   │   │
│   │   ├── analytics/
│   │   │   ├── metrics/
│   │   │   │   ├── application.metrics.ts
│   │   │   │   ├── conversion.metrics.ts
│   │   │   │   ├── response.metrics.ts
│   │   │   │   ├── compensation.metrics.ts
│   │   │   │   ├── interview.metrics.ts
│   │   │   │   ├── source.metrics.ts
│   │   │   │   └── goal.metrics.ts
│   │   │   ├── aggregations/
│   │   │   │   ├── daily.ts
│   │   │   │   ├── weekly.ts
│   │   │   │   ├── monthly.ts
│   │   │   │   └── cohort.ts
│   │   │   ├── insights/
│   │   │   │   ├── performance.insights.ts
│   │   │   │   └── trend.insights.ts
│   │   │   └── analytics.engine.ts
│   │   │
│   │   ├── jobs/
│   │   │   ├── client.ts
│   │   │   ├── events.ts
│   │   │   └── functions/
│   │   │       ├── sync-gmail.ts
│   │   │       ├── process-email.ts
│   │   │       ├── refresh-analytics.ts
│   │   │       ├── weekly-summary.ts
│   │   │       ├── interview-reminders.ts
│   │   │       └── renew-gmail-watch.ts
│   │   │
│   │   └── security/
│   │       ├── encryption.ts
│   │       ├── rate-limit.ts
│   │       ├── oauth-state.ts
│   │       ├── audit-log.ts
│   │       └── sanitize.ts
│   │
│   ├── config/
│   │   ├── brand.ts
│   │   ├── site.ts
│   │   ├── navigation.ts
│   │   ├── features.ts
│   │   ├── plans.ts
│   │   ├── charts.ts
│   │   └── env.ts
│   │
│   ├── constants/
│   │   ├── application-status.ts
│   │   ├── application-source.ts
│   │   ├── employment-type.ts
│   │   ├── work-location.ts
│   │   ├── interview-stage.ts
│   │   ├── email-classification.ts
│   │   └── currencies.ts
│   │
│   ├── hooks/
│   │   ├── use-debounce.ts
│   │   ├── use-media-query.ts
│   │   ├── use-local-storage.ts
│   │   ├── use-pagination.ts
│   │   └── use-date-range.ts
│   │
│   ├── lib/
│   │   ├── utils.ts
│   │   ├── api-client.ts
│   │   ├── api-response.ts
│   │   ├── query-client.ts
│   │   ├── query-keys.ts
│   │   ├── dates.ts
│   │   ├── currency.ts
│   │   ├── formatting.ts
│   │   ├── csv.ts
│   │   ├── errors.ts
│   │   └── logger.ts
│   │
│   ├── providers/
│   │   ├── app-provider.tsx
│   │   ├── theme-provider.tsx
│   │   ├── query-provider.tsx
│   │   └── session-provider.tsx
│   │
│   ├── styles/
│   │   ├── tokens.css
│   │   ├── themes.css
│   │   ├── charts.css
│   │   └── animations.css
│   │
│   ├── types/
│   │   ├── api.types.ts
│   │   ├── pagination.types.ts
│   │   ├── filters.types.ts
│   │   ├── chart.types.ts
│   │   └── next-auth.d.ts
│   │
│   ├── auth.ts
│   ├── proxy.ts
│   ├── instrumentation.ts
│   └── instrumentation-client.ts
│
├── tests/
│   ├── unit/
│   │   ├── analytics/
│   │   │   ├── conversion.test.ts
│   │   │   ├── compensation.test.ts
│   │   │   └── response-rate.test.ts
│   │   ├── email/
│   │   │   ├── classifier.test.ts
│   │   │   ├── matcher.test.ts
│   │   │   └── parser.test.ts
│   │   └── utils/
│   ├── integration/
│   │   ├── applications.test.ts
│   │   ├── analytics.test.ts
│   │   ├── gmail.test.ts
│   │   └── authorization.test.ts
│   ├── e2e/
│   │   ├── authentication.spec.ts
│   │   ├── onboarding.spec.ts
│   │   ├── dashboard.spec.ts
│   │   ├── applications.spec.ts
│   │   └── email-review.spec.ts
│   ├── fixtures/
│   │   ├── applications.ts
│   │   ├── emails.ts
│   │   └── users.ts
│   └── setup.ts
│
├── scripts/
│   ├── seed-demo-data.ts
│   ├── reset-database.ts
│   └── generate-test-data.ts
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   ├── AUTHENTICATION.md
│   ├── GMAIL_INTEGRATION.md
│   ├── EMAIL_CLASSIFICATION.md
│   ├── ANALYTICS.md
│   ├── DESIGN_SYSTEM.md
│   ├── SECURITY.md
│   ├── DEPLOYMENT.md
│   ├── ROADMAP.md
│   └── BRANDING.md
│
├── .env.example
├── .env.local
├── .gitignore
├── .editorconfig
├── .prettierrc
├── .prettierignore
├── components.json
├── eslint.config.mjs
├── next.config.ts
├── next-env.d.ts
├── prisma.config.ts
├── postcss.config.mjs
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── sentry.server.config.ts
├── sentry.edge.config.ts
├── package.json
├── package-lock.json
├── vercel.json
├── AGENTS.md
└── README.md
