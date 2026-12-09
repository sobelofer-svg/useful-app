# Demand test: waitlist + outreach

**Goal:** about 100 waitlist signups and 10 parent interviews before we spend much on the build.
**Rules:** neutral wording, no advice, no "owed time" language, never ask for child or school details, 18+ only, no paid ads. Morgan posts and messages from Morgan's own accounts; always say you're the person building it.

## 1. Waitlist page

Files: `landing/` (index.html, thanks.html). Hosted free on Netlify; signups are collected by Netlify Forms (free, unlimited submissions on the free plan since April 2026). No analytics.

Morgan's steps (about 10 minutes):
1. Pick a contact address for deletion requests (a new Gmail like `iepminutes.app@gmail.com` keeps your personal email private) and replace `CONTACT_EMAIL` in `landing/index.html` (or tell Claude the address).
2. Sign up at netlify.com with GitHub (free plan).
3. Add new site → Import from GitHub → `useful-app`, base directory `landing`, publish directory `landing`, no build command.
4. Site settings → rename site (e.g. `iep-minutes.netlify.app`). Enable form detection if Netlify asks.
5. Submit one test signup, check it appears under Forms → waitlist, then delete it.

## 2. Where to post (US parents)

Read each group's rules first. Most ban promotion, so post as a request for feedback and ask moderators before posting in Facebook groups.

| Community | Size (approx.) | Notes |
|---|---|---|
| r/specialed (Reddit) | 57K | Mixed parents and teachers. Ask for feedback; teachers' view is useful too. |
| r/SpecialNeedsChildren (Reddit) | 7K | Small but on-topic. |
| r/Autism_Parenting (Reddit) | 113K | Big US parent share. Check rules on surveys/self-promo; message mods first. |
| r/ADHDparenting (Reddit) | large | Many IEP/504 threads. Check rules. |
| r/dyslexia (Reddit) | 40K | Parents of kids with reading services. |
| IEP Parent Advocates (Facebook, private) | 25K | Ask admin for permission to post. |
| Special Needs Support Circle (Facebook, private) | 64K | Ask admin first. |
| IEP Support and Advocacy (Skool) | small | Community of parents and advocates. |
| Local special-needs parent Facebook groups | varies | Search "[state] special needs parents" or "[county] SEPAC". SEPACs (parent advisory councils) are very on-topic. |
| Independent IEP advocates (LinkedIn / Instagram) | n/a | Advocates see the record-keeping problem daily. Ask for a 15-min chat, not a share. |

Tips: one post per community, no cross-posting the same day, reply to every comment within a day, and never argue about schools or law.

## 3. Ready-to-paste posts

### Reddit (r/specialed, r/SpecialNeedsChildren, r/ADHDparenting, r/dyslexia)

**Title:** Parents: how do you keep track of whether IEP service minutes actually happen?

> Hi all. I'm building a small phone app and want to check if it's useful before going further.
>
> The idea: you enter the services and minutes in your child's IEP once, log sessions as you hear about them (or note ones that didn't happen), and the app shows minutes promised next to minutes logged. You can export a dated PDF summary for your next IEP meeting. Everything stays on your phone: no account, no ads, no tracking.
>
> Two questions:
> 1. How do you track this today, if at all?
> 2. Would something like this help, or is it not worth the effort?
>
> If you'd like to try it when it's ready, there's a waitlist here: [LINK]. It only asks for an email.
>
> (I'm the person building it. Not legal advice, just a record-keeping tool.)

### r/Autism_Parenting (message mods first)

**To mods:** Hi, I'm building a free-to-try record-keeping app for parents to log IEP service sessions (on-device only, no ads or tracking). Would it be OK to post once asking parents for feedback, with a waitlist link? Happy to follow any format you prefer.

### Facebook groups (send to admin first)

**To admin:**
> Hi [name], I'm building a simple app that helps parents keep their own log of IEP services (minutes promised vs. minutes logged, with a dated PDF export). Data stays on the parent's phone, no ads or tracking. Would you be OK with me posting once to ask members for feedback? I'll follow whatever rules you set.

**Post (after approval):**
> Hi everyone, with [admin]'s OK: I'm building a small app for parents who want to keep their own record of IEP services.
>
> You enter the services and minutes from the IEP once, log sessions in a few taps (or note missed ones), and see minutes promised next to minutes logged. You can export a dated PDF for meetings. No account, no ads, data stays on your phone.
>
> I'd really value your honest take: how do you track services today, and would this help? Waitlist if you're curious: [LINK]
>
> (Not legal advice, just a record-keeping tool.)

### Advocates (LinkedIn / Instagram DM / email)

> Hi [name], I'm building a simple app that lets parents keep their own log of IEP service sessions (minutes promised vs. logged, dated PDF export, data stays on the phone). You probably see how families track this today. Would you have 15 minutes for me to ask a few questions? No pitch, I'm trying to learn whether it's useful.

## 4. Interview script (10 parents, 20 minutes)

Recruit from waitlist signups who ticked "open to a call", plus comments on posts. Use a video or phone call. Take notes yourself; don't record audio unless they agree out loud.

**Opening (1 min):** "Thanks for your time. I'm building an app and want to learn how parents handle IEP services today. There are no right answers, and I won't be selling anything. Please don't share your child's name or school. Is it OK if I take notes?"

**Context (3 min)**
1. How many children have an IEP, and roughly what grade(s)?
2. Which services are in the IEP (speech, OT, resource room, etc.)?

**Current behavior (7 min)**
3. How do you know whether a service session happened?
4. Tell me about the last time you weren't sure a service was delivered. What did you do?
5. Do you keep any record today (notes app, spreadsheet, calendar, paper)? Can you describe it?
6. How often do you check? What makes you stop keeping it up?

**Value (5 min)**
7. What would you do with a list of promised vs. logged minutes?
8. Have you ever brought your own records to an IEP meeting? What happened?
9. Who else would use this (other parent, advocate, grandparent)?

**Concept and price (3 min)**
10. [Describe the app in two sentences.] What's your first reaction?
11. How often would you realistically log a session?
12. If it cost about the price of a coffee each month, would that feel fair, too much, or not worth it? (Don't name the final price; it isn't set.)

**Close (1 min)**
13. Anything I should have asked?
14. Can I contact you when there's a test version?

**What to listen for:** a specific recent story of a missed or unclear session (strong signal), an existing homemade tracker (strong signal), "I'd just ask the teacher" with no frustration (weak signal).

## 5. Scorecard (check after 3–4 weeks)

| Signal | Good | Weak |
|---|---|---|
| Waitlist signups | 100+ | under 30 |
| Signups who tick "open to a call" | 15%+ | under 5% |
| Interviewees with a recent missed-service story | 6+ of 10 | 2 or fewer |
| Interviewees already tracking on their own | 3+ of 10 | 0 |

Count signups in Netlify → Forms → waitlist.
