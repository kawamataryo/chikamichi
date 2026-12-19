import type { PlasmoMessaging } from "@plasmohq/messaging";
import browser from "webextension-polyfill";
import { type PageSelection, recordPageSelection } from "../record-page-selection";

const handler: PlasmoMessaging.MessageHandler<{ url: string; selection?: PageSelection }> = async (
  req,
  res,
) => {
  const url = req.body?.url;

  if (typeof url !== "string") {
    return;
  }

  const [tab] = await browser.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (tab?.id !== undefined) {
    await browser.tabs.update(tab.id, { url });
    await recordPageSelection(tab, url, req.body?.selection);
  }
  res.send(undefined);
};

export default handler;
