// Everything on the shelves. Used by the TV and by the remotes, so ids must match.
// k = how it plays: app (opens the service), hls, yt, tw, ia (Internet Archive), radio, game, scene
// go: a tile that jumps to one of our own shelves instead of leaving
const app = (t, url, c, s, logo, go) => ({ id: 'app:' + t, k: 'app', t, url, c, s, logo, go });
const live = (t, url, c, s) => ({ id: 'hls:' + t, k: 'hls', t, url, c, s });
const yt = (t, ch, c, s, a) => ({ id: 'yt:' + ch, k: 'yt', t, list: 'UU' + ch.slice(2), c, s, round: true, art: `https://yt3.googleusercontent.com/${a}=s240-c-k-c0x00ffffff-no-rj` });
// Spotify's shelf holds only the person's own playlists. Until a phone has connected, it is this one tile.
export const CONNECT = { id: 'spotify:connect', k: 'app', t: 'Connect your Spotify', c: '#1db954', s: 'Then your own playlists show up here', logo: 'spotify', connect: true };
const tw = (t, ch, c, s) => ({ id: 'tw:' + ch, k: 'tw', t, ch, c, s });
const radio = (t, url, c, s) => ({ id: 'radio:' + t, k: 'radio', t, url, c, s });
const film = (ia, t, y, c) => ({ id: 'ia:' + ia, k: 'ia', ia, t, s: y ? `Film, ${y}` : 'Classic comedy', c, art: 'https://archive.org/services/img/' + ia });
const soma = (t, key, c, s) => radio(t, `https://ice1.somafm.com/${key}-128-mp3`, c, s);

