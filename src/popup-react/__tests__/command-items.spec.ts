import { Copy, Pin, Search } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { OPEN_STATS_CONFIG, SEARCH_ITEM_TYPE } from "~/constants";
import type { ActionItem, SearchCollections } from "~/popup-react/types";
import {
  buildCommandItems,
  createActionSearchIndex,
  createPageIndexLookup,
  detectQueryIntent,
  executeCommand,
  parseCommandQuery,
  toNavigableUrl,
} from "~/popup-react/command-items";

const githubHistory: SearchItem = {
  faviconUrl: "https://github.com/favicon.ico",
  folderName: "",
  lastVisitTime: 20,
  searchTerm: "GitHub https://github.com",
  title: "GitHub",
  type: SEARCH_ITEM_TYPE.HISTORY,
  url: "https://github.com",
};

const notionBookmark: SearchItem = {
  bookmarkId: "bookmark-notion",
  faviconUrl: "https://notion.so/favicon.ico",
  folderName: "Work",
  searchTerm: "Notion https://notion.so Work",
  title: "Notion",
  type: SEARCH_ITEM_TYPE.BOOKMARK,
  url: "https://notion.so",
};

const pinboardHistory: SearchItem = {
  faviconUrl: "https://pinboard.in/favicon.ico",
  folderName: "",
  lastVisitTime: 10,
  searchTerm: "Pinboard https://pinboard.in",
  title: "Pinboard",
  type: SEARCH_ITEM_TYPE.HISTORY,
  url: "https://pinboard.in",
};

const collections: SearchCollections = {
  bookmarks: [notionBookmark],
  histories: [githubHistory, pinboardHistory],
  tabs: [
    {
      faviconUrl: "https://github.com/favicon.ico",
      folderName: "",
      lastVisitTime: 30,
      searchTerm: "GitHub Pull Requests https://github.com/pulls",
      tabId: 123,
      title: "GitHub Pull Requests",
      type: SEARCH_ITEM_TYPE.TAB,
      url: "https://github.com/pulls",
    },
  ],
};

const actionItems: ActionItem[] = [
  {
    description: "Copy the current page URL",
    icon: Copy,
    id: "copy-url",
    keywords: "copy url link address",
    run: vi.fn(() => Promise.resolve()),
    title: "Copy URL",
  },
  {
    description: "Copy the current page as Markdown",
    icon: Copy,
    id: "copy-markdown-link",
    keywords: "copy markdown md link",
    run: vi.fn(() => Promise.resolve()),
    title: "Copy Markdown Link",
  },
  {
    description: "Pin the current tab",
    icon: Pin,
    id: "pin-tab",
    keywords: "pin unpin tab",
    run: vi.fn(() => Promise.resolve()),
    title: "Pin Tab",
  },
];

function build(query: string, favoriteActionIds: string[] = []) {
  return buildCommandItems({
    actionItems,
    collections,
    favoriteActionIds,
    favoriteLookup: new Set(),
    openStatsLookup: new Map(),
    query,
    recentContext: {
      activeHostname: null,
      recentHostnames: new Set<string>(),
    },
    searchEngine: {
      favIconUrl: "search.svg",
      name: "Browser",
    },
  });
}

describe("parseCommandQuery", () => {
  it("keeps action prefix as intent while removing it from the searchable query", () => {
    expect(parseCommandQuery("> copy")).toEqual({
      actionForced: true,
      rawQuery: "> copy",
      searchQuery: "copy",
      target: "all",
    });
  });

  it("keeps existing page prefixes", () => {
    expect(parseCommandQuery("/t github")).toMatchObject({
      actionForced: false,
      searchQuery: "github",
      target: "tabs",
    });
  });
});

describe("detectQueryIntent", () => {
  it("detects action intent from standalone action tokens", () => {
    expect(detectQueryIntent(parseCommandQuery("copy"))).toBe("action");
    expect(detectQueryIntent(parseCommandQuery("md"))).toBe("action");
  });

  it("does not treat action-looking substrings as action intent", () => {
    expect(detectQueryIntent(parseCommandQuery("copycat"))).toBe("mixed");
    expect(detectQueryIntent(parseCommandQuery("pinboard"))).toBe("mixed");
  });
});

