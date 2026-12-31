# Couch

Open it: https://raw.githack.com/davu1davi/ipad-tv/main/index.html?tv

An iPad becomes the TV. Phones become the remotes. No accounts and no server.

- `index.html` is the TV. Open it in Safari on the iPad.
- `remote.html` is the remote. Scan the code on the TV, then Share > Add to Home Screen.
- `setup.html` is the one-time setup that lets the phone drive Netflix and other streaming sites.

It is a static site: put the folder on any HTTPS host. The only build step is `node helper/build.mjs`, after changing `helper/helper.src.js` or `js/link.js`.

**How they connect.** Phones and TV find each other through public MQTT relays with every message encrypted, then switch to a direct WebRTC link. If a direct link isn't possible, the relay keeps working.

**App control.** Streaming sites refuse to run inside another page. `helper/couch.user.js` runs in Safari through the free Userscripts extension. The TV goes to the real site, the helper takes over the phone link there, and Home comes back. It only acts on the sites in its list, only after Couch opened them, and never types passwords.

**Weather.** Uses the iPad's location, rounded to about a kilometre, with Open-Meteo and BigDataCloud.

**Adding things.** Channels, playlists and apps are plain lists in `js/catalog.js`. Games live in `games/`. After changing files, bump `CACHE` in `sw.js`.
