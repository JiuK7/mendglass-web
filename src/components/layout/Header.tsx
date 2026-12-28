import { ButtonLink } from "@/components/ui/Button";
import { SiteLink } from "@/components/ui/SiteLink";
import { layoutCopy } from "@/content/layout";

// Site header: the wordmark, linking home, and the "Discuss your website"
// link to /contact (Brief 7). No other navigation and no MobileMenu (Brief 4).
export function Header() {
  return (
    <header>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-5 py-4 md:px-8">
        <SiteLink
          href="/"
          className="inline-flex min-h-11 items-center rounded-sm"
        >
          {/*
           * A plain <img>, not next/image: the wordmark is a small SVG that
           * needs no resizing, and next/image is a client component, which
           * would add browser JavaScript to every page. Carbon on this light
           * header (Brand System section 2). Slightly smaller on the
           * narrowest phones, so the link beside it stays on one line.
           */}
          {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
          <img
            src="/brand/mendglass-wordmark-carbon.svg"
            alt={layoutCopy.wordmarkLink}
            width={300}
            height={73}
            className="h-7 w-auto max-[374px]:h-6 md:h-8"
          />
        </SiteLink>
        <ButtonLink href="/contact">{layoutCopy.contactCta}</ButtonLink>
      </div>
    </header>
  );
}
