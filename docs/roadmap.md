# Roadmap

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

| Phase | Outcome | Depends on |
| --- | --- | --- |
| 1. Audit | [audit.md](audit.md) | |
| 2. Spec | [product-spec.md](product-spec.md), permission matrix | 1 |
| 3. Foundation | Organizations, per-church roles, invitations, audit log, tenant RLS, `OrgContext` API dependency, existing data moved into a first church | 2 |
| 4. Onboarding | Register a church, setup checklist, branding | 3 |
| 5. Member app | All member screens under `/c/{slug}`, church switcher, directory | 3 |
| 6. Live | Waiting room, chat, hand raise, participant controls, end session, broadcast mode | 5 |
| 7. Learning | Bible text provider, notes, bookmarks, quiz library and formats | 5 |
| 8. Media | Uploads, series, speakers, publishing, visibility | 5 |
| 9. Church admin | Overview, groups, campuses, reports, settings, audit view | 4 |
| 10. Platform admin | Churches, users, plans, integration health | 9 |
| 11. Commercial | Plans, limits, Paystack and Stripe adapters, webhooks | 10 |
| 12. Verify | Integration and E2E tests, security review | all |
| 13. Operate | Deployment config, monitoring, backups, runbooks | 12 |
| Public site | Landing, features, pricing, legal | 3 |

The public website is built after the foundation, because it links to registration.
