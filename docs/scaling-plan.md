# Scaling plan: 5,000 to 1 million users

Written 22 December 2026.

## Summary

Emmaus can grow from 5,000 to 1 million users on the code it has today, in five stages,
if it changes how it runs live video and its database at each step. Running costs rise
from about ₦0.6 million a month at 5,000 users to about ₦62 million at 1 million. That
is roughly ₦60 to ₦120 per user per month, and the plan prices bring in three to five
times that.

- **Start (5,000 users, about 50 churches):** finish the fixes already planned, move
  live video to our own servers, and turn on backups and monitoring.
- **Grow (25,000 to 100,000 users):** run the API and background jobs on their own
  servers, add caching and a second video region closer to Nigeria, and send big
  services as a broadcast rather than a meeting.
- **Scale (250,000 to 1 million users):** split the database by church, put video
  servers in Lagos, ship phone apps, and sell to denominations.

The plan prices hold at every stage: Free, Growth ₦30,000, Church ₦80,000 and Enterprise
from about ₦250,000 a month. Live video is the main cost at every stage, so it decides when
each change happens. Figures use ₦1,500 to the dollar for planning, a little above the
official rate of about ₦1,400 in mid December 2026, to leave room for the naira to fall.

## Where Emmaus stands today

Emmaus is ready for its first churches but not yet for thousands of people at once. The
website and API run on Vercel, the database and sign-in on Supabase's free plan, live
rooms on LiveKit Cloud, and recordings on Cloudflare R2.

| Part | Runs on | What limits it at 5,000 users |
| --- | --- | --- |
| Website and API | Vercel, from the main branch | Background jobs run once a day on the free plan, so reminders and emails can be late |
| Database and sign-in | Supabase free plan | No daily backups, and the database pauses after a week with no use |
| Live rooms | LiveKit Cloud | Billed per minute and per gigabyte, the biggest cost by far |
| Recordings | Cloudflare R2 | Video recordings fill storage quickly; audio uses about a twentieth of the space |
| Email | Brevo | Daily sending limit on the free plan |
| Bible text | API.Bible (KJV) | Each passage is fetched over the internet, which slows rooms down at peak times |

