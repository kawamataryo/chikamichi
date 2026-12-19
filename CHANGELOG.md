# Change Log

All notable changes to this project will be documented in this file.

## 4.1.10

### performance

- Reuse recent page matches when editing a query and refresh ranking on each search.
- Build search indexes on demand and keep them when favorites change.
- Remove stale favorite order entries and preserve the order across visits.

## 4.1.8

### performance

- Stabilize popup search result updates while navigating and editing long queries

## 4.1.7

### bugfix

- Use tab or history titles when bookmark names are empty

## 4.1.6

### performance

- Reuse popup search indexes while typing
- Load a lightweight search dataset before the full history and bookmarks dataset
- Shorten opening feedback from 700ms to 400ms

## 4.1.5

### design

- Polish popup result badges, favorites, drag handles, and scrollbars

### test

- Stabilize popup Playwright tests with test ids

## 4.1.4

### feature

- Add configurable popup width and height settings
- Compact popup controls and result rows for smaller window sizes

### bugfix

- Keep footer notifications from breaking the shortcut footer layout

## 4.1.3

### bugfix

- Deduplicate similar history search results while preserving meaningful query parameters
- Show a fallback globe icon when a favicon is unavailable

## 4.1.2

### feature

- Add a popup display language setting
- Show the current extension version on the help page

### bugfix

- Fix duplicate tab selection in popup search results
- Keep opening feedback visible until the popup closes

### chore

- Simplify popup help content

## 4.1.1

### bugfix

- Improve popup opening feedback and prevent loading from lingering
- Exclude Chrome new tab pages from tab search results

## 4.1.0

### feature

- Unify search and action command results

### chore

- Fix design issues
- Update dependencies

## 4.0.0

### feature

- Migrate the extension popup to a Plasmo + React implementation
- Polish the popup UI and refresh the extension assets

### test

- Replace Cypress e2e coverage with Playwright-based popup tests

### chore

- Refresh the build, lint, and localization tooling for the new extension stack

## 3.4.0

### feature

- Enable changing the display order of favorite items #684

## 3.3.1

### design

- Hide scrollbar

## 3.3.0

### feature

- Add last viewed date to search order determination #649

## 3.2.0

### feature

- Add config for default link clicking action #639

## 3.1.0

### performance

- Move fuse search to the service worker #638

## 2.17.0

### feature

- Add a feature to copy to the clipboard

## 2.16.0

### refactor

- optimize Fuse.js option by @yamash723

## 2.15.1

### chore

- adjust debounced time

## 2.14.3

### chore

- fix Fixed maximum number of history retrieval

## 2.14.2

### bugfix

- Fix favicons to be more visible

## 2.14.1

### bugfix

- fixed degrading of url display

## 2.14.0

### feat

- set url if bookmark title is empty by @yktakaha4

### chore

- update dependencies

## 2.13.3

### refactor

- move search logic to useSearch
- change highlight logic to use fuse matches

## 2.13.2

### chore

- fix favorite logic

## 2.13.1

### fix

- fix history search settings

## 2.13.0

### feat

- improve search performance.
- change highlight logic

## 2.12.0

### feat

- improve search performance.
- show all parent folder name

## 2.11.2

### feat

- open new tab with cmd + enter

### clean

- add favorite click event test

## 2.11.1

### clean

- update dependencies
- add cypress test
- fix type error
- lint and format code

## 2.11.0

### feature

- add favorite shortcut

## 2.10.0

### feature

- add favorite items

## 2.9.0

### feature

- expand the number of search displays #26

## 2.8.0

### feature

- remove same title histories
- adding submit github action by @louisgv #24

## 2.7.2

### bugfix

- fixed overflow bug

## 2.7.1

### bugfix

- fixed to not show top-level bookmark folder name

## 2.7.0

### feature

- search bookmarks by parent folder name

## 2.6.3

### design

- fixed the layout of search results #21

## 2.6.2

### chore

- fix overflow-scroll. #19 thanks @Ademking

## 2.6.1

### chore

- add autocomplete off. #17 thanks @Ademking

## 2.6.0

### feature

- add theme setting

## 2.5.1

### bugfix

- fixed a problem with ctrl+enter not working on Windows #14

## 2.5.0

### feature

- use browser's search engine instead of Google. #12 thanks @Merlin04

### bugfix

- fix overflow bug. #11 thanks @Merlin04

## 2.4.0

### feature

- add setting page and default search prefix

## 2.3.2

### chore

- fix button color

## 2.3.1

### fix

- fix selected color

## 2.3.0

### feature

- Add side menu and info page

## 2.2.0

### fix

- Improve search performance.
  - Enabled Fuse ExtendedSearch option

## 2.1.0

### fix

- Improve search performance.

## 2.0.0

### breaking change

- Stop injecting dom in ContentScript, and show form in popup.

## 1.2.0

### feat

- add highlight matches from [@turara](https://github.com/turara)

### internal

- add vitest
