import Link from "next/link";
import type { ComponentProps } from "react";

type SiteLinkProps = Omit<ComponentProps<typeof Link>, "prefetch">;

/**
 * The link to use between pages of this site. It never prefetches (fetches
 * the page before a click). In Next.js 16.5.3, a prefetch that fails can leave
 * the next page blank. Without one, a failed request becomes a normal page
 * load. See docs/decisions/006-static-export.md.
 */
export function SiteLink(props: SiteLinkProps) {
  return <Link {...props} prefetch={false} />;
}
