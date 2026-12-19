import { expect, it } from "vitest";
import { SEARCH_ITEM_TYPE } from "~/constants";
import {
  moveFavoriteItem,
  moveFavoriteItemToIndex,
  normalizeFavoriteOrder,
  toggleFavoriteItems,
} from "~/popup-react/favorites";

const baseResult: SearchResult = {
  faviconUrl: "https://example.com/favicon.png",
  isFavorite: false,
  matchedWord: "",
  score: 0,
  searchTerm: "history item",
  title: "history-item-0",
  type: SEARCH_ITEM_TYPE.HISTORY,
  url: "https://history-item.com/0",
};

it("adds and removes favorites", () => {
  const added = toggleFavoriteItems([], baseResult);
  expect(added).toEqual([
    {
      faviconUrl: baseResult.faviconUrl,
      folderName: undefined,
      title: baseResult.title,
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: baseResult.url,
    },
  ]);

  const removed = toggleFavoriteItems(added, baseResult);
  expect(removed).toEqual([]);
});

it("normalizes tab favorites to history", () => {
  const added = toggleFavoriteItems([], {
    ...baseResult,
    type: SEARCH_ITEM_TYPE.TAB,
  });

  expect(added[0].type).toBe(SEARCH_ITEM_TYPE.HISTORY);
});

it("repairs mixed favorite order without moving valid entries or losing unlisted favorites", () => {
  const history = "page:history::history-item-0:https://history-item.com/0";
  const bookmark = "page:bookmark::Work: docs:https://docs.test";
  const settings = {
    favoriteActionIds: ["pin-tab", "copy-url"],
    favoriteItems: [
      ...toggleFavoriteItems([], baseResult),
      {
        ...baseResult,
        title: "Work: docs",
        type: SEARCH_ITEM_TYPE.BOOKMARK,
        url: "https://docs.test",
      },
    ],
    favoriteOrder: [
      "page:history:123:history-item-0:https://history-item.com/0",
      "action:copy-url",
      "page:history:456:removed:https://removed.test",
      bookmark,
      "action:removed",
      history,
      bookmark,
      "action:copy-url",
    ],
  };
  const favoriteOrder = normalizeFavoriteOrder(settings);
  expect(favoriteOrder).toEqual(["action:copy-url", bookmark, history, "action:pin-tab"]);
  expect(normalizeFavoriteOrder({ ...settings, favoriteOrder })).toEqual(favoriteOrder);
});

it("keeps a legacy history favorite between actions when its visit time changes", () => {
  const history = { ...baseResult, lastVisitTime: 789 };
  const favoriteItems = toggleFavoriteItems([], history);
  const favoriteOrder = normalizeFavoriteOrder({
    favoriteActionIds: ["copy-url", "pin-tab"],
    favoriteItems,
    favoriteOrder: [
      "action:pin-tab",
      "page:history:123.5:history-item-0:https://history-item.com/0",
      "action:copy-url",
    ],
  });
  expect(favoriteOrder).toEqual([
    "action:pin-tab",
    "page:history::history-item-0:https://history-item.com/0",
    "action:copy-url",
  ]);

  const remaining = toggleFavoriteItems(favoriteItems, {
    ...baseResult,
    type: SEARCH_ITEM_TYPE.BOOKMARK,
  });
  expect(
    normalizeFavoriteOrder({
      favoriteActionIds: ["copy-url", "pin-tab"],
      favoriteItems: remaining,
      favoriteOrder,
    }),
  ).toEqual(["action:pin-tab", "action:copy-url"]);
});

it("moves favorites up and down", () => {
  const favoriteItems = [
    {
      faviconUrl: "a",
      title: "a",
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: "https://a.test",
    },
    {
      faviconUrl: "b",
      title: "b",
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: "https://b.test",
    },
  ];

  const movedDown = moveFavoriteItem(favoriteItems, 0, "down");
  expect(movedDown.selectedIndex).toBe(1);
  expect(movedDown.items.map((item) => item.title)).toEqual(["b", "a"]);

  const movedUp = moveFavoriteItem(movedDown.items, movedDown.selectedIndex, "up");
  expect(movedUp.selectedIndex).toBe(0);
  expect(movedUp.items.map((item) => item.title)).toEqual(["a", "b"]);
});

it("moves favorites by drag and drop index", () => {
  const favoriteItems = [
    {
      faviconUrl: "a",
      title: "a",
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: "https://a.test",
    },
    {
      faviconUrl: "b",
      title: "b",
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: "https://b.test",
    },
    {
      faviconUrl: "c",
      title: "c",
      type: SEARCH_ITEM_TYPE.HISTORY,
      url: "https://c.test",
    },
  ];

  const moved = moveFavoriteItemToIndex(favoriteItems, 0, 2);
  expect(moved.selectedIndex).toBe(2);
  expect(moved.items.map((item) => item.title)).toEqual(["b", "c", "a"]);
});