describe("buildCommandItems", () => {
  function history(title: string, url: string, lastVisitTime = 10): SearchItem {
    return { ...githubHistory, lastVisitTime, searchTerm: `${title} ${url}`, title, url };
  }

  function pageSearchInput(pages = collections, onBuild?: (duration: number) => void) {
    return {
      actionItems: [],
      collections: pages,
      favoriteLookup: new Set<string>(),
      getPageIndex: createPageIndexLookup(pages, onBuild),
      searchEngine: { favIconUrl: "", name: "Browser" },
    };
  }

  it("keeps the best match's rank and the matching tab's identity for a shared URL", () => {
    const url = "https://example.com/chika";
    const exact = history("Chika", url);
    const other = history("Chikamichi", "https://example.com/other");
    const tab = { ...history("Project", url), tabId: 7, type: SEARCH_ITEM_TYPE.TAB };
    const input = pageSearchInput({ bookmarks: [], histories: [exact, other], tabs: [tab] });
    const search = (title: string) =>
      buildCommandItems({
        ...input,
        favoriteLookup: new Set([`${url}::${title}`]),
        query: "Chika",
      }).filter((item) => item.kind === "page");

    expect(search(exact.title)).toMatchObject([
      {
        badge: "Tab",
        learningQuery: "chika",
        searchResult: { isFavorite: false, tabId: 7, title: tab.title, url },
      },
      { title: other.title },
    ]);
    expect(search(tab.title)[0]).toMatchObject({ searchResult: { isFavorite: true } });
  });

  it("prefers a bookmark on a tie but keeps a better title match from history", () => {
    const url = "https://example.com/";
    const saved = {
      ...history("Chika Docs", url),
      bookmarkId: "1",
      type: SEARCH_ITEM_TYPE.BOOKMARK,
    };
    const tab = { ...history("Project", url), tabId: 7, type: SEARCH_ITEM_TYPE.TAB };
    const search = (title: string) => {
      const input = pageSearchInput({
        bookmarks: [saved],
        histories: [history(title, url)],
        tabs: [tab],
      });
      return buildCommandItems({ ...input, query: "chika" }).filter((item) => item.kind === "page");
    };

    expect(search("Chika Docs")).toMatchObject([
      { badge: "Bookmark", searchResult: { bookmarkId: "1" } },
    ]);
    expect(search("Chika")).toMatchObject([{ badge: "History", title: "Chika" }]);
  });

  it("keeps distinct query strings and fragments and only groups unscoped matches", () => {
    const urls = [
      "https://example.com/?q=1",
      "https://example.com/?q=2",
      "https://example.com/?q=2#top",
    ];
    const bookmarks = [...urls, urls[0]].map((url, index) => ({
      ...history("Chika", url),
      bookmarkId: String(index),
      type: SEARCH_ITEM_TYPE.BOOKMARK,
    }));
    const input = pageSearchInput({ bookmarks, histories: [], tabs: [] });
    const results = buildCommandItems({ ...input, query: "chika" });
    expect(
      results.filter((item) => item.kind === "page").map((item) => item.searchResult.url),
    ).toEqual(urls);
    expect(buildCommandItems({ ...input, query: "/b chika" })).toHaveLength(4);
  });

  it("prefers the site root for a host prefix but the repository for its name", () => {
    const home = history("Home", "https://www.github.com/");
    const issue = history("GitHub Issues", "https://github.com/owner/repo/issues/123", 40);
    const repo = history("Chikamichi", "https://github.com/kawamataryo/chikamichi", 30);
    const input = pageSearchInput({ bookmarks: [], histories: [issue, repo, home], tabs: [] });

    expect(buildCommandItems({ ...input, query: "GiT" })[0]).toMatchObject({
      searchResult: { url: home.url },
    });
    expect(buildCommandItems({ ...input, query: "chika" })[0]).toMatchObject({
      searchResult: { url: repo.url },
    });
    expect(buildCommandItems({ ...input, query: "github issues" })[0]).toMatchObject({
      searchResult: { url: issue.url },
    });
  });

  it("keeps an exact page title ahead of a host-only prefix", () => {
    const home = history("Home", "https://chikamichi.dev/");
    const repo = history("Chika", "https://github.com/org/chika");
    const input = pageSearchInput({ bookmarks: [], histories: [home, repo], tabs: [] });
    expect(buildCommandItems({ ...input, query: "chika" })[0]).toMatchObject({
      searchResult: { url: repo.url },
    });
  });

  it("uses depth only for domain matches and title length only after recency", () => {
    const home = history("Chikamichi", "https://github.com/", 10);
    const repo = history("ChikamichiDocs", "https://github.com/org/repo", 20);
    const input = pageSearchInput({ bookmarks: [], histories: [repo, home], tabs: [] });
    expect(buildCommandItems({ ...input, query: "chika" })[0]).toMatchObject({
      searchResult: { url: repo.url },
    });
    const tied = pageSearchInput({
      bookmarks: [],
      histories: [repo, { ...home, lastVisitTime: 20 }],
      tabs: [],
    });
    expect(buildCommandItems({ ...tied, query: "chika" })[0]).toMatchObject({
      searchResult: { url: home.url },
    });
  });

  it("reranks cached results only for the repeated, recent, unscoped query", () => {
    const home = history("GitHub", "https://github.com/");
    const repo = history("Chikamichi", "https://github.com/kawamataryo/chikamichi");
    const input = pageSearchInput({ bookmarks: [], histories: [home, repo], tabs: [] });
    const now = Date.now();
    const first = (query: string, count: number, age = 0) => {
      const stats = {
        lastOpenedAt: now,
        openCount: 2,
        queryStats: [{ count, lastOpenedAt: now - age, query: "git" }],
      };
      return buildCommandItems({
        ...input,
        openStatsLookup: new Map([[repo.url, stats]]),
        query,
      })[0].title;
    };

    expect(first("git", 1)).toBe("GitHub");
    expect(first("git", 2)).toBe("Chikamichi");
    expect(first(" GiT ", 2)).toBe("Chikamichi");
    expect(first("gith", 2)).toBe("GitHub");
    expect(first("/h git", 2)).toBe("GitHub");
    expect(first("git", 2, OPEN_STATS_CONFIG.queryWindowMs / 2)).toBe("GitHub");
    expect(first("git", 100, OPEN_STATS_CONFIG.queryWindowMs)).toBe("GitHub");
    expect(first("git", 1)).toBe("GitHub");
  });

  it("builds each page index on first use and reuses it when actions change", () => {
    const onBuild = vi.fn();
    const input = pageSearchInput(collections, onBuild);
    const search = (query: string, actions: ActionItem[] = []) =>
      buildCommandItems({
        ...input,
        actionIndex: createActionSearchIndex(actions),
        actionItems: actions,
        query,
      });

    expect(search("")).toEqual([]);
    expect(search("/h")[0]).toMatchObject({ title: "GitHub" });
    expect(onBuild).not.toHaveBeenCalled();

    expect(search("github")[0]).toMatchObject({ title: "GitHub" });
    expect(search("copy", actionItems)[0]).toMatchObject({ title: "Copy URL" });
    expect(search("github", actionItems)[0]).toMatchObject({ title: "GitHub" });
    expect(onBuild).toHaveBeenCalledTimes(1);

    expect(search("/h github").map((item) => item.title)).toEqual(["GitHub"]);
    expect(search("/t github").map((item) => item.title)).toEqual(["GitHub Pull Requests"]);
    expect(search("/b notion").map((item) => item.title)).toEqual(["Notion"]);
    expect(search("/h pinboard").map((item) => item.title)).toEqual(["Pinboard"]);
    expect(onBuild).toHaveBeenCalledTimes(4);
  });

  it("reuses page matches on backspace and applies the latest favorites", () => {
    const input = pageSearchInput();
    const search = vi.spyOn(input.getPageIndex("histories"), "search");
    const query = "/h github";
    expect(buildCommandItems({ ...input, query })[0]).toMatchObject({
      searchResult: { isFavorite: false, title: "GitHub" },
    });
    buildCommandItems({ ...input, query: "/h githubx" });

    const favoriteLookup = new Set(["https://github.com::GitHub"]);
    expect(buildCommandItems({ ...input, favoriteLookup, query })[0]).toMatchObject({
      ranking: { reasons: expect.arrayContaining(["favorite"]) },
      searchResult: { isFavorite: true, title: "GitHub" },
    });
    expect(search.mock.calls.map(([term]) => term)).toEqual(["github", "githubx"]);
  });

  it("uses the exact parsed query for page matches", () => {
    const input = pageSearchInput();
    const search = vi.spyOn(input.getPageIndex("all"), "search");
    for (const query of ["github", " github ", "GitHub"]) {
      buildCommandItems({ ...input, query });
    }
    expect(search.mock.calls.map(([term]) => term)).toEqual(["github", "GitHub"]);
  });

  it("evicts the least recently used query after eight distinct searches", () => {
    const input = pageSearchInput();
    const search = vi.spyOn(input.getPageIndex("all"), "search");
    const queries = ["gi", "git", "gith", "githu", "github", "no", "not", "noti"];
    for (const query of [...queries, "gi", "notio", "gi", "git"]) {
      buildCommandItems({ ...input, query });
    }
    expect(search.mock.calls.map(([term]) => term)).toEqual([...queries, "notio", "git"]);
  });

  it("isolates page matches across targets and replacement indexes", () => {
    const input = pageSearchInput();
    const updated = pageSearchInput({ ...collections, histories: [] });
    expect(buildCommandItems({ ...input, query: "/h github" })).toMatchObject([
      { title: "GitHub" },
    ]);
    expect(buildCommandItems({ ...input, query: "/t github" })).toMatchObject([
      { title: "GitHub Pull Requests" },
    ]);
    expect(buildCommandItems({ ...updated, query: "/h github" })).toEqual([]);
  });

  it("shows the stored favorite across sources in prefix lists", () => {
    const items = buildCommandItems({
      actionItems,
      collections,
      favoriteLookup: new Set(["https://github.com::GitHub"]),
      query: "/h",
      searchEngine: { favIconUrl: "", name: "Browser" },
    });
    expect(items[0]).toMatchObject({ searchResult: { isFavorite: true, title: "GitHub" } });
    expect(items[1]).toMatchObject({ searchResult: { isFavorite: false, title: "Pinboard" } });
  });

  it("ranks page items above actions for navigation-like queries", () => {
    const items = build("github");
    expect(items[0]).toMatchObject({ kind: "page" });
  });

  it("ranks action items above pages for action-like queries", () => {
    const items = build("copy");
    expect(items[0]).toMatchObject({ kind: "action", title: "Copy URL" });
  });

  it("matches action aliases such as md", () => {
    const items = build("md");
    expect(items[0]).toMatchObject({ kind: "action", title: "Copy Markdown Link" });
  });

  it("does not boost action items for action-looking page titles", () => {
    const items = build("pinboard");
    expect(items[0]).toMatchObject({ kind: "page", title: "Pinboard" });
  });

  it("forces action ranking with the action prefix", () => {
    const items = build("> pin");
    expect(items[0]).toMatchObject({ kind: "action", title: "Pin Tab" });
  });

  it("shows favorite actions in the initial results", () => {
    const items = build("", ["copy-markdown-link"]);
    expect(items[0]).toMatchObject({
      isFavorite: true,
      kind: "action",
      title: "Copy Markdown Link",
    });
  });

  it("keeps favorite actions above remaining actions in forced action mode", () => {
    const items = build(">", ["pin-tab"]);
    expect(items[0]).toMatchObject({
      isFavorite: true,
      kind: "action",
      title: "Pin Tab",
    });
    expect(items[1]).toMatchObject({
      isFavorite: false,
      kind: "action",
      title: "Copy URL",
    });
  });

  it("keeps existing tab prefix filtering", () => {
    const items = build("/t github");
    expect(items.every((item) => item.kind !== "page" || item.source === "tab")).toBe(true);
    expect(items[0]).toMatchObject({ kind: "page", source: "tab" });
  });

  it("adds browser search above weak page matches and below strong page matches", () => {
    expect(build("unknown-query")[0]).toMatchObject({ kind: "browser-search" });

    const githubItems = build("github");
    const browserSearchIndex = githubItems.findIndex((item) => item.kind === "browser-search");
    const firstPageIndex = githubItems.findIndex((item) => item.kind === "page");
    expect(firstPageIndex).toBeGreaterThanOrEqual(0);
    expect(browserSearchIndex).toBeGreaterThan(firstPageIndex);
  });

  it("shows address-bar style open item for bare domains", () => {
    expect(build("dev.nstock.com")[0]).toMatchObject({
      kind: "browser-search",
      navigationUrl: "https://dev.nstock.com/",
      subtitle: "Address bar",
      title: 'Open "dev.nstock.com"',
    });
  });
});

