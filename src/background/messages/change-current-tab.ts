import type { PlasmoMessaging } from "@plasmohq/messaging";
import browser from "webextension-polyfill";
import { type PageSelection, recordPageSelection } from "../record-page-selection";

const handler: PlasmoMessaging.MessageHandler<{
  tabId: number;
  selection?: PageSelection;
}> = async (req, res) => {
  const tabId = req.body?.tabId;

  if (typeof tabId !== "number") {
    return;
  }

  const tab = await browser.tabs.get(tabId);
  await browser.tabs.update(tabId, { active: true });
  await browser.windows.update(tab.windowId!, { focused: true });
  await recordPageSelection(tab, tab.url, req.body?.selection);
  res.send(undefined);
};

export default handler;
