// Copy used by the site-wide layout: the skip link, the header and the footer.
//
// The footer strings are locked: they must match reference/01 section 5.8
// word for word. The two accessibility labels (skip link and wordmark link)
// are not in reference/01; the owner approved them for Brief 4 on
// 17 November 2026.
//
// Left out under D1 until its route exists: the footer's "Privacy" link
// (Brief 9). It is restored in the pull request that ships the route. The
// header's "Discuss your website" and the footer's "Contact" links were
// restored with /contact in Brief 7.
export const layoutCopy = {
  skipLink: "Skip to content",
  wordmarkLink: "Mendglass home",
  contactCta: "Discuss your website",
  footer: {
    contact: "Contact",
    location: "London, UK",
    copyright: "© Mendglass 2026",
  },
} as const;
