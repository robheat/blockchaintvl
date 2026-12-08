import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * next/link with prefetching off unless a caller asks for it.
 *
 * Next prefetches every link that scrolls into view, and for a cached page it
 * downloads the whole page: scrolling /chains pulled down a few hundred chain
 * pages (~8MB for the first 56), and each prefetch of a stale page can make
 * Vercel rebuild it. Crawlers that render pages with every link "in view" do
 * the same. Navigation still works without it; the page loads on click.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
