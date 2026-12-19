import { resolve } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { OPEN_STATS_CONFIG } from "~/constants";

test("learns the selected page across popup navigations for just that query", async () => {
  const extension = resolve("build/chrome-mv3-prod");
  const context = await chromium.launchPersistentContext("", {
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    channel: "chromium",
    headless: true,
  });

  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const popup = new URL("/popup.html", worker.url()).href;
    const home = "https://github.com/";
    const repo = "https://github.com/kawamataryo/chikamichi";
    await worker.evaluate(
      async (bookmarks) => {
        await Promise.all(bookmarks.map((item) => chrome.bookmarks.create(item)));
      },
      [
        { title: "GitHub", url: home },
        { title: "Chikamichi", url: repo },
      ],
    );

    await worker.evaluate(() =>
      chrome.storage.local.set({ "chikamichi-open-link-in-current-tab": "false" }),
    );
    await context.route("https://**", (route) =>
      route.fulfill({ body: "<title>Chikamichi</title>", contentType: "text/html" }),
    );
    const openPopup = async (query: string) => {
      const page = await context.newPage();
      await page.goto(popup);
      await page.getByTestId("search-input").fill(query);
      return page;
    };
    const readStats = () =>
      worker.evaluate(async (key) => {
        const data = await chrome.storage.local.get(key);
        const value = data[key];
        return typeof value === "string" ? JSON.parse(value) : (value ?? []);
      }, OPEN_STATS_CONFIG.storageKey);

    const first = await openPopup("GiT");
    await expect(first.getByTestId("search-result-0")).toContainText("GitHub");
    await expect(first.getByTestId("search-result-1")).toContainText(repo);
    expect(await readStats()).toEqual([]);
    const [repoPage] = await Promise.all([
      context.waitForEvent("page"),
      first.waitForEvent("close"),
      first.getByTestId("search-result-1").click(),
    ]);
    await repoPage.waitForURL(repo);
    await expect
      .poll(readStats)
      .toMatchObject([{ openCount: 1, queryStats: [{ count: 1, query: "git" }], url: repo }]);

    const second = await openPopup("git");
    await expect(second.getByTestId("search-result-0")).toContainText("GitHub");
    await expect(second.getByTestId("search-result-1")).toContainText(repo);
    await expect(second.getByTestId("search-result-type-1")).toHaveAccessibleName("tab");
    await second.getByTestId("search-input").press("ArrowDown");
    await Promise.all([
      second.waitForEvent("close"),
      second.getByTestId("search-input").press("Enter"),
    ]);
    expect(context.pages().filter((page) => page.url() === repo)).toEqual([repoPage]);
    await expect
      .poll(readStats)
      .toMatchObject([{ openCount: 2, queryStats: [{ count: 2, query: "git" }], url: repo }]);

    const third = await openPopup("gith");
    await expect(third.getByTestId("search-result-0")).toContainText("GitHub");
    await third.getByTestId("search-input").press("Backspace");
    await expect(third.getByTestId("search-result-0")).toContainText(repo);
    await expect(third.getByTestId("search-result-0")).toHaveAttribute("data-selected", "true");
    await third.getByTestId("search-input").fill("/b git");
    await expect(third.getByTestId("search-result-0")).toContainText("GitHub");
    await Promise.all([
      third.waitForEvent("close"),
      third.getByTestId("search-input").press("Enter"),
    ]);
    await expect
      .poll(readStats)
      .toEqual([
        { lastOpenedAt: expect.any(Number), openCount: 1, url: home },
        expect.objectContaining({ openCount: 2, url: repo }),
      ]);
  } finally {
    await context.close();
  }
});
