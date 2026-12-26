# SGmap

[Open SGmap](https://sephylon09.github.io/SGmap/)

A personal Singapore map. Select a station, type a postal code or address, or click the map. Pick a category, enter a name or note, then save. Use the pencil next to a category to rename it or change its colour. On a phone, tap **My pins** to open the list.

## Privacy and backups

GitHub Pages serves a public static site. The six-digit PIN unlocks the map in the current browser. It provides a lightweight privacy screen, not server-side access control. Anyone with the public files could try PINs offline. Avoid storing sensitive information or reusing an important PIN.

- Saved categories and pins stay in the current browser’s local storage. The app uses Web Crypto with PBKDF2-SHA256 and AES-GCM, a separate salt for each new store and a fresh IV for each save.
- No accounts or sync. Use **Backups & storage** to download an encrypted copy before clearing browser data or switching devices. Restore replaces the receiving browser’s SGmap records after confirmation. Keep backups private.
- Searches run locally. Opening and moving the map requests tiles from OneMap or OpenStreetMap, which can reveal the viewed area to those providers. Leaflet loads from jsDelivr with integrity checks. The font loads from Google Fonts.
- Lock the map from the header. The app also locks after 15 minutes of inactivity or a page reload. Unsaved edits are discarded when it locks.

## Map and search data

- [MRT locations, sources and licence](data-sources.md). The fallback map connects consecutive stations schematically. Points indicate approximate station locations. Nearest-station distance is measured in a straight line.
- [Address data, sources and licence](address-sources.md). Contains Singapore Land Authority OneMap addresses from a 2023 snapshot under the [Singapore Open Data Licence](https://www.onemap.gov.sg/legal/opendatalicence.html). New addresses or individual units may be missing.
- [OneMap](https://www.onemap.gov.sg/) © contributors, Singapore Land Authority. Fallback map © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Development

Serve the folder from localhost or HTTPS. No build step or server API is required. GitHub Pages deploys the root directory of the main branch. Keep backups and personal data out of this repository.
