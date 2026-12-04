# W. Robinson & Son: what the owner can do to lift the site

> Start with `docs/OWNER-CONFIRMATIONS.md`: a one-page sheet of the facts that need a yes or no before launch.

Each item below is something only the owner can supply or set up. Nothing here has been guessed.

1. **A proper web address (domain).** At the moment the site is on a vercel.app address, so it does not show up for local searches. Buy a domain (for example the business name), then tell us and it is connected in minutes. Then set `siteUrl` in `site.config.json`.
2. **Google Business Profile.** Create or claim it at business.google.com. Use exactly:
   - Name: W. Robinson & Son
   - Address: 243 Plungington Road, Fulwood, Preston, PR2 3PQ
   - Phone: 07772 719624 (and 07890 647906)
   - Categories: Upholsterer, Furniture store
   - Hours: confirm (the site says Mon to Fri 08:30 to 16:30; Cylex says 09:00 to 16:30)
   - Add the website address once the domain is live.
3. **Fix the old listings.** Yell, Cylex and others show the old landline 01772 719598 and (on Yell) a founding year of 1947. Nextdoor shows the business as permanently closed. Update each to match the van.
4. **Your story.** Who runs the business, how it started, and what you are best at, in your own words. A few lines is enough.
5. **Before and after photos.** The same chair or sofa before and after, with the customer's permission.
6. **A straight-on photo of the van.** Taken level from the side, so the header logo is not slanted.
7. **Search Console.** Once the domain is live, add it at search.google.com/search-console and submit /sitemap.xml.

## Switching on the enquiry form (built, waiting for the owner)

The form, thank-you page, photo upload and privacy wording are built and tested. They stay off until these are supplied, because nothing is published without the owner's sign-off.

8. **An email address for enquiries**, and a sending address on a domain verified in Resend (needs the domain from item 1).
9. **How quickly you reply** (for example "by the next working day") and **how long you keep enquiry details** (for example 12 months).
10. Then, in `site.config.json`: set `contactForm` to `true` and fill in `email`, `responseTime`, `retention`, `legalName` and `turnstileSiteKey` (a free Cloudflare Turnstile key). Set `RESEND_API_KEY`, `ENQUIRY_TO`, `ENQUIRY_FROM` and `TURNSTILE_SECRET_KEY` in Vercel (see README). Run the live form tests in brief section 8.3 before announcing it.

## Things that would lift the site further, only the owner can supply

11. **Google reviews.** A Google Business Profile exists. Ask past customers to review it, then add the real reviews (and the average) to the site. Do not use made-up or paraphrased reviews.
12. **Before and after photos** of the same piece, with the customer's permission, and one line on what was done to each.
13. **Guarantee, home visits, free quotes, typical timescales, delivery area, payment methods.** The site says none of these because none is confirmed. Each one the owner confirms (set the matching `claims.*` flag, or tell us the wording) can be added where customers look for it.
14. **Profile links** (Google Business Profile, Facebook, Yell): add them to `sameAs` in `site.config.json` so they appear in the home page's structured data.
15. **Area pages** (for example Fulwood, Penwortham, Chorley) only once the owner confirms which areas are served, so every page says something true and different.

## Getting more from the reviews you already have (no new photos needed)

16. **Links to where your reviews live.** Paste the public Google reviews link and your Cylex listing link into `reviewLinks` in `site.config.json` (`google` and `cylex`). The site then shows "Read our Google reviews" and "Read our reviews on Cylex" under the reviews and adds both to the structured data. Leave them empty until you have checked the links open the right page.
17. **Ask every finished customer for a Google review.** See `docs/REVIEW-REQUEST.md` for wording you can text or print on a card. A visible, real count of reviews does more for trust than any wording on the site.
18. **Tell us the review count and average once it is checked on Google.** Only a rating you can show on the Google page itself should go on the site.
