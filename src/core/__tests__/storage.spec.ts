import { beforeEach, describe, expect, it, vi } from "vitest";
import { OPEN_STATS_CONFIG } from "~/constants";
import { getOpenStats, recordOpenedUrl } from "../storage";

const local = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@plasmohq/storage", () => ({
  Storage: class {
    get = local.get.bind(local);
    set = local.set.bind(local);
  },
}));

const url = "https://github.com/org/repo";
const now = Date.UTC(2026, 11, 19);
const key = OPEN_STATS_CONFIG.storageKey;

describe("local open stats", () => {
  beforeEach(() => local.clear());

  it("keeps existing URL stats and counts normalized selections separately", async () => {
    local.set(key, JSON.stringify([{ lastOpenedAt: now - 1, openCount: 4, url }]));
    await recordOpenedUrl(url, now, " GiT ");
    await recordOpenedUrl(url, now + 1, "g2");
    await recordOpenedUrl(url, now + 2, "git");
    await recordOpenedUrl(url, now + 3);
    expect(await getOpenStats(now + 3)).toEqual([
      {
        lastOpenedAt: now + 3,
        openCount: 8,
        queryStats: [
          { count: 2, lastOpenedAt: now + 2, query: "git" },
          { count: 1, lastOpenedAt: now + 1, query: "g2" },
        ],
        url,
      },
    ]);
  });

  it.each([
    " ",
    "a",
    "123",
    "1a23456789012",
    "ab cd",
    "git.io",
    "a@b",
    "日本",
    "/h git",
    "/t git",
    "/b git",
    "> git",
  ])("does not learn %j", async (query) => {
    await recordOpenedUrl(url, now, query);
    expect(await getOpenStats(now)).toEqual([{ lastOpenedAt: now, openCount: 1, url }]);
  });

  it("bounds the most recent queries and prunes expired entries on the next write", async () => {
    const queryStats = Array.from({ length: OPEN_STATS_CONFIG.queryLimit }, (_, i) => ({
      count: 1,
      lastOpenedAt: now - i,
      query: `g${i}`,
    }));
    local.set(key, [{ lastOpenedAt: now, openCount: queryStats.length, queryStats, url }]);
    await recordOpenedUrl(url, now + 1, "latest");
    const [record] = await getOpenStats(now + 1);
    expect(record.queryStats).toHaveLength(OPEN_STATS_CONFIG.queryLimit);
    expect(record.queryStats?.map((entry) => entry.query)).not.toContain(queryStats.at(-1)?.query);
    const later = now + OPEN_STATS_CONFIG.queryWindowMs + 1;
    await recordOpenedUrl("https://example.org/", later, "example");
    expect(local.get(key)).toEqual([
      expect.objectContaining({ url: "https://example.org/" }),
      {
        lastOpenedAt: now + 1,
        openCount: OPEN_STATS_CONFIG.queryLimit + 1,
        url,
      },
    ]);
    await recordOpenedUrl(url, later, "g1");
    expect((await getOpenStats(later))[0].queryStats).toEqual([
      { count: 1, lastOpenedAt: later, query: "g1" },
    ]);
  });

  it("drops malformed query stats without losing valid URL data", async () => {
    const valid = { count: 1, lastOpenedAt: now, query: "git" };
    const record = { lastOpenedAt: now, openCount: 3, url };
    local.set(key, [
      {
        ...record,
        queryStats: [
          null,
          {},
          { ...valid, query: "not allowed" },
          { ...valid, count: -2 },
          { ...valid, lastOpenedAt: now + 1 },
          valid,
        ],
      },
    ]);
    expect(await getOpenStats(now)).toEqual([{ ...record, queryStats: [valid] }]);
    local.set(key, [{ ...record, queryStats: "invalid" }]);
    expect(await getOpenStats(now)).toEqual([record]);
  });
});
