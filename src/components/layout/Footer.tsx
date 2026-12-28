import { SiteLink } from "@/components/ui/SiteLink";
import { layoutCopy } from "@/content/layout";

// Site footer (reference/01 section 5.8). The Privacy link is left out under
// D1 until Brief 9 ships that route. The middle dot is the visual separator
// from the approved string; screen readers skip it.
export function Footer() {
  const { contact, location, copyright } = layoutCopy.footer;

  return (
    <footer className="border-t border-neutral-light">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-5 py-8 text-body-sm text-neutral-dark md:px-8">
        <SiteLink
          href="/contact"
          className="inline-flex min-h-11 items-center underline"
        >
          {contact}
        </SiteLink>
        <span aria-hidden="true">·</span>
        <p>{location}</p>
        <span aria-hidden="true">·</span>
        <p>{copyright}</p>
      </div>
    </footer>
  );
}