describe("toNavigableUrl", () => {
  it("normalizes bare domains to https urls", () => {
    expect(toNavigableUrl("dev.nstock.com")).toBe("https://dev.nstock.com/");
  });

  it("keeps full urls as-is", () => {
    expect(toNavigableUrl("http://localhost:3000/foo")).toBe("http://localhost:3000/foo");
  });

  it("does not treat spaced text as a url", () => {
    expect(toNavigableUrl("dev.nstock.com docs")).toBeNull();
  });
});

describe("executeCommand", () => {
  it("routes command execution by kind", async () => {
    const openResult = vi.fn(() => Promise.resolve());
    const browserSearch = vi.fn(() => Promise.resolve());
    const action = {
      description: "Search",
      icon: Search,
      id: "search",
      keywords: "search",
      run: vi.fn(() => Promise.resolve()),
      title: "Search",
    };

    await executeCommand(
      {
        action,
        badge: "Action",
        icon: Search,
        id: "action:search",
        isFavorite: false,
        kind: "action",
        ranking: {
          baseScore: 0,
          finalScore: 0,
          reasons: [],
        },
        subtitle: "Search",
        title: "Search",
      },
      { browserSearch, inNewTab: false, openResult },
    );

    expect(action.run).toHaveBeenCalledTimes(1);
  });
});
