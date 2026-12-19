import { expect, type Page, test } from "@playwright/test";
import { LANGUAGE, POPUP_HEIGHT, POPUP_WIDTH, SEARCH_PREFIX } from "~/constants";
import { generateBookmark, generateHistory, generateTab } from "./fixtures";
import {
  getLastMockCall,
  getLastRuntimeMessage,
  getMockCalls,
  getMockStorageValue,
  setupExtensionEnvironment,
} from "./support";

async function addTwoBookmarkFavorites(page: Page) {
  const input = page.getByTestId("search-input");
  const row = page.getByTestId("search-result-0");
  const addBookmark = async (title: string) => {
    await input.fill(title);
    await expect(row).toContainText(title);
    await row.getByTestId("search-result-favorite-0").click();
  };
  await addBookmark("bookmark-item-0");
  await addBookmark("bookmark-item-1");
  await input.fill("");
}

async function getFavoriteOrder(page: Page) {
  return JSON.parse(
    (await getMockStorageValue<string>(page, "chikamichi-favorite-order")) ?? "null",
  );
}

async function pressMany(
  locator: { press: (key: string) => Promise<void> },
  key: string,
  count: number,
) {
  if (count <= 0) {
    return;
  }

  await locator.press(key);
  await pressMany(locator, key, count - 1);
}

test("shows a shared page once and switches to its tab on Enter", async ({ page }) => {
  const shared = { title: "Chikamichi", url: "https://example.org/chikamichi" };
  await setupExtensionEnvironment(page, {
    bookmarks: [generateBookmark(shared)],
    histories: [generateHistory(shared)],
    tabs: [
      generateTab({ id: 1, title: "Home", url: "https://example.org/" }),
      generateTab({ ...shared, id: 7 }),
    ],
  });
  await page.goto("/popup.html");

  const input = page.getByTestId("search-input");
  await input.fill("Chika");
  await expect(page.getByTestId(/^search-result-\d+$/u)).toHaveCount(1);
  await expect(page.getByTestId("search-result-0")).toContainText(shared.title);
  await expect(page.getByTestId("search-result-type-0")).toHaveAccessibleName("tab");
  await input.press("Enter");
  await expect
    .poll(() => getLastRuntimeMessage(page))
    .toEqual({
      body: { selection: { query: "chika" }, tabId: 7 },
      name: "change-current-tab",
    });
});