The fixes merged on 22 December (pull request #14) already cut room traffic and video
use, added automatic checks on every change, and slowed floods of guests. The staff
console (pull request #15) adds support, error alerts, staff roles, staff invitations
and two-step sign-in for staff.

## Growth stages

Each stage is about four times the one before, and each one's work starts when the
current stage is about 70% full. Moving on early wastes money, and moving on late lets
rooms freeze at peak times.

| Stage | Users | Churches | People in rooms at the busiest moment | Room hours a month |
| --- | --- | --- | --- | --- |
| 1. Start | 5,000 | 50 | 1,200 | 32,000 |
| 2. Grow | 25,000 | 250 | 6,000 | 162,000 |
| 3. Expand | 100,000 | 1,000 | 24,000 | 650,000 |
| 4. Scale | 250,000 | 2,500 | 60,000 | 1.6 million |
| 5. National | 1,000,000 | 10,000 | 240,000 | 6.5 million |

These figures assume:

- an average church of 100 members on Emmaus
- 60% of members joining at least one session a week, and two 75-minute sessions a
  week each
- 40% of churches meeting at the same moment at the busiest time, such as Sunday
  evening or a Wednesday Bible study, with 60 people per room
- sessions split 40% voice, 30% live (one speaker, many listeners) and 30% video study

If churches turn out bigger or meet more often, the costs below grow in proportion.
Session attendance records will show the real numbers within the first month.

## Technical changes by stage

Each stage's work starts when users reach 70% of the current stage, so the changes are
live before they are needed.

```mermaid
flowchart TB
    s1["<b>1. Start</b> · 5,000 users, about 50 churches<br/>Own LiveKit servers, audio recordings, KJV stored in the database<br/>Supabase Pro backups, jobs every 10 minutes, a load test<br/>Staff console, error alerts, live-hour counting, plan limits"]
    s2["<b>2. Grow</b> · 25,000 users, about 250 churches<br/>API and background jobs on their own servers, with a job queue<br/>Seven video servers working as one; a bigger database machine<br/>Caching for church pages and the Bible; an on-call phone"]
    s3["<b>3. Expand</b> · 100,000 users, about 1,000 churches<br/>Big services sent as a broadcast (HLS) instead of a meeting<br/>A second video region nearer Nigeria; database read copies<br/>Recordings served through a CDN; a public status page"]
    s4["<b>4. Scale</b> · 250,000 users, about 2,500 churches<br/>Database split by church; reports moved to their own store<br/>Phone apps on Play Store and App Store, with an offline Bible<br/>Yearly outside security test; 99.9% uptime for Enterprise"]
    s5["<b>5. National</b> · 1,000,000 users, about 10,000 churches<br/>Video servers in a Lagos data centre, with Europe as backup<br/>About 270 video servers; internet traffic bought in bulk<br/>Accounts for denominations; 24-hour cover on service days"]
    s1 -- "At 3,500 users, start the stage 2 work" --> s2
    s2 -- "At 17,500 users, start the stage 3 work" --> s3
    s3 -- "At 70,000 users, start the stage 4 work" --> s4
    s4 -- "At 175,000 users, start the stage 5 work" --> s5
```

The code itself does not need rewriting at any stage: the same Next.js website, FastAPI
service and Postgres database grow by running on bigger or more machines. The only new
parts are a job queue at stage 2, a broadcast path for big services at stage 3, and
phone apps at stage 4.

## Costs and revenue

At every stage the plan prices bring in two and a half to five times what the services cost to
run, before salaries and payment fees. Live video is about 70% of the running cost
throughout.

| Stage | Live video | Database | Website and API | Recordings | Email, monitoring and backups | Total a month | Per user | Plan revenue a month |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. 5,000 users | ₦0.42M | ₦0.05M | ₦0.03M | ₦0.01M | ₦0.08M | **₦0.59M** | ₦119 | ₦1.5M |
| 2. 25,000 users | ₦1.23M | ₦0.20M | ₦0.09M | ₦0.04M | ₦0.25M | **₦1.81M** | ₦72 | ₦7.5M |
| 3. 100,000 users | ₦4.53M | ₦0.65M | ₦0.38M | ₦0.14M | ₦0.98M | **₦6.68M** | ₦67 | ₦30M |
| 4. 250,000 users | ₦11.25M | ₦1.48M | ₦0.90M | ₦0.36M | ₦1.95M | **₦15.94M** | ₦64 | ₦75M |
| 5. 1 million users | ₦44.85M | ₦6.75M | ₦3.00M | ₦1.45M | ₦6.00M | **₦62.05M** | ₦62 | ₦301M |

How these are worked out:

- **Live video:** our own LiveKit servers on rented machines (Hetzner, about $108 a
  month each), one for every 900 people in rooms at the busiest moment, with at least
  two so one can fail. Each machine includes 20 TB of traffic. Staying on LiveKit Cloud
  costs several times more: about ₦2.4M a month at stage 1 instead of ₦0.4M.
- **Recordings:** audio by default and video for one recording in five, kept for 12
  months.
- **Revenue:** half of churches on Free, 30% on Growth, 17% on Church and 3% on
  Enterprise, which comes to about ₦30,000 a church on average.
- **Not included:** salaries, office costs, payment fees (Paystack charges 1.5%, capped
  at ₦2,000 a payment), tax, and marketing.

The free plan holds 200 members, 3 leaders and 2 GB of recordings kept for 7 days. Live
hours are not limited yet. If free churches use much of the video that paying churches
pay for, add a monthly limit, such as 10 live hours.

## Pricing

The current plan prices hold from 5,000 to 1 million users, because the cost per user
falls as Emmaus grows. They are already below foreign church platforms and in line with
what Nigerian churches pay for admin tools.

| Plan | Price a month | Who it suits | Limits |
| --- | --- | --- | --- |
| Free | ₦0 | Small fellowships trying Emmaus | 200 members, 3 leaders, 2 GB of recordings kept 7 days |
| Growth | ₦30,000 | Churches of up to 500 members | 15 leaders, 25 GB of recordings |
| Church | ₦80,000 | Churches of up to 2,000 members | 100 leaders, 5 campuses, 100 GB |
| Enterprise | from ₦250,000 | Large churches, ministries and denominations | Any number of members and campuses, 500 GB |

Extra live hours could be sold later, such as ₦10,000 for 100. That is not built. Churches pay in naira through Paystack, with Stripe for churches abroad. Yearly
payment with two months free brings cash in early, which helps pay for servers ahead of
growth.

Compared with others (prices checked 22 December 2026, at about ₦1,400 to the dollar):

- **Foreign platforms:** BoxCast from about ₦153,000, Resi from about ₦139,000 and
  Faithlife Equip from about ₦139,000 a month. Their prices rise when the naira falls.
- **Nigerian admin tools:** Eklesia ₦5,000 to ₦45,000 and ONYI ₦20,000 to ₦150,000 a
  month, with no live study rooms.
- **Free tools:** Zoom Basic, YouTube and TruBible cost nothing, so the free plan has to
  be good enough to win a church first.

Raise prices only once a stage's real costs are known, and give existing churches 60
days' notice.

## Team, support and operations

The team grows from the founder and one helper at 5,000 users to about 40 people at
1 million. Everyone works from the staff console, with roles and teams set by its
owners.

| Stage | Team size | Who to add | How support works |
| --- | --- | --- | --- |
| 1. 5,000 users | 2 | One support and church onboarding person (agent) | In-app Help and support, answered within a working day |
| 2. 25,000 users | 4 to 5 | A second engineer, a second support agent, a church success lead (admin) | Support and Church success teams; error alerts to Engineering |
| 3. 100,000 users | 10 to 12 | Engineers for video and data, a billing person, sales for larger churches | Evening and weekend rota for Sunday and midweek peaks |
| 4. 250,000 users | about 20 | A security lead, a data and reporting role, regional church partners | Answer within 4 hours; a status page for outages |
| 5. 1 million users | about 40 | Account managers for denominations, a legal and compliance role | 24-hour cover on service days; agreed response times for Enterprise |

Operations to set up as Emmaus grows:

- **Stage 1:** daily database backups (Supabase Pro), error alerts (already in the
  staff console), a checklist for Sunday mornings, and a check with the Nigeria Data
  Protection Commission on whether Emmaus must register as a data controller, since the
  rules depend on how many people's data it holds.
- **Stage 2:** an on-call phone for outages, and a monthly review of costs per church.
- **Stage 3:** a written plan for data breaches, and a yearly data protection audit if
  the Commission requires one.
- **Stage 4 onwards:** an outside security test once a year, and a test restore of the
  backups every quarter.

Salaries are not in the cost table, because they depend on whom Emmaus hires and where.

## Risks

The biggest risk is a Sunday outage at a large church, because one bad morning can lose
a church for good. The others are mostly about money and dependence on outside services.

| Risk | What could happen | How to handle it |
| --- | --- | --- |
| Peak-time overload | Rooms freeze when many churches meet at once | Keep video servers 30% above the busiest moment seen; test with simulated rooms before each stage |
| Naira falls further | Server bills in dollars rise while prices are in naira | Pay servers a year ahead when the rate is good; review prices every six months; move video to Lagos at stage 5 |
| Free plan costs too much | Free churches use video that paying churches fund | Limit free members and live hours; show the upgrade when a church reaches them |
| Poor internet for members | Calls drop or lag on weak mobile data | Voice-first rooms, video quality that drops automatically on weak connections (turned on in pull request #14), and dial-in later |
| A free rival grows | TruBible or a big church app adds live study | Win on quizzes, reports, naira pricing, local support and staying reliable |
| One supplier fails or changes terms | Supabase, Vercel or LiveKit changes prices or goes down | Use standard tools (Postgres, open-source LiveKit) so each can be moved; keep tested backups |
| Data breach | Church members' details leak | Staff two-step sign-in (in pull request #15), least access by role, a breach plan and yearly security tests |
| Key-person risk | Only the founder knows how Emmaus runs | Keep the docs folder current and hire a second engineer at stage 2 |

## Decisions and next steps

Five decisions open stage 1, and all of them belong to the owner. The code changes for
stage 1 wait until the owner says to start them.

Decisions:

- [ ] Upgrade Supabase to Pro ($25 a month) for daily backups
- [ ] Upgrade Vercel to Pro ($20 a month) so reminders and emails run every 10 minutes
- [ ] Choose between our own LiveKit servers on Hetzner (cheapest) and LiveKit Cloud
      (simplest, several times the cost)
- [ ] Confirm the plan prices and the free plan limits
- [ ] Decide whether to add error tracking with Sentry (free at this size)

Building work for stage 1, once approved:

1. Set up the LiveKit servers and point Emmaus at them.
2. Make recordings audio by default, with video as a choice.
3. Store the KJV text in the database, so rooms stop waiting on API.Bible.
4. Count live hours per church and show them on the plan page and in the staff console.
5. Turn on plan limits and payments for Growth, Church and Enterprise.
6. Run a load test with 1,500 simulated people across 25 rooms.

Check progress against this plan at the end of each month, using the real figures from
attendance and the server bills.

## Sources

Rival prices were checked on 22 December 2026. Server and service costs come from the
Emmaus cost model made in December 2026.

- [Dollar to naira rate, 16 December 2026 (allAfrica)](https://allafrica.com/stories/202612160276.html)
- [BoxCast pricing](https://www.boxcast.com/pricing)
- [Church sermon hosting costs compared, with Resi prices (Pushpay)](https://pushpay.com/?p=21036)
- [Faithlife Equip review (Learn of Christ)](https://learnofchrist.com/resources/faithlife-equip)
- [Eklesia](https://eklesia.co/)
- [ONYI](https://onyi.name.ng/)
- [TruBible](https://trubible.com/)
