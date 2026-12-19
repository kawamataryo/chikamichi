import type { Tabs } from "webextension-polyfill";
import { recordOpenedUrl } from "~/core/storage";

export type PageSelection = { query?: string };

export async function recordPageSelection(
  tab: Tabs.Tab,
  url: string | undefined,
  selection?: PageSelection,
) {
  if (!selection || tab.incognito || !url) {
    return;
  }

  await recordOpenedUrl(url, Date.now(), selection.query).catch((error) =>
    globalThis.reportError(error),
  );
}
