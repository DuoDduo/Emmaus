# Roadmap

**Status, 22 December 2026:** phases 1 to 11 and the public website are built and live.
Phases 12 and 13 are partly done: automatic checks run on every pull request, and the
staff console reports errors, but there are no end-to-end browser tests or load tests
yet. What comes next, from 5,000 to 1 million users, is in
[scaling-plan.md](scaling-plan.md).

Phases run in dependency order: nothing church-specific can be built until churches
exist in the database and every API call knows which church it is for.

```mermaid
flowchart TD
    p1[1. Audit] --> p2[2. Product spec]
    p2 --> p3[3. Tenancy foundation<br/>organizations, roles, RLS, OrgContext]
    p3 --> p4[4. Registration and onboarding]
    p3 --> p5[5. Member app under /c/slug]
    p4 --> p9[9. Church admin]
    p5 --> p6[6. Live experience<br/>waiting room, chat, hand raise, host controls]
    p5 --> p7[7. Bible and quizzes]
    p5 --> p8[8. Media and recordings]
    p9 --> p10[10. Platform admin]
    p10 --> p11[11. Plans, entitlements, billing]
    p6 & p7 & p8 & p11 --> p12[12. Verification and E2E]
    p12 --> p13[13. Deployment and operations]
    p3 -.-> pub[Public website: any time after 3]
```

| Phase | Outcome | Depends on | Status |
| --- | --- | --- | --- |
| 1. Audit | [audit.md](audit.md) | | Done |
| 2. Spec | [product-spec.md](product-spec.md), permission matrix | 1 | Done |
| 3. Foundation | Organizations, per-church roles, invitations, audit log, tenant RLS, `OrgContext` API dependency, existing data moved into a first church | 2 | Done |
| 4. Onboarding | Register a church, setup checklist, branding | 3 | Done |
| 5. Member app | All member screens under `/c/{slug}`, church switcher, directory | 3 | Done |
| 6. Live | Waiting room, chat, hand raise, participant controls, end session, broadcast mode | 5 | Done, except broadcast mode (stage 3 of the scaling plan) |
| 7. Learning | Bible text provider, notes, bookmarks, quiz library and formats | 5 | Done: live quiz game, ready-made quizzes and a question box; question formats beyond multiple choice not built |
| 8. Media | Uploads, series, speakers, publishing, visibility | 5 | Done |
| 9. Church admin | Overview, groups, campuses, reports, settings, audit view | 4 | Done |
| 10. Platform admin | Churches, users, plans, integration health | 9 | Done, now the staff console |
| 11. Commercial | Plans, limits, Paystack and Stripe adapters, webhooks | 10 | Built; prices and live payment tests pending |
| 12. Verify | Integration and E2E tests, security review | all | Partly: API tests and checks on every pull request; no browser or load tests yet |
| 13. Operate | Deployment config, monitoring, backups, runbooks | 12 | Partly: Vercel, jobs, error alerts; backups and monitoring in stage 1 |
| Public site | Landing, features, pricing, legal | 3 | Done |

The public website was built after the foundation, because it links to registration.
