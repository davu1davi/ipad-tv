// Everything on the shelves. Used by the TV and by the remotes, so ids must match.
// k = how it plays: app (opens the service), hls, yt, tw, ia (Internet Archive), radio, game, scene
const app = (t, url, c, s) => ({ id: 'app:' + t, k: 'app', t, url, c, s });
const live = (t, url, c, s) => ({ id: 'hls:' + t, k: 'hls', t, url, c, s });
const yt = (t, ch, c, s) => ({ id: 'yt:' + ch, k: 'yt', t, list: 'UU' + ch.slice(2), c, s });
const tw = (t, ch, c, s) => ({ id: 'tw:' + ch, k: 'tw', t, ch, c, s });
const radio = (t, url, c, s) => ({ id: 'radio:' + t, k: 'radio', t, url, c, s });
const film = (ia, t, y, c) => ({ id: 'ia:' + ia, k: 'ia', ia, t, s: y ? `Film, ${y}` : 'Classic comedy', c, art: 'https://archive.org/services/img/' + ia });
const soma = (t, key, c, s) => radio(t, `https://ice1.somafm.com/${key}-128-mp3`, c, s);

export const ROWS = [
  { id: 'live', t: 'Live TV', items: [
    live('ABC News Live', 'https://abcnews-streams.akamaized.net/hls/live/2023560/abcnewshudson1/master.m3u8', '#1c4fd6', 'US news, around the clock'),
    live('Red Bull TV', 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8', '#c8102e', 'Surf, bikes, climbing, music'),
    live('Al Jazeera', 'https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8', '#e39a1f', 'World news in English'),
    live('PBS Kids', 'https://livestream.pbskids.org/out/v1/14507d931bbe48a69287e4850e53443c/est.m3u8', '#2f9e44', 'Cartoons for the little ones'),
    live('France 24', 'https://live.france24.com/hls/live/2037218/F24_EN_HI_HLS/master_5000.m3u8', '#00a3dd', 'World news in English'),
    live('Bloomberg', 'https://www.bloomberg.com/media-manifest/streams/us.m3u8', '#26222b', 'Markets and business'),
    live('Fox Weather', 'https://247wlive.foxweather.com/stream/index.m3u8', '#0b5ea8', 'Storms and forecasts'),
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
  { id: 'apps', t: 'Streaming apps', items: [
    app('Netflix', 'https://www.netflix.com/browse', '#c40812', 'Series, films, games'),
    app('Disney+', 'https://www.disneyplus.com/home', '#0d3f8f', 'Disney, Pixar, Marvel, Star Wars'),
    app('Prime Video', 'https://www.primevideo.com', '#1480d8', 'Films, series, live sport'),
    app('HBO Max', 'https://play.hbomax.com', '#1b1b24', 'HBO, Warner Bros., DC'),
    app('Hulu', 'https://www.hulu.com/hub/home', '#17a861', 'Next-day TV and originals'),
    app('Apple TV', 'https://tv.apple.com', '#2b2b2e', 'Apple originals and rentals'),
    app('YouTube', 'https://www.youtube.com', '#e0231c', 'The full app, signed in'),
    app('Peacock', 'https://www.peacocktv.com/watch/home', '#d9a400', 'NBC, Bravo, live sport'),
    app('Paramount+', 'https://www.paramountplus.com/home/', '#0a5cff', 'CBS, Nickelodeon, UEFA'),
    app('Tubi', 'https://tubitv.com', '#7a2be0', 'Free films and TV'),
    app('Pluto TV', 'https://pluto.tv/live-tv', '#23202e', 'Hundreds of free live channels'),
    app('Roku Channel', 'https://therokuchannel.roku.com', '#6b2c91', 'Free films and live TV'),
    app('YouTube TV', 'https://tv.youtube.com', '#cc2b2b', 'Live TV and DVR'),
    app('Crunchyroll', 'https://www.crunchyroll.com', '#ef7421', 'Anime'),
    app('ESPN', 'https://www.espn.com/watch/', '#b9121b', 'Live sport'),
    app('Sling TV', 'https://watch.sling.com', '#1f6fe0', 'Live TV'),
    app('Fubo', 'https://www.fubo.tv/home', '#e8501f', 'Live sport and TV'),
    app('Philo', 'https://www.philo.com', '#2f57d6', 'Live TV and DVR'),
    app('Plex', 'https://app.plex.tv', '#c98a0a', 'Your library and free TV'),
    app('PBS', 'https://www.pbs.org/shows', '#2638c4', 'Nature, Nova, Frontline'),
    app('Discovery+', 'https://www.discoveryplus.com', '#2b5cd0', 'Food, home, true crime'),
    app('Starz', 'https://www.starz.com', '#14444a', 'Series and films'),
    app('MGM+', 'https://www.mgmplus.com', '#a8802c', 'Series and films'),
    app('AMC+', 'https://www.amcplus.com', '#33363d', 'The Walking Dead and more'),
    app('Shudder', 'https://www.shudder.com', '#8f1420', 'Horror'),
    app('MUBI', 'https://mubi.com', '#1547c9', 'Hand-picked cinema'),
    app('BritBox', 'https://www.britbox.com', '#1b2a63', 'British TV'),
    app('Kanopy', 'https://www.kanopy.com', '#d65a1e', 'Free with a library card'),
    app('Hoopla', 'https://www.hoopladigital.com', '#1597c9', 'Free with a library card'),
    app('ViX', 'https://vix.com', '#f0561d', 'En español, gratis'),
    app('Globoplay', 'https://globoplay.globo.com', '#e5322d', 'Novelas, séries, futebol'),
    app('Viki', 'https://www.viki.com', '#1f7fe8', 'K-dramas'),
    app('DAZN', 'https://www.dazn.com', '#1a1d21', 'Boxing and football'),
    app('NBA', 'https://www.nba.com/watch', '#1d428a', 'League Pass and highlights'),
    app('MLB.TV', 'https://www.mlb.com/tv', '#13315c', 'Baseball'),
    app('NFL+', 'https://www.nfl.com/plus/', '#16356e', 'Football'),
    app('Spotify', 'https://open.spotify.com', '#1a9e4b', 'Music and podcasts'),
    app('Apple Music', 'https://music.apple.com', '#e8334f', 'Music'),
    app('TikTok', 'https://www.tiktok.com', '#1b1a20', 'Short videos'),
    app('Instagram', 'https://www.instagram.com/reels/', '#c43a78', 'Reels'),
    app('Kick', 'https://kick.com', '#257a1c', 'Live streamers'),
    app('Xbox Cloud', 'https://www.xbox.com/play', '#197a19', 'Console games in the browser'),
    app('GeForce Now', 'https://play.geforcenow.com', '#4f8a00', 'PC games in the browser'),
    app('Amazon Luna', 'https://luna.amazon.com', '#7b3ff2', 'Cloud games'),
  ] },
  { id: 'games', t: 'Games', items: [
    { id: 'game:hockey', k: 'game', g: 'hockey', t: 'Air Hockey', c: '#1f8fd1', s: '1 or 2 players. Your phone is the mallet.' },
    { id: 'game:trails', k: 'game', g: 'trails', t: 'Light Trails', c: '#ff5a3c', s: 'Up to 4. Swipe to turn, never touch a line.' },
    { id: 'game:tanks', k: 'game', g: 'tanks', t: 'Tank Yard', c: '#3d8f5f', s: 'Up to 4. Shots bounce once.' },
    { id: 'game:quiz', k: 'game', g: 'quiz', t: 'Quick Quiz', c: '#e8a21c', s: 'Everyone answers on their own phone.' },
    { id: 'game:sketch', k: 'game', g: 'sketch', t: 'Sketch It', c: '#e8669f', s: 'One draws, the rest guess.' },
  ] },
  { id: 'youtube', t: 'YouTube channels', items: [
    yt('MrBeast', 'UCX6OQ3DkcsbYNE6H8uQQuVA', '#1b9fd8', 'Newest videos'),
    yt('Mark Rober', 'UCY1kMZp36IQSyNx_9h4mpCg', '#2a7de1', 'Engineering for fun'),
    yt('Lofi Girl', 'UCSJ4gkVC6NrvII8umztf0Ow', '#6b4c9a', 'Beats to relax to'),
    yt('Kurzgesagt', 'UCsXVk37bltHxD1rDPwtNM8Q', '#0f8b8d', 'Big ideas, animated'),
    yt('Dude Perfect', 'UCRijo3ddMTht_IHyNSNXpNQ', '#1c56b8', 'Trick shots'),
    yt('First We Feast', 'UCPD_bxCRGpmmeQcbe2kpPaA', '#c92a1a', 'Hot Ones'),
    yt('MKBHD', 'UCBJycsmduvYEL83R_U4JriQ', '#a8141c', 'Tech reviews'),
    yt('Veritasium', 'UCHnyfMqiRRG1u-2MsSQLbXA', '#2f6f9f', 'Science'),
    yt('Nat Geo', 'UCpVm7bg6pXKo1Pr6k5kxG9A', '#d9a514', 'Animals and places'),
    yt('Red Bull', 'UCblfuW_4rakIf2h6aqANefA', '#16305e', 'Action sport'),
    yt('Babish', 'UCJHA_jMfCvEnv-3kRjTCQXw', '#7a3b22', 'Cooking from films'),
    yt('Gordon Ramsay', 'UCIEv3lZ_tNXHzL3ox-_uUGQ', '#33383d', 'Cooking'),
    yt('NBA', 'UCWJ2lWNubArHWmf3FIHbfcQ', '#1d428a', 'Highlights'),
    yt('NFL', 'UCDVYQ4Zhbm3S2dlz7P1GBDg', '#16356e', 'Highlights'),
    yt('SNL', 'UCqFzWxSCi39LnW1JKFR3efg', '#b5651d', 'Sketches'),
    yt('Tonight Show', 'UC8-Th83bH_thdKZDJCrn88g', '#23408e', 'Interviews and games'),
    yt('NPR Music', 'UC4eYXhJI4-7wSWc8UNRwD4A', '#7d2f3b', 'Tiny Desk concerts'),
    yt('Monstercat', 'UCJ6td3C9QlPO9O_J5dF4ZzA', '#2b2d31', 'Electronic music'),
    yt('TED', 'UCAuUUnT6oDeKwE6v1NGQxug', '#d6281a', 'Talks'),
    yt('NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ', '#123b7a', 'Space'),
    yt('SmarterEveryDay', 'UC6107grRI4m0o2-emgoDnAA', '#3a6b35', 'How things work'),
  ] },
  { id: 'movies', t: 'Free movies', items: [ // public domain, streamed by the Internet Archive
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
  { id: 'radio', t: 'Music and radio', items: [
    soma('Groove Salad', 'groovesalad', '#4f9e3a', 'Chilled beats'),
    soma('Indie Pop Rocks', 'indiepop', '#e0567a', 'Indie'),
    radio('Radio Paradise', 'https://stream.radioparadise.com/mp3-128', '#2f7d6d', 'Eclectic rock, no ads'),
    radio('KEXP', 'https://kexp-mp3-128.streamguys1.com/kexp128.mp3', '#e8a21c', 'Seattle, new music'),
    soma('Secret Agent', 'secretagent', '#8f1d2c', 'Spy lounge'),
    soma('Left Coast 70s', 'seventies', '#d9742b', 'Mellow 70s'),
    soma('Underground 80s', 'u80s', '#b03fb5', 'Synth pop and new wave'),
    soma('Heavyweight Reggae', 'reggae', '#2f8f4e', 'Ska, rocksteady, reggae'),
    soma('Seven Inch Soul', '7soul', '#a8521f', 'Vintage soul 45s'),
    soma('Beat Blender', 'beatblender', '#2b6cb0', 'Deep house'),
    soma('DEF CON', 'defcon', '#2e3b2f', 'Hacking music'),
    soma('Bossa Beyond', 'bossa', '#1f9e8f', 'Bossa nova, samba'),
    soma('Lush', 'lush', '#7a6bb0', 'Dreamy vocals'),
    soma('Fluid', 'fluid', '#1c7f9e', 'Instrumental hip hop'),
    soma('Boot Liquor', 'bootliquor', '#8a5a2b', 'Americana'),
    soma('Drone Zone', 'dronezone', '#28415e', 'Ambient, for sleeping'),
    soma('Sonic Universe', 'sonicuniverse', '#5a3e85', 'Modern jazz'),
    radio('FIP', 'https://icecast.radiofrance.fr/fip-midfi.mp3', '#d6336c', 'Paris, everything'),
    radio('NPR', 'https://npr-ice.streamguys1.com/live.mp3', '#2b5fa8', 'US news and talk'),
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
  { id: 'scenes', t: 'Scenes', items: [
    { id: 'scene:newyear', k: 'scene', g: 'newyear', t: 'New Year', c: '#b8860b', s: 'Counts down to midnight. Tap a phone for fireworks.' },
    { id: 'scene:fire', k: 'scene', g: 'fire', t: 'Fireplace', c: '#c2410c', s: 'Crackling logs' },
    { id: 'scene:rain', k: 'scene', g: 'rain', t: 'Rainy Window', c: '#2b5a78', s: 'City lights through the rain' },
    { id: 'scene:clock', k: 'scene', g: 'clock', t: 'Big Clock', c: '#1d6b68', s: 'The time, from across the room' },
    { id: 'scene:photos', k: 'scene', g: 'photos', t: 'Photos', c: '#8c4a6b', s: 'Pictures sent from your phones' },
  ] },
];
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
