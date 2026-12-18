# SEO review

1 finding is failing.

| Finding | Level | State |
| --- | --- | --- |
| Home page is blocked from search engines | low | failing |
| Page basics are set | low | passing |

## Context

The failing check matches Vitals' saved requirement: every page stays out of search results. Both the current code and published homepage include `noindex, nofollow`; robots.txt also blocks crawling. Leaving this unchanged preserves that requirement. Fixing it would mean changing your search-visibility policy, not repairing an accidental defect.

The HTTP and page-basics checks are current. The metadata-basics scanner has no completed result, so this is a partial SEO review, not a complete assessment. This review does not establish Google indexing, rankings, or traffic.

No app changes have been made and no finding has been marked fixed.
