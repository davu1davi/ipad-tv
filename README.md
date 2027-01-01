# Couch

Open it: https://davu1davi.github.io/ipad-tv/v3/index.html?tv

An iPad becomes the TV. Phones become the remotes. No accounts and no server.

The app lives in `v3/`.

- `index.html` is the TV. Open it in Safari on the iPad.
- `remote.html` is the remote. Scan the code on the TV, then Share > Add to Home Screen.
- `setup.html` is the one-time setup that lets the phone drive Netflix and other streaming sites.

It is a static site: put the folder on any HTTPS host. The only build step is `node helper/build.mjs`, after changing `helper/helper.src.js` or `v3/js/link.js`.

**How they connect.** Phones and TV find each other through public MQTT relays with every message encrypted, then switch to a direct WebRTC link. If a direct link isn't possible, the relay keeps working.

**Second screen.** The main screen's address carries its code (`?c=CODE`). Open that same link on another iPad or computer and it becomes a second screen; on a phone it becomes a remote. Both screens play the same item themselves, kept in step by a shared clock (`v3/js/sync.js`); games are sent as live video.

**Netflix on the second screen.** Netflix can't be mirrored and we don't try. An iPad that is the second screen can play its own copy, signed in to Netflix in Safari, and the Couch bookmark (`helper/follow.src.js`, part of `live.js`) keeps it level with the main screen. It needs a plan that allows two screens.

**Sound on a phone.** The phone plays the same item in step while the screens stay silent. Copy-protected sites such as Netflix can't be mirrored or moved to the phone.

**Spotify.** `spotify.html` connects a person's own account (their own Client ID, PKCE, no secret). The sign-in stays in that phone's browser. When Couch runs on a computer, `v3/js/speaker.js` plays the music there with Spotify's Web Playback SDK, using a one-hour pass from the phone over the encrypted link. The phone starts and follows playback in the Spotify app (`v3/js/spotify.js`); the TV shows the song. `spotify.html` must keep its address, because it is registered with Spotify.

**App control.** Streaming sites refuse to run inside another page. `helper/couch.user.js` runs in Safari through the free Userscripts extension. The TV goes to the real site, the helper takes over the phone link there, and Home comes back. It only acts on the sites in its list, only after Couch opened them, and never types passwords.

`helper/live.js` is the same control for people without the extension: `v3/setup.html` makes a Safari bookmark that loads it into the site with one tap. Peacock and Apple TV block that, so there it needs the extension.

`helper/extension/` (zipped as `helper/couch-chrome.zip`) is the same control as an add-on for Chrome or Edge on a computer. It starts by itself and keeps the window full screen from Couch to Netflix and back. `node helper/build.mjs` makes all three.

**Weather.** Uses the iPad's location, rounded to about a kilometre, with Open-Meteo and BigDataCloud.

**Adding things.** Channels, playlists and apps are plain lists in `v3/js/catalog.js`. Games live in `v3/games/`. After changing files, bump `CACHE` in `v3/sw.js`.

**Releasing.** GitHub Pages serves `main`. Bump `CACHE` in `v3/sw.js` with each change. Old raw.githack.com links forward to it.
