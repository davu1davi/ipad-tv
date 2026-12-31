# Couch TV

Open it: https://davu1davi.github.io/ipad-tv/

An iPad becomes the TV. Phones become the remotes. No accounts, no install, no server.

- `index.html` is the TV. Open it on the iPad, then Share > Add to Home Screen.
- `remote.html` is the remote. Scan the code on the TV, connect, then Share > Add to Home Screen.

It is a static site: put the folder on any HTTPS host (GitHub Pages works). There is nothing to build.

**How they connect.** Phones and TV find each other through public MQTT relays with every message encrypted, then switch to a direct WebRTC link. If a direct link isn't possible, the relay keeps working.

**Adding things.** Channels, stations and apps are plain lists in `js/catalog.js`. Games live in `games/`. After changing files, bump `CACHE` in `sw.js`.
