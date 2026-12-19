import type { FuseResult } from "fuse.js";
import { OPEN_STATS_CONFIG, SEARCH_RANKING_CONFIG } from "~/constants";
import type { OpenStatsRecord } from "~/core/storage";
import { getMatchedRegExp } from "./getMatchedRegExp";

type RecentContextBoost = {
  activeHostname: string | null;
  recentHostnames: Set<string>;
};

type OpenStats = Omit<OpenStatsRecord, "url">;
export type OpenStatsLookup = Map<string, OpenStats>;

type SortAndFormatSearchResultOptions = {
  favoriteLookup: Set<string>;
  learningQuery?: string;
  now?: number;
  openStatsLookup?: OpenStatsLookup;
  query?: string;
  recentContext?: RecentContextBoost;
};

function parseUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function getMatchBoostScore(
  result: FuseResult<SearchItem>,
  prefix: string,
  recentContext: RecentContextBoost,
) {
  const titleBoost =
    prefix && result.item.title?.toLowerCase() === prefix
      ? SEARCH_RANKING_CONFIG.exactTitleBoost
      : 0;
  const url = parseUrl(result.item.url);
  if (!url) {
    return titleBoost;
  }

  const hostname = url.hostname.replace(/^www\./u, "");
  const recentBoost = recentContext.recentHostnames.has(hostname)
    ? SEARCH_RANKING_CONFIG.recentHostnameBoost
    : 0;
  if (!prefix || !hostname.startsWith(prefix)) {
    return recentBoost + titleBoost;
  }

  const { max, scoreFraction, shallowPathMax } = SEARCH_RANKING_CONFIG.hostnamePrefixBoost;
  const depth = url.pathname.split("/").filter(Boolean).length;
  const hostBoost =
    Math.min(max, (result.score ?? 0) * scoreFraction) + shallowPathMax / (depth + 1);
  return recentBoost + Math.max(titleBoost, hostBoost);
}

function getOpenStatsBoostScore(stats: OpenStats | undefined, now: number, learningQuery?: string) {
  if (!stats) {
    return 0;
  }

  const frequencyBoost = Math.min(
    Math.log2(stats.openCount + 1) * SEARCH_RANKING_CONFIG.openStatsBoost.frequencyMultiplier,
    SEARCH_RANKING_CONFIG.openStatsBoost.frequencyMax,
  );
  const age = Math.max(0, now - stats.lastOpenedAt);
  const recencyBoost =
    Math.max(0, 1 - age / SEARCH_RANKING_CONFIG.openStatsBoost.recencyWindowMs) *
    SEARCH_RANKING_CONFIG.openStatsBoost.recencyMax;

  const urlBoost = Math.min(
    SEARCH_RANKING_CONFIG.openStatsBoost.maxTotal,
    frequencyBoost + recencyBoost,
  );
  const match = learningQuery && stats.queryStats?.find((entry) => entry.query === learningQuery);
  if (!match || match.count < 2) {
    return urlBoost;
  }

  const { max, perSelection } = SEARCH_RANKING_CONFIG.queryBoost;
  const queryAge = Math.max(0, now - match.lastOpenedAt);
  const decay = Math.max(0, 1 - queryAge / OPEN_STATS_CONFIG.queryWindowMs);
  return urlBoost + Math.min(max, match.count * perSelection) * decay;
}

export function sortSearchResult(searchResult: SearchResult[]) {
  const roundingFunc = (num: number) => Math.round(num * SEARCH_RANKING_CONFIG.scoreRoundingFactor);

  // Group by score
  const mapKeys: number[] = [];
  const searchResultGroupByScore = searchResult.reduce(
    (acc, cur, _i) => {
      const score = roundingFunc(cur.score!);
      if (acc[score]) {
        acc[score].push(cur);
      } else {
        acc[score] = [cur];
        mapKeys.push(score);
      }
      return acc;
    },
    {} as Record<number, SearchResult[]>,
  );

  // Sort by last visit time of each score
  return mapKeys
    .sort((a, b) => a - b)
    .map((key) =>
      searchResultGroupByScore[key].sort((a, b) => {
        // Bookmarks and tabs don't have lastVisitTime
        // Display bookmarks and tabs in priority order
        const aTime = a.lastVisitTime || Infinity;
        const bTime = b.lastVisitTime || Infinity;

        if (aTime === bTime) {
          return (a.title?.length ?? 0) - (b.title?.length ?? 0);
        }
        return bTime > aTime ? 1 : -1;
      }),
    )
    .flat();
}

export function sortAndFormatSearchResult(
  searchResult: FuseResult<SearchItem>[],
  {
    favoriteLookup,
    learningQuery,
    now = Date.now(),
    openStatsLookup = new Map(),
    query = "",
    recentContext = {
      activeHostname: null,
      recentHostnames: new Set<string>(),
    },
  }: SortAndFormatSearchResultOptions,
) {
  const prefix = query.toLowerCase().replace(/^www\./u, "");
  return sortSearchResult(
    searchResult.map((result) => ({
      ...result.item,
      isFavorite: favoriteLookup.has(`${result.item.url}::${result.item.title}`),
      matchedWord: getMatchedRegExp(
        result!.matches![0].value!,
        result!.matches![0].indices as [number, number][],
      ),
      score:
        (result.score ?? 0) -
        getMatchBoostScore(result, prefix, recentContext) -
        getOpenStatsBoostScore(openStatsLookup.get(result.item.url), now, learningQuery),
    })),
  );
}
