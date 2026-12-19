# Privacy Policy for Chikamichi

Last updated: 2026-12-19

Chikamichi is a browser extension that helps users quickly search and move between browser history, bookmarks, and tabs.

## Data We Access

Chikamichi may access the following browser data to provide its core features:

- Browsing history
- Bookmarks
- Open tabs
- The currently active tab

## How We Use Data

This data is used only to provide extension features, including:

- Fuzzy search for history, bookmarks, and tabs
- Ranking page results based on pages you choose in the popup
- Opening and switching tabs
- Running browser search from the extension UI
- Capturing screenshots when the user explicitly chooses that action

## Data Storage

Chikamichi stores settings, favorites, and ranking data in your browser's local extension storage. Chikamichi does not sync ranking data across devices.

When you open a page result or switch to a tab from the popup, Chikamichi records the URL, the open count, and the last open time. It keeps up to 500 recently opened URLs.

For each URL, Chikamichi also keeps up to eight recent search terms that led you to choose that page. Each entry contains the lowercase term, selection count, and last selection time. Only single terms of 2 to 12 ASCII letters and digits with at least one letter qualify. Chikamichi ignores surrounding spaces.

Repeated selections influence the order for that term. Their effect fades over 30 days after the last selection. Chikamichi removes expired terms the next time it saves ranking data.

Typing alone, browser searches, address-bar commands, and actions do not create ranking records. Blank searches and searches with a command prefix such as `/h`, `/b`, `/t`, or `>` do not save search terms. Chikamichi does not use or update ranking records in incognito windows.

## Data Sharing

Chikamichi does not sell user data or send ranking records to a server. To display site icons, Chikamichi requests favicons from Google using the site's hostname. If you choose browser search, your browser sends the query to its search provider.

## Remote Code

Chikamichi does not use remote code. All extension code is included in the packaged extension.

## Screenshots and Downloads

If the user chooses a screenshot action, the generated image is saved locally to the user's device using the browser downloads feature.

## Contact

For questions about this privacy policy, please contact the project maintainer through the GitHub repository:

https://github.com/kawamataryo/chikamichi