test.describe("popup", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    if (testInfo.title === "boosts previously opened results in search ranking") {
      return;
    }

    const tabs = [...Array(16)].map((_, i) =>
      generateTab({
        id: i + 1,
        lastAccessed: 1000 + i,
        title: `tab-item-${i}`,
        url: `https://tab-item.com/${i}`,
        windowId: 1,
      }),
    );

    const histories = [...Array(16)].map((_, i) =>
      generateHistory({
        lastVisitTime: 2000 + i,
        title: `history-item-${i}`,
        url: `https://history-item.com/${i}`,
      }),
    );

    await setupExtensionEnvironment(page, {
      bookmarks: [
        ...[...Array(16)].map((_, i) =>
          generateBookmark({
            title: `bookmark-item-${i}`,
            url: `https://bookmark-item.com/${i}`,
          }),
        ),
        generateBookmark({
          children: [
            generateBookmark({
              title: "folder-item",
              url: "https://folder-item.com",
            }),
            generateBookmark({
              children: [
                generateBookmark({
                  title: "nested-folder-item",
                  url: "https://nested-folder-item.com",
                }),
              ],
              title: "nested-folder",
              type: "folder",
            }),
          ],
          title: "folder",
          type: "folder",
        }),
      ],
      histories: [
        ...histories,
        generateHistory({
          lastVisitTime: 100,
          title: "Pinboard",
          url: "https://pinboard.in",
        }),
      ],
      tabs,
    });

    await page.goto("/popup.html");
    await expect(page.locator("[data-testid=search-input]")).toBeVisible();
  });

  test("searches tabs, bookmarks and histories", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");

    await input.fill("tab-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("tab-item-0");
    await expect(page.locator("[data-testid=search-result-type-0]")).toHaveAccessibleName("tab");

    await input.fill("bookmark-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");
    await expect(page.locator("[data-testid=search-result-type-0]")).toHaveAccessibleName(
      "bookmark",
    );

    await input.fill("history-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-0");
    await expect(page.locator("[data-testid=search-result-type-0]")).toHaveAccessibleName(
      "history",
    );
  });

  test("shows tabs and histories in most-recent-first order for prefix searches", async ({
    page,
  }) => {
    const input = page.locator("[data-testid=search-input]");

    await input.fill("/t");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("tab-item-15");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("tab-item-14");

    await input.fill("/h");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-15");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("history-item-14");
  });

  test("shows bookmark folder names", async ({ page }) => {
    await page.locator("[data-testid=search-input]").fill("folder-item");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("folder-item");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("folder");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("nested-folder-item");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText(
      "folder/nested-folder",
    );
  });

  test("falls back to browser search", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("unknown-item");
    await expect(page.locator("[data-testid=browser-search-btn]")).toContainText(
      'Search "unknown-item"',
    );
    await input.press("Enter");
    await expect
      .poll(() =>
        getLastMockCall<{ disposition: number; text: string }[]>(page, "chromeSearchQuery"),
      )
      .toEqual([{ disposition: 1, text: "unknown-item" }]);
  });

  test("treats bare domains like address-bar navigation", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("dev.nstock.com");
    await expect(page.locator("[data-testid=browser-search-btn]")).toContainText(
      'Open "dev.nstock.com"',
    );
    await expect(page.locator("[data-testid=browser-search-btn]")).toContainText("Address bar");

    await input.press("Enter");

    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          url: "https://dev.nstock.com/",
        },
        name: "update-current-page",
      });
    await expect.poll(() => getMockCalls(page, "chromeSearchQuery")).toHaveLength(0);
  });

  test("keeps page results above actions for navigation-like queries", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("bookmark-item-0");

    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");
    await expect(page.locator("[data-testid=search-result-type-0]")).toHaveAccessibleName(
      "bookmark",
    );
  });

  test("shows actions above pages for action-like queries in the unified list", async ({
    page,
  }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("copy");

    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Copy Markdown Link");
    await expect(page.locator("[data-testid=action-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Enter");

    await expect
      .poll(() => getLastMockCall<string[]>(page, "copy"))
      .toEqual(["[tab-item-0](https://tab-item.com/0)"]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Copied Markdown");
  });

  test("does not boost action-looking substrings above page results", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("pinboard");

    await expect(page.locator("[data-testid=search-result-0]")).toContainText("Pinboard");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("moves selection and opens pages through background messaging", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("history-item");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Control+n");
    await expect(page.locator("[data-testid=search-result-1]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("ArrowUp");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Enter");

    const runtimeSendMessage = await getMockCalls(page, "runtimeSendMessage");
    expect(runtimeSendMessage.length).toBeGreaterThan(0);
  });

  test("moves selection across duplicated tab titles and only searches current-window tabs", async ({
    page,
  }) => {
    await setupExtensionEnvironment(page, {
      bookmarks: [],
      histories: [],
      tabs: [
        generateTab({
          id: 101,
          lastAccessed: 3000,
          title: "Hatena Bookmark",
          url: "https://b.hatena.ne.jp/",
          windowId: 1,
        }),
        generateTab({
          id: 102,
          lastAccessed: 2000,
          title: "Hatena Bookmark",
          url: "https://b.hatena.ne.jp/",
          windowId: 1,
        }),
        generateTab({
          id: 201,
          lastAccessed: 1000,
          title: "Hatena Bookmark",
          url: "https://b.hatena.ne.jp/",
          windowId: 2,
        }),
      ],
    });
    await page.goto("/popup.html");

    const input = page.locator("[data-testid=search-input]");
    await input.fill("/t hatena");

    await expect(page.locator("[data-testid=search-result-type-0]")).toHaveAccessibleName("tab");
    await expect(page.locator("[data-testid=search-result-type-1]")).toHaveAccessibleName("tab");
    await expect(page.locator("[data-testid=search-result-type-2]")).toHaveCount(0);
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );

    await input.press("Control+n");
    await expect(page.locator("[data-testid=search-result-1]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: { selection: {}, tabId: 102 },
        name: "change-current-tab",
      });
  });

  test("shows opening state while selected page is being opened", async ({ page }) => {
    await page.evaluate(() => {
      const { runtime } = window.chrome;
      const mockRuntime = runtime as {
        sendMessage: (...args: unknown[]) => Promise<unknown> | unknown;
      };
      const sendMessage = mockRuntime.sendMessage.bind(runtime);
      mockRuntime.sendMessage = (...args) =>
        new Promise((resolve) => {
          window.setTimeout(() => {
            resolve(sendMessage(...args));
          }, 1000);
        });
    });

    const input = page.locator("[data-testid=search-input]");
    await input.fill("history-item");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Enter");

    await expect(page.locator("[data-testid=opening-overlay]")).toBeVisible();
    await expect(input).toBeDisabled();
    await page.waitForTimeout(250);
    await expect.poll(() => getMockCalls(page, "close")).toHaveLength(0);
    await expect.poll(() => getMockCalls(page, "close")).toHaveLength(1);
  });

  test("sends only URL stats for scoped selections", async ({ page }) => {
    const input = page.getByTestId("search-input");
    await input.fill("/h pinboard");
    await expect(page.getByTestId("search-result-0")).toContainText("Pinboard");
    await input.press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: { selection: {}, url: "https://pinboard.in" },
        name: "update-current-page",
      });
  });

  test("does not send a selection to learn in incognito", async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(window.chrome, "extension", { value: { inIncognitoContext: true } });
    });
    const input = page.getByTestId("search-input");
    await input.fill("pinboard");
    await expect(page.getByTestId("search-result-0")).toContainText("Pinboard");
    await input.press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: { url: "https://pinboard.in" },
        name: "update-current-page",
      });
  });

  test("boosts previously opened results in search ranking", async ({ page }) => {
    await setupExtensionEnvironment(page, {
      bookmarks: [],
      histories: [14, 15].map((i) =>
        generateHistory({
          lastVisitTime: 2000 + i,
          title: `shared-history-${i}`,
          url: `https://history-item.com/${i}`,
        }),
      ),
      storage: {
        "chikamichi-open-stats": JSON.stringify([
          {
            lastOpenedAt: Date.now(),
            openCount: 10,
            url: "https://history-item.com/14",
          },
        ]),
      },
      tabs: [],
    });
    await page.goto("/popup.html");
    await expect(page.locator("[data-testid=search-input]")).toBeVisible();

    const input = page.locator("[data-testid=search-input]");
    await input.fill("/h shared-history");

    await expect(page.locator("[data-testid=search-result-0]")).toContainText(
      "https://history-item.com/14",
    );
  });

  test("keeps keyboard selection stable while scrolling long results", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("/h history-item");
    await expect(page.locator("[data-testid=search-result-wrapper]")).toHaveJSProperty(
      "scrollTop",
      0,
    );

    await pressMany(input, "Control+n", 15);

    await expect(page.locator("[data-testid=search-result-15]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await expect(page.locator("[data-testid=search-result-wrapper]")).not.toHaveJSProperty(
      "scrollTop",
      0,
    );
  });

  test("resets result panel scroll when the query changes", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    const resultsWrapper = page.locator("[data-testid=search-result-wrapper]");

    await input.fill("/h history-item");
    await pressMany(input, "Control+n", 15);
    await expect(resultsWrapper).not.toHaveJSProperty("scrollTop", 0);

    await input.fill("/h history-item-0");
    await expect(resultsWrapper).toHaveJSProperty("scrollTop", 0);
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("closes the popup with escape", async ({ page }) => {
    await page.locator("[data-testid=search-input]").press("Escape");
    const closeCalls = await getMockCalls(page, "close");
    expect(closeCalls.length).toBeGreaterThan(0);
  });

  test("changes the default prefix in settings", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await expect(page.locator("[data-testid=page-setting]")).toBeVisible();
    await page.locator("[data-testid=select-prefix]").selectOption(SEARCH_PREFIX.BOOKMARK);
    await page.locator("[data-testid=search-tab-btn]").click();
    await expect(page.locator("[data-testid=page-search]")).toBeVisible();
    await expect(page.locator("[data-testid=search-input]")).toHaveValue(SEARCH_PREFIX.BOOKMARK);
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");
  });

  test("renders info and settings pages", async ({ page }) => {
    await page.locator("[data-testid=info-tab-btn]").click();
    await expect(page.locator("[data-testid=page-info]")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Help" })).toBeVisible();
    await expect(page.getByText("Search", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Navigation" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Actions" })).toBeVisible();
    await expect(page.getByText("Ctrl D")).toBeVisible();
    await expect(page.getByText("history: delete history")).toBeVisible();
    await expect(page.getByText("bookmark: remove bookmark")).toBeVisible();
    await expect(page.getByText("tab: close tab")).toBeVisible();
    await expect(page.getByText("Open Issue")).toBeVisible();
    await expect(page.getByText("Version 4.1.1")).toBeVisible();

    await page.locator("[data-testid=setting-tab-btn]").click();
    await expect(page.locator("[data-testid=page-setting]")).toBeVisible();
    await expect(page.getByText("Default Search Prefix")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Theme" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Display Language" })).toBeVisible();
    await expect(page.getByText("Open Link Action")).toBeVisible();
    await expect(page.getByText("Popup Size")).toBeVisible();
  });

  test("changes the popup size in settings", async ({ page }) => {
    await expect(page.locator("main")).toHaveCSS("width", "600px");
    await expect(page.locator("main")).toHaveCSS("height", "400px");
    await expect(page.locator("[data-testid=search-tab-btn]")).toHaveAttribute("data-size", "icon");
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=select-popup-width]").selectOption(POPUP_WIDTH.XL);
    await page.locator("[data-testid=select-popup-height]").selectOption(POPUP_HEIGHT.XL);
    await expect(page.locator("main")).toHaveCSS("width", "800px");
    await expect(page.locator("main")).toHaveCSS("height", "500px");
    await expect(page.locator("[data-testid=select-popup-width] option")).toHaveText([
      "500",
      "600",
      "700",
      "800",
    ]);
    await expect(page.locator("[data-testid=select-popup-height] option")).toHaveText([
      "350",
      "400",
      "450",
      "500",
    ]);
    await page.locator("[data-testid=select-popup-width]").selectOption(POPUP_WIDTH.MIN);
    await page.locator("[data-testid=select-popup-height]").selectOption(POPUP_HEIGHT.MIN);
    await expect(page.locator("main")).toHaveCSS("width", "500px");
    await expect(page.locator("main")).toHaveCSS("height", "350px");
    await expect(page.locator("[data-testid=page-setting]")).toBeVisible();
    await expect(page.locator("[data-testid=select-popup-width]")).toBeVisible();
    await expect(page.locator("[data-testid=select-popup-height]")).toBeVisible();
    await expect(page.locator("[data-testid=open-link-in-current-tab]")).toContainText(
      "Current tab",
    );
    await expect(page.locator("[data-testid=open-link-in-new-tab]")).toContainText("New tab");
    await expect
      .poll(() =>
        page
          .locator("[data-testid=select-popup-width]")
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      )
      .toBe(true);
    await page.locator("[data-testid=search-tab-btn]").click();
    await expect(page.locator("[data-testid=search-input]")).toBeVisible();
    await page.locator("[data-testid=search-input]").fill("tab-item");
    await expect(page.locator("[data-testid=search-result-favorite-0]")).toHaveAttribute(
      "data-size",
      "compact",
    );
    await page.locator("[data-testid=search-result-favorite-0]").click();
    await expect(page.locator("[data-testid=action-feedback]")).toBeVisible();
    await expect(page.locator("[data-testid=action-feedback]")).toHaveAttribute(
      "data-layout",
      "overlay",
    );
    await expect(page.locator("[data-testid=search-result-wrapper]")).toHaveAttribute(
      "data-scrollable",
      "true",
    );
    await expect
      .poll(() =>
        page
          .locator("[data-testid=search-result-wrapper]")
          .evaluate((element) => element.clientHeight),
      )
      .toBeGreaterThan(0);
    await expect(getMockStorageValue<string>(page, "chikamichi-popup-width")).resolves.toBe(
      JSON.stringify(POPUP_WIDTH.MIN),
    );
    await expect(getMockStorageValue<string>(page, "chikamichi-popup-height")).resolves.toBe(
      JSON.stringify(POPUP_HEIGHT.MIN),
    );
  });

  test("changes the display language in settings", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=language-ja]").click();
    await expect(page.getByText("現在タブで開く")).toBeVisible();
    await expect(page.locator("[data-testid=select-prefix]")).toContainText(
      "/b : ブックマーク検索",
    );
    await page.locator("[data-testid=info-tab-btn]").click();
    await expect(page.getByText("検索対象")).toBeVisible();
    await expect(getMockStorageValue<string>(page, "chikamichi-language")).resolves.toBe(
      JSON.stringify(LANGUAGE.JA),
    );
  });

  test("updates open link behavior in settings", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=open-link-in-new-tab]").click();
    await page.locator("[data-testid=search-tab-btn]").click();
    await page.locator("[data-testid=search-input]").fill("/h history-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-0");
    await page.locator("[data-testid=search-input]").press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          selection: {},
          url: "https://history-item.com/0",
        },
        name: "open-new-tab-page",
      });
  });

  test("uses open link setting for bare-domain navigation", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=open-link-in-new-tab]").click();
    await page.locator("[data-testid=search-tab-btn]").click();
    await page.locator("[data-testid=search-input]").fill("dev.nstock.com");
    await page.locator("[data-testid=search-input]").press("Enter");

    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          url: "https://dev.nstock.com/",
        },
        name: "open-new-tab-page",
      });
  });

  test("uses open link setting for browser search", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=open-link-in-new-tab]").click();
    await page.locator("[data-testid=search-tab-btn]").click();
    await page.locator("[data-testid=search-input]").fill("unknown-item");
    await page.locator("[data-testid=search-input]").press("Enter");

    await expect
      .poll(() =>
        getLastMockCall<{ disposition: number; text: string }[]>(page, "chromeSearchQuery"),
      )
      .toEqual([{ disposition: 2, text: "unknown-item" }]);
  });

  test("toggles favorites and copies current url", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("bookmark-item-0");
    await page.locator("[data-testid=search-result-favorite-0]").click();
    await input.fill("");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");

    await input.fill("/h history-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-0");
    await input.press("Control+c");
    await expect
      .poll(() => getLastMockCall<string[]>(page, "copy"))
      .toEqual(["https://history-item.com/0"]);
  });

  test("toggling history favorites keeps the stored order and page index stable", async ({
    page,
  }) => {
    const builds = await page.evaluateHandle(() => {
      const counts = { builds: 0 };
      window.addEventListener("chikamichi:performance", (event) => {
        if (event instanceof CustomEvent && event.detail.name === "build-search-indexes") {
          counts.builds += 1;
        }
      });
      return counts;
    });
    const input = page.getByTestId("search-input");
    const row = page.getByTestId("search-result-0");
    const favorite = page.getByTestId("search-result-favorite-0");

    await input.fill("history-item-0");
    await expect(row).toContainText("history-item-0");
    const initial = await builds.jsonValue();
    expect(initial.builds).toBeGreaterThan(0);

    const toggleHistoryFavorite = async () => {
      await favorite.click();
      await expect
        .poll(() => getFavoriteOrder(page))
        .toEqual(["page:history::history-item-0:https://history-item.com/0"]);
      await input.fill("");
      await expect(row).toContainText("history-item-0");
      await favorite.click();
      await expect(row).toHaveCount(0);
      await expect.poll(() => getFavoriteOrder(page)).toEqual([]);
      await input.fill("history-item-0");
      await expect(row).toContainText("history-item-0");
    };

    await toggleHistoryFavorite();
    await toggleHistoryFavorite();
    expect(await builds.jsonValue()).toEqual(initial);
  });

  test("shows the shared feedback pill when favoriting with the keyboard shortcut", async ({
    page,
  }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("bookmark-item-0");
    await input.press("Control+f");

    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Pinned");

    await input.press("Control+f");
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Unpinned");
  });

  test("deletes the selected history with the keyboard shortcut", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("/h history-item");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-15");

    await input.press("Control+d");
    await expect
      .poll(() => getLastMockCall(page, "historyDeleteUrl"))
      .toEqual([{ url: "https://history-item.com/15" }]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Deleted history");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-14");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("selects the previous result when deleting the last history", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("/h history-item");
    await pressMany(input, "Control+n", 15);
    await expect(page.locator("[data-testid=search-result-15]")).toContainText("history-item-0");

    await input.press("Control+d");
    await expect(page.locator("[data-testid=search-result-14]")).toContainText("history-item-1");
    await expect(page.locator("[data-testid=search-result-14]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("removes the selected bookmark with the keyboard shortcut", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("bookmark-item");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");

    await input.press("Control+d");
    await expect.poll(() => getLastMockCall(page, "bookmarksRemove")).toEqual([expect.any(String)]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Removed bookmark");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-1");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("closes the selected tab with the keyboard shortcut", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("/t tab-item");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("tab-item-15");

    await input.press("Control+d");
    await expect.poll(() => getLastMockCall(page, "tabsRemove")).toEqual([16]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Closed tab");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("tab-item-14");
    await expect(page.locator("[data-testid=search-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
  });

  test("keeps the selected item anchored when toggling favorite", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("bookmark-item");
    await input.press("Control+n");
    await input.press("Control+n");
    const row = page.getByText("bookmark-item-2").locator("..").locator("..");
    await expect(row).toHaveAttribute("data-selected", "true");
    await page.locator("[data-testid=search-result-favorite-2]").click();
    await expect(row).toHaveAttribute("data-selected", "true");
  });

  test("does not move a search result when toggling favorite", async ({ page }) => {
    await page.locator("[data-testid=search-input]").fill("bookmark-item");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("bookmark-item-1");
    await page.locator("[data-testid=search-result-favorite-1]").click();
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("bookmark-item-1");
  });

  test("reorders favorites by drag and drop", async ({ page }) => {
    await addTwoBookmarkFavorites(page);

    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("bookmark-item-1");

    await page.locator("[data-testid=search-result-0]").hover();
    await page
      .locator("[data-testid=favorite-drag-handle-0]")
      .dragTo(page.locator("[data-testid=search-result-1]"));
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("bookmark-item-0");
  });

  test("reorders favorites with keyboard shortcuts", async ({ page }) => {
    await addTwoBookmarkFavorites(page);

    await expect(page.locator("[data-testid=search-result-0]")).toContainText("bookmark-item-0");
    await page.keyboard.down("Control");
    await page.keyboard.down("Shift");
    await page.keyboard.press("N");
    await page.keyboard.up("Shift");
    await page.keyboard.up("Control");
    await expect(page.locator("[data-testid=search-result-1]")).toContainText("bookmark-item-0");
  });

  test("shows drag handles only in favorite reorder mode", async ({ page }) => {
    await page.locator("[data-testid=search-input]").fill("bookmark-item");
    await expect(page.locator("[data-testid=favorite-drag-handle-0]")).toHaveCount(0);

    await addTwoBookmarkFavorites(page);
    await page.locator("[data-testid=search-result-0]").hover();

    await expect(page.locator("[data-testid=favorite-drag-handle-0]")).toBeVisible();
  });

  test("opens an existing tab by focusing it", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("/t tab-item-0");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("tab-item-0");
    await input.press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          selection: {},
          tabId: 1,
        },
        name: "change-current-tab",
      });
  });

  test("keeps updated settings after switching pages from the sidebar", async ({ page }) => {
    await page.locator("[data-testid=setting-tab-btn]").click();
    await page.locator("[data-testid=open-link-in-new-tab]").click();
    await page.locator("[data-testid=info-tab-btn]").click();
    await expect(page.locator("[data-testid=page-info]")).toBeVisible();
    await page.locator("[data-testid=search-tab-btn]").click();
    await page.locator("[data-testid=search-input]").fill("/h https://history-item.com/1");
    await expect(page.locator("[data-testid=search-result-0]")).toContainText("history-item-1");
    await page.locator("[data-testid=search-input]").press("Enter");
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          selection: {},
          url: "https://history-item.com/1",
        },
        name: "open-new-tab-page",
      });
  });

  test("opens GitHub issue from info page", async ({ page }) => {
    await page.locator("[data-testid=info-tab-btn]").click();
    await page.getByText("Open Issue").click();
    await expect
      .poll(() => getLastRuntimeMessage(page))
      .toEqual({
        body: {
          url: "https://github.com/kawamataryo/chikamichi/issues/new",
        },
        name: "open-new-tab-page",
      });
  });

  test("keeps long result lists reachable inside the result panel", async ({ page }) => {
    await page.locator("[data-testid=search-input]").fill("/h history-item");
    await expect(page.locator("[data-testid=search-result-wrapper]")).toHaveAttribute(
      "data-scrollable",
      "true",
    );
    await expect(page.locator("[data-testid=search-result-15]")).toBeVisible();
    await expect(page.locator("[data-testid=search-result-15]")).toContainText("history-item");
  });

  test("supports keyboard selection and execution in action mode", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("> copy");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Copy Markdown Link");
    await expect(page.locator("[data-testid=action-result-0]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Control+n");
    await expect(page.locator("[data-testid=action-result-1]")).toContainText("Copy URL");
    await expect(page.locator("[data-testid=action-result-1]")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await input.press("Enter");
    await expect
      .poll(() => getLastMockCall<string[]>(page, "copy"))
      .toEqual(["https://tab-item.com/0"]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Copied");
  });

  test("shows frequently used actions first in action mode", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill(">");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Copy Markdown Link");
    await expect(page.locator("[data-testid=action-result-1]")).toContainText("Copy URL");
    await expect(page.locator("[data-testid=action-result-2]")).toContainText("Copy Title");
  });

  test("shows an empty state for unmatched action mode queries", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");
    await input.fill("> definitely-no-such-action");
    await expect(page.locator("[data-testid=action-result-empty]")).toContainText(
      "No actions found.",
    );
    await expect(page.locator("[data-testid=action-result-empty]")).toContainText(
      "Current page actions",
    );
  });

  test("runs current page actions from action mode", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");

    await input.fill("> markdown");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Copy Markdown Link");
    await input.press("Enter");
    await expect
      .poll(() => getLastMockCall<string[]>(page, "copy"))
      .toEqual(["[tab-item-0](https://tab-item.com/0)"]);

    await input.fill("> mute");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Mute Tab");
    await input.press("Enter");
    await expect
      .poll(() => getLastMockCall<any[]>(page, "tabsUpdate"))
      .toEqual([1, { muted: true }]);

    await input.fill("> pin");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Pin Tab");
    await input.press("Enter");
    await expect
      .poll(() => getLastMockCall<any[]>(page, "tabsUpdate"))
      .toEqual([1, { pinned: true }]);

    await input.fill("> duplicate");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Duplicate Tab");
    await input.press("Enter");
    await expect.poll(() => getLastMockCall<number[]>(page, "tabsDuplicate")).toEqual([1]);
    await expect.poll(() => getMockCalls(page, "close").then((calls) => calls.length)).toBe(0);
    await expect(input).toBeVisible();
  });

  test("pins the current page from action mode", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");

    await input.fill("> pin current");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Pin Current Page");
    await input.press("Enter");
    await expect
      .poll(async () =>
        JSON.parse((await getMockStorageValue(page, "chikamichi-favorite-items")) ?? "[]"),
      )
      .toEqual([
        {
          faviconUrl: "",
          title: "tab-item-0",
          type: "history",
          url: "https://tab-item.com/0",
        },
      ]);
    await expect(page.locator("[data-testid=action-feedback]")).toContainText("Pinned");

    await expect
      .poll(() => getFavoriteOrder(page))
      .toEqual(["page:history::tab-item-0:https://tab-item.com/0"]);
    await input.fill("> unpin current");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Unpin Current Page");
    await input.press("Enter");
    await expect
      .poll(async () =>
        JSON.parse((await getMockStorageValue(page, "chikamichi-favorite-items")) ?? "[]"),
      )
      .toEqual([]);
    await expect.poll(() => getFavoriteOrder(page)).toEqual([]);
  });

  test("captures screenshots from action mode", async ({ page }) => {
    const input = page.locator("[data-testid=search-input]");

    await input.fill("> visible");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText(
      "Capture Visible Area",
    );
    await input.press("Enter");
    await expect
      .poll(() => getMockCalls(page, "tabsCaptureVisibleTab").then((calls) => calls.length))
      .toBeGreaterThan(0);
    await expect
      .poll(() => getLastMockCall<any[]>(page, "downloadsDownload"))
      .toEqual([expect.objectContaining({ filename: "chikamichi-tab-item-0-visible.png" })]);

    await input.fill("> full page");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText("Capture Full Page");
    await input.press("Enter");
    await expect
      .poll(() => getMockCalls(page, "scriptingExecuteScript").then((calls) => calls.length))
      .toBeGreaterThan(0);
    await expect
      .poll(() => getLastMockCall<any[]>(page, "downloadsDownload"))
      .toEqual([expect.objectContaining({ filename: "chikamichi-tab-item-0-full-page.png" })]);

    await input.fill("> copy visible");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText(
      "Copy Visible Area to Clipboard",
    );
    await input.press("Enter");
    await expect
      .poll(() => getMockCalls(page, "copyImage").then((calls) => calls.length))
      .toBeGreaterThan(0);

    await input.fill("> copy full");
    await expect(page.locator("[data-testid=action-result-0]")).toContainText(
      "Copy Full Page to Clipboard",
    );
    await input.press("Enter");
    await expect
      .poll(() => getMockCalls(page, "copyImage").then((calls) => calls.length))
      .toBeGreaterThan(1);
  });
});