// extra: not on the shelves, but Search still finds it
export const ROWS = [
  { id: 'apps', t: 'Apps', items: [
    app('Netflix', 'https://www.netflix.com/browse', '#d40914', 'Series, films and games', 'netflix'),
    app('YouTube', 'https://www.youtube.com', '#e0231c', 'Channels, search and shared links', 'youtube', 'youtube'),
    app('Spotify', 'https://open.spotify.com', '#1db954', 'Your playlists', 'spotify', 'music'),
    app('Disney+', 'https://www.disneyplus.com/home', '#1b4fd1', 'Disney, Pixar, Marvel, Star Wars'),
    app('Hulu', 'https://www.hulu.com/hub/home', '#1ce783', 'Next-day TV and originals'),
    app('Prime Video', 'https://www.primevideo.com', '#1a98ff', 'Films, series and live sport'),
    app('HBO Max', 'https://play.hbomax.com', '#6a5cff', 'HBO, Warner Bros. and DC', 'hbomax'),
    { ...app('Peacock', 'https://www.peacocktv.com/watch/home', '#e0b000', 'NBC, Bravo and live sport'), nomark: true },
    app('Paramount+', 'https://www.paramountplus.com/home/', '#0a5cff', 'CBS, Nickelodeon and live sport', 'paramountplus'),
    { ...app('Apple TV', 'https://tv.apple.com', '#8a8a94', 'Apple originals', 'appletv'), nomark: true },
    app('Tubi', 'https://tubitv.com', '#8b3dff', 'Free films and TV', 'tubi'),
    app('ESPN', 'https://www.espn.com/watch/', '#d11a22', 'Live sport'),
    app('Crunchyroll', 'https://www.crunchyroll.com', '#f47521', 'Anime', 'crunchyroll'),
    app('Twitch', 'https://www.twitch.tv', '#9146ff', 'Live streamers', 'twitch', 'twitch'),
    app('TikTok', 'https://www.tiktok.com', '#e8305b', 'Short videos', 'tiktok'),
  ] },
  { id: 'youtube', t: 'YouTube', items: [
    yt("MrBeast", "UCX6OQ3DkcsbYNE6H8uQQuVA", "#2cafcc", "Newest videos", "nxYrc_1_2f77DoBadyxMTmv7ZpRZapHR5jbuYe7PlPd5cIRJxtNNEYyOC0ZsxaDyJJzXrnJiuDE"),
    yt("Mark Rober", "UCY1kMZp36IQSyNx_9h4mpCg", "#4a5a78", "Engineering for fun", "ytc/AIdro_ksXY2REjZ6gYKSgnWT5jC_zT9mX900vyFtVinR8KbHww"),
    yt("Lofi Girl", "UCSJ4gkVC6NrvII8umztf0Ow", "#be402f", "Beats to relax to", "REcZL_LGu0DaDaC-G7VIbN0uE_5l-i_dw6ZvOETRnY3pRhUmfkOq6C1MLephPZkV4VSzQAhEi_4"),
    yt("Kurzgesagt", "UCsXVk37bltHxD1rDPwtNM8Q", "#1e73cc", "Big ideas, animated", "ytc/AIdro_n1Ribd7LwdP_qKtqWL3ZDfIgv9M1d6g78VwpHGXVR2Ir4"),
    yt("Dude Perfect", "UCRijo3ddMTht_IHyNSNXpNQ", "#28ccb3", "Trick shots", "nZRsCgyfOVFhBzY-YFV8AhdMcYAybNZ8uttjcsrUGOnGRSVF5yKqRh6XHIs_o03TcbixvlOZ"),
    yt("First We Feast", "UCPD_bxCRGpmmeQcbe2kpPaA", "#ccac1e", "Hot Ones", "HFfZisaVh7x0A_ZxfEObPrpAyDPqsuIJD0P4zE23jNL65Pdn58ixh7GsDaJcGw5797VChzybXQ"),
    yt("MKBHD", "UCBJycsmduvYEL83R_U4JriQ", "#c74d3e", "Tech reviews", "qu4TmIaYUlS41-dJ9gZ7DUR3nilvmB5_11i6OKSdvNnBNiyOusZP1bMN6ICnuxtjFBb6ioKgRQ"),
    yt("Veritasium", "UCHnyfMqiRRG1u-2MsSQLbXA", "#2268cc", "Science", "7vCbvtCqtjQ3YLgsJt7Y952MQV1sBvhllSCSxHP8_sVZdcPCBrITfhkN2RdyCuwPnsByq-1GoA"),
    yt("Nat Geo", "UCpVm7bg6pXKo1Pr6k5kxG9A", "#c1ab26", "Animals and places", "4o29ZduZnGmxuRtqNf50bJtzmUtWaeh4W4cYuEXvQBz887R75UMRboX4zbNe71EO4hGgwwnr"),
    yt("Red Bull", "UCblfuW_4rakIf2h6aqANefA", "#cc2947", "Action sport", "ytc/AIdro_k94J7kkxpmlJe3c2iDFJpHk8SAADPpf49cN7XjomXSzEE"),
    yt("Gordon Ramsay", "UCIEv3lZ_tNXHzL3ox-_uUGQ", "#ae7261", "Cooking", "iu8M-gugkNvz-lHxC1sMEfAlL7ONWbP91c5SM9bb98oCJAcYUl0HIAMZFFR2Dd-soGag1Y1y8A"),
    yt("NBA", "UCWJ2lWNubArHWmf3FIHbfcQ", "#cc2635", "Highlights", "8vOOjnfs-fvyfbMVCROJLwmJ1e42v6Cgid4p7lel-wYiZmhmd0ZZs1SS5XfbdOSvQkhZfp4DAQ"),
    yt("NFL", "UCDVYQ4Zhbm3S2dlz7P1GBDg", "#cc2121", "Highlights", "mTNz2WARw0gLIz_BM5cuB6oRAQCTapuIwiiAAHd-IeWMCfE_zNcRVOXt4N6c4YxJbQ_kibWOFg"),
    yt("SNL", "UCqFzWxSCi39LnW1JKFR3efg", "#4a5a78", "Sketches", "0UstnnBY3C69WcOIv8W_8blHZKMpoxluehKazofyMTt93kO2wGbJ1-ZIiHaFSNYBVGAgu3AEUEo"),
    yt("Tonight Show", "UC8-Th83bH_thdKZDJCrn88g", "#154172", "Interviews and games", "XAwGM8LsWiRxwrWEemBCsY1ALJnTNZo5kY09wSijFwaiD_sFAA0u7Jr-X1vtQ6EQWiApC--i5Q"),
    yt("NPR Music", "UC4eYXhJI4-7wSWc8UNRwD4A", "#2678b6", "Tiny Desk concerts", "IXJZjJSYR9kfnUcHwIzAYjunIfovC2QYOOAseZxrDHBwvCKQEHBNcdC6PmNxn8EALE357U3vvhE"),
  ] },
  { id: 'music', t: 'Spotify', items: [CONNECT] },
  { id: 'games', t: 'Games', items: [
    { id: 'game:hockey', k: 'game', g: 'hockey', t: 'Air Hockey', c: '#1f8fd1', s: '1 or 2 players. Your phone is the mallet.' },
    { id: 'game:trails', k: 'game', g: 'trails', t: 'Light Trails', c: '#ff5a3c', s: 'Up to 4. Swipe to turn, never touch a line.' },
    { id: 'game:tanks', k: 'game', g: 'tanks', t: 'Tank Yard', c: '#3d8f5f', s: 'Up to 4. Shots bounce once.' },
    { id: 'game:race', k: 'game', g: 'race', t: 'Race Day', c: '#c93a3a', s: 'Up to 6. Three laps, stay off the grass.' },
    { id: 'game:jump', k: 'game', g: 'jump', t: 'Jump Run', c: '#7a5af0', s: 'Up to 4. One button. Last one running wins.' },
    { id: 'game:bricks', k: 'game', g: 'bricks', t: 'Brick Breaker', c: '#d9772b', s: 'All together. Keep the ball up.' },
    { id: 'game:four', k: 'game', g: 'four', t: 'Four in a Row', c: '#1f4fb8', s: '2 players, or you against the TV.' },
    { id: 'game:words', k: 'game', g: 'words', t: 'Word Scramble', c: '#1f9a8a', s: 'First to type the mixed-up word.' },
    { id: 'game:rather', k: 'game', g: 'rather', t: 'Would You Rather', c: '#b8449a', s: 'Everyone picks a side. Who thinks alike?' },
    { id: 'game:quiz', k: 'game', g: 'quiz', t: 'Quick Quiz', c: '#e8a21c', s: 'Everyone answers on their own phone.' },
    { id: 'game:sketch', k: 'game', g: 'sketch', t: 'Sketch It', c: '#e8669f', s: 'One draws, the rest guess.' },
  ] },
  { id: 'live', t: 'Live TV', items: [
    live('ABC News Live', 'https://abcnews-streams.akamaized.net/hls/live/2023560/abcnewshudson1/master.m3u8', '#1c4fd6', 'US news, around the clock'),
    live('Red Bull TV', 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8', '#c8102e', 'Surf, bikes, climbing, music'),
    live('Al Jazeera', 'https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8', '#e39a1f', 'World news in English'),
    live('PBS Kids', 'https://livestream.pbskids.org/out/v1/14507d931bbe48a69287e4850e53443c/est.m3u8', '#2f9e44', 'Cartoons for the little ones'),
    live('Bloomberg', 'https://www.bloomberg.com/media-manifest/streams/us.m3u8', '#26222b', 'Markets and business'),
    live('Fox Weather', 'https://247wlive.foxweather.com/stream/index.m3u8', '#0b5ea8', 'Storms and forecasts'),
  ] },
  { id: 'scenes', t: 'Ambient', items: [
    { id: 'scene:outside', k: 'scene', g: 'outside', t: 'Outside Now', c: '#5a4a9c', s: 'The real sky and weather where you are' },
    { id: 'scene:fire', k: 'scene', g: 'fire', t: 'Fireplace', c: '#c2410c', s: 'Crackling logs' },
    { id: 'scene:rain', k: 'scene', g: 'rain', t: 'Rainy Window', c: '#2b5a78', s: 'City lights through the rain' },
    { id: 'scene:clock', k: 'scene', g: 'clock', t: 'Big Clock', c: '#1d6b68', s: 'The time, from across the room' },
    { id: 'scene:photos', k: 'scene', g: 'photos', t: 'Photos', c: '#8c4a6b', s: 'Pictures sent from your phones' },
  ] },
  { id: 'morelive', t: 'More live TV', extra: true, items: [
    live('France 24', 'https://live.france24.com/hls/live/2037218/F24_EN_HI_HLS/master_5000.m3u8', '#00a3dd', 'World news in English'),
    live('DW', 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/master.m3u8', '#0a4fb5', 'News and documentaries'),
    live('Bloomberg Originals', 'https://www.bloomberg.com/media-manifest/streams/originals-global.m3u8', '#6a3df0', 'Documentaries on money and tech'),
    live('Euronews', 'https://cdn-euronews.akamaized.net/live/eds/euronews-en/25002/index.m3u8', '#143a8c', 'Europe, in English'),
    live('CNA Originals', 'https://amg01082-cna-amg01082c1-rlaxx-us-11304.playouts.now.amagi.tv/playlist.m3u8', '#b3202a', 'Documentaries from Asia'),
    live('TRT World', 'https://tv-trtworld.medya.trt.com.tr/master.m3u8', '#0f7fa6', 'World news in English'),
    live('Euronews Português', 'https://cdn-euronews.akamaized.net/live/eds/euronews-pt/25040/index.m3u8', '#1d6b4f', 'Notícias em português'),
    live('Canal Gov Brasil', 'https://canalgov-stream.ebc.com.br/index.m3u8', '#1f8a3b', 'Ao vivo de Brasília'),
    live('DW Español', 'https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/master.m3u8', '#0a6db5', 'Noticias y documentales'),
    live('France 24 Español', 'https://live.france24.com/hls/live/2037220/F24_ES_HI_HLS/master_5000.m3u8', '#0089bd', 'Noticias del mundo'),
    live('Canal 24 Horas', 'https://rtvelivestream.rtve.es/rtvesec/24h/24h_main_dvr.m3u8', '#d2452b', 'Noticias de España'),
    live('France 24 Français', 'https://live.france24.com/hls/live/2037179/F24_FR_HI_HLS/master_5000.m3u8', '#007aa8', 'Actualités en français'),
  ] },
  { id: 'movies', t: 'Classic films', extra: true, items: [
    film('ThePhantomoftheOpera', 'The Phantom of the Opera', 1925, '#7a1f2b'),
    film('house_on_haunted_hill_ipod', 'House on Haunted Hill', 1959, '#3b2f5c'),
    film('his_girl_friday', 'His Girl Friday', 1940, '#23408e'),
    film('charlie_chaplin_film_fest', 'Charlie Chaplin Festival', 1938, '#2f2f33'),
    film('mclintok_widescreen', 'McLintock!', 1963, '#8a5a2b'),
    film('Sita_Sings_the_Blues', 'Sita Sings the Blues', 2008, '#c2417c'),
    film('carnival_of_souls', 'Carnival of Souls', 1962, '#28415e'),
    film('TheLastManOnEarth_72', 'The Last Man on Earth', 1964, '#4a4e2f'),
    film('gullivers_travels1939', "Gulliver's Travels", 1939, '#1f6f5c'),
    film('JungleBook', 'Jungle Book', 1942, '#2f7a3a'),
    film('TheGeneral', 'The General', 1927, '#5a4632'),
    film('plan-9-from-outer-space', 'Plan 9 from Outer Space', 1959, '#4b3a8c'),
    film('TripToTheMoon', 'A Trip to the Moon', 1902, '#16305e'),
    film('my_favorite_brunette', 'My Favorite Brunette', 1947, '#6b2c4f'),
    film('Detour', 'Detour', 1945, '#33383d'),
    film('doa_1949', 'D.O.A.', 1949, '#8f1d2c'),
    film('TheStranger_0', 'The Stranger', 1946, '#1d4f5c'),
    film('ScarletStreet', 'Scarlet Street', 1945, '#a8281e'),
    film('dressed_to_kill', 'Sherlock Holmes: Dressed to Kill', 1946, '#5b3a1e'),
    film('lost_world', 'The Lost World', 1925, '#3f6b2f'),
    film('20000LeaguesUndertheSea', '20,000 Leagues Under the Sea', 1916, '#0f5f7a'),
    film('The_Pied_Piper_of_Hamelin', 'The Pied Piper of Hamelin', 1957, '#b5651d'),
    film('suddenly', 'Suddenly', 1954, '#3a4a8c'),
    film('reefer_madness1938', 'Reefer Madness', 1938, '#4f8a00'),
    film('Killers_from_space', 'Killers from Space', 1954, '#2e3b5f'),
    film('3stooges', 'Three Stooges shorts', '', '#c98a0a'),
  ] },
  { id: 'twitch', t: 'Twitch', items: [
    tw('Critical Role', 'criticalrole', '#8c3b1e', 'Role-playing, plus reruns'),
    tw('Monstercat', 'monstercat', '#26262b', 'Music, always on'),
    tw('Bob Ross', 'bobross', '#4a7a4f', 'The Joy of Painting'),
    tw('Games Done Quick', 'gamesdonequick', '#2f5ea8', 'Speedruns'),
    tw('ESL CS', 'eslcs', '#3a7d3a', 'Counter-Strike'),
    tw('Chess', 'chess', '#5d8a3a', 'Chess.com events'),
    tw('NASA', 'nasa', '#123b7a', 'Launches and ISS'),
    tw('Caseoh', 'caseoh_', '#a8521f', 'Variety games'),
    tw('Kai Cenat', 'kaicenat', '#6b2fb5', 'When live'),
    tw('Riot Games', 'riotgames', '#b5202a', 'League of Legends esports'),
  ] },
];
export const SHELVES = ROWS.filter(r => !r.extra);
// Websites people add themselves. They sit at the end of Apps.
const TINTS = ['#2f6fed', '#c2410c', '#0f8a6a', '#8b3dff', '#b3261e', '#0e7490', '#a21caf', '#4d7c0f'];
export function website(text, name) {
  const t = String(text || '').trim(); let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch { return null; }
  if (!/^[a-z0-9.-]+$/i.test(u.hostname) || !(/[^.]\.[^.]/.test(u.hostname) || u.hostname === 'localhost') || u.username || u.password || u.href.length > 1000) return null;
  const host = u.hostname.replace(/^www\./, ''), l = host.split('.'), word = (l.length > 2 && l.at(-1).length === 2 && l.at(-2).length <= 3 ? l.at(-3) : l.at(-2)) || host;
  return { id: 'site:' + u.href, k: 'app', url: u.href, t: String(name || '').trim().slice(0, 30) || word[0].toUpperCase() + word.slice(1), s: host, c: TINTS[[...host].reduce((n, x) => n + x.charCodeAt(0), 0) % TINTS.length] };
}
export const ADDSITE = { id: 'site:add', k: 'app', t: 'Add a website', s: 'Put any website in Apps', c: '#4a5a78', add: true };
export const withSites = (items, sites, add) => [...items.slice(0, 3), ...sites, ...(add ? [ADDSITE] : []), ...items.slice(3)]; // right after the three big ones, where they get seen
// The sites where a phone can take over. Must match HOSTS in helper/helper.src.js; build.mjs checks it.
export const DRIVEN = ['netflix.com', 'youtube.com', 'spotify.com', 'disneyplus.com', 'hulu.com', 'primevideo.com', 'hbomax.com', 'max.com', 'peacocktv.com', 'paramountplus.com', 'tubitv.com', 'espn.com', 'crunchyroll.com', 'twitch.tv', 'tiktok.com'];
export const driven = url => { const u = new URL(url), d = u.hostname; return u.protocol === 'https:' && (DRIVEN.some(x => d === x || d.endsWith('.' + x)) || d === 'tv.apple.com' || d === 'www.amazon.com' && u.pathname.startsWith('/gp/video/')) || d === 'localhost' && location.hostname === 'localhost'; };
export const find = id => { for (const r of ROWS) for (const i of r.items) if (i.id === id) return i; };

// ---- Free movies: the Internet Archive's search, public-domain titles only ----
const PALETTE = ['#7a3b22', '#23408e', '#6b2c4f', '#1f6f5c', '#8a5a2b', '#3a4a8c', '#8f1d2c', '#28415e'];
export async function movies(q) {
  const words = q.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  if (!words) return [];
  const query = `collection:(feature_films) AND mediatype:(movies) AND licenseurl:(*publicdomain*)` + ` AND title:(${words})`;
  const u = new URL('https://archive.org/advancedsearch.php');
  u.searchParams.set('q', query);
  for (const f of ['identifier', 'title', 'year']) u.searchParams.append('fl[]', f);
  u.searchParams.append('sort[]', 'downloads desc');
  u.searchParams.set('rows', '30'); u.searchParams.set('output', 'json');
  const { response } = await (await fetch(u)).json();
  return response.docs.map((d, i) => ({ id: 'ia:' + d.identifier, k: 'ia', ia: d.identifier, t: [d.title].flat()[0].slice(0, 80), s: d.year ? `Film, ${d.year}` : 'Film', c: PALETTE[i % 8], art: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}` }));
}
export async function stations(q) {
  for (const host of ['de1', 'de2', 'fi1']) try {
    const u = new URL(`https://${host}.api.radio-browser.info/json/stations/search`);
    for (const [k, v] of Object.entries({ name: q, limit: 30, order: 'clickcount', reverse: true, hidebroken: true, is_https: true })) u.searchParams.set(k, v);
    const list = await (await fetch(u, { signal: AbortSignal.timeout(7000) })).json();
    return list.filter(s => /^https:/.test(s.url_resolved)).map((s, i) => ({ id: 'radio:' + s.stationuuid, k: 'radio', t: s.name.trim().slice(0, 60), s: [s.countrycode, s.tags?.split(',')[0]].filter(Boolean).join(', ') || 'Radio', url: s.url_resolved, c: PALETTE[i % 8] }));
  } catch {}
  throw new Error('Radio search is not answering');
}
export async function youtube(q, key) {
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  for (const [k, v] of Object.entries({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 20, q, key })) u.searchParams.set(k, v);
  const r = await fetch(u), j = await r.json();
  if (!r.ok) throw new Error(j.error?.message?.replace(/<[^>]+>/g, '') || 'YouTube said no');
  const plain = s => new DOMParser().parseFromString(s, 'text/html').body.textContent;
  return j.items.map(i => ({ id: 'ytv:' + i.id.videoId, k: 'yt', v: i.id.videoId, t: plain(i.snippet.title), s: plain(i.snippet.channelTitle), c: '#b3221b', art: i.snippet.thumbnails.default.url }));
}

// ---- Turn any pasted link into something the TV can play ----
export function fromLink(text) {
  const m = String(text).match(/https?:\/\/\S+/); if (!m) return null;
  let u; try { u = new URL(m[0]); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, ''), parts = u.pathname.split('/').filter(Boolean);
  const ok = s => /^[\w-]{6,64}$/.test(s || '');
  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    const v = host === 'youtu.be' ? parts[0] : u.searchParams.get('v') || (['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : null);
    const list = u.searchParams.get('list');
    if (ok(v)) return { id: 'ytv:' + v, k: 'yt', v, t: 'YouTube video', s: 'Shared link', c: '#b3221b' };
    if (ok(list)) return { id: 'ytl:' + list, k: 'yt', list, t: 'YouTube playlist', s: 'Shared link', c: '#b3221b' };
  }
  if (host === 'twitch.tv' && parts[0]) return parts[0] === 'videos' && /^\d+$/.test(parts[1])
    ? { id: 'twv:' + parts[1], k: 'tw', video: parts[1], t: 'Twitch video', s: 'Shared link', c: '#6b2fb5' }
    : { id: 'tw:' + parts[0], k: 'tw', ch: parts[0], t: parts[0], s: 'Twitch', c: '#6b2fb5' };
  if (host === 'open.spotify.com') {
    const i = parts.findIndex(p => ['track', 'album', 'playlist', 'artist', 'episode', 'show'].includes(p));
    if (i >= 0 && /^\w{10,40}$/.test(parts[i + 1])) return { id: `sp:${parts[i]}/${parts[i + 1]}`, k: 'sp', uri: `${parts[i]}/${parts[i + 1]}`, t: `Spotify ${parts[i]}`, s: 'Shared link', c: '#1db954' };
  }
  if (host === 'vimeo.com' && /^\d+$/.test(parts[0])) return { id: 'vimeo:' + parts[0], k: 'vimeo', v: parts[0], h: parts[1], t: 'Vimeo video', s: 'Shared link', c: '#1480d8' };
  if (host === 'archive.org' && parts[0] === 'details' && parts[1]) return { id: 'ia:' + parts[1], k: 'ia', ia: parts[1], t: parts[1].replace(/[_-]/g, ' '), s: 'Internet Archive', c: '#7a3b22' };
  const name = decodeURIComponent(parts.at(-1) || host);
  if (/\.m3u$/i.test(u.pathname)) return { id: 'm3u:' + u.href, k: 'm3u', url: u.href, t: name, s: 'Channel list', c: '#1f6f5c' };
  if (/\.m3u8$/i.test(u.pathname)) return { id: 'hls:' + u.href, k: 'hls', url: u.href, t: host, s: 'Live stream', c: '#1f6f5c' };
  if (/\.(mp4|m4v|mov|webm)$/i.test(u.pathname)) return { id: 'file:' + u.href, k: 'file', url: u.href, t: name, s: 'Video', c: '#23408e' };
  if (/\.(mp3|aac|m4a|ogg|wav)$/i.test(u.pathname)) return { id: 'radio:' + u.href, k: 'radio', url: u.href, t: name, s: 'Audio', c: '#6b2c4f' };
  return { id: 'app:' + u.href, k: 'app', url: u.href, t: host, s: 'Web page', c: '#28415e' };
}
export function parseM3U(text) {
  const out = []; let t = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF')) t = line.slice(line.lastIndexOf(',') + 1).trim();
    else if (/^https:\/\//.test(line)) { out.push({ id: 'hls:' + line, k: 'hls', url: line, t: (t || 'Channel').slice(0, 50), s: 'My channel', c: PALETTE[out.length % 8] }); t = null; }
    if (out.length >= 200) break;
  }
  return out;
}
