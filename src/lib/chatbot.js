// Rule-based assistant. Every answer is built from actual live/cached data and saved app state.
// It never invents bus details, schedules, locations or announcements.
import {
  findBusByNumber,
  isBusAvailable,
  busMatchesLocation,
  matchingStop,
  prettyName,
  routeLabel,
  routeParts,
  formatDistance,
  formatDateTime,
  timeAgo,
} from './format.js';
import { distanceKm } from './geo.js';

const S = {
  en: {
    offline: 'Note: the live connection is not active. This uses the last data received at {time}.',
    noBus: 'I could not find a bus with that number in the current MVIT bus list.',
    available: 'Available',
    unavailable: 'Unavailable',
    moving: 'Moving',
    stopped: 'Stopped',
    lastUpdate: 'Last updated',
    position: 'Position',
    status: 'Status',
    route: 'Route',
    stops: 'Stops',
    distance: 'Distance from you',
    noPosition: 'No live position right now. Last report: {time}.',
    allotted: 'Your allotted bus is Bus {bus}.',
    askBusList: 'I can check a bus if you give its number (for example: "Bus 20"). Available buses: {list}.',
    etaNo: 'Arrival time (ETA) is not available. The MVIT feed does not publish route distance, speed limits or a timetable, and RideMap does not guess it.',
    eventsNo: 'No official event transportation is available. The MVIT feed does not publish event bus schedules, departure times or seats, so RideMap shows none.',
    occupancyNo: 'Live occupancy is not available. The MVIT feed has no passenger-count feed, so I cannot say how crowded a bus is. Bus {bus} capacity from the source is {cap} seats. Free seats and passenger count are not available.',
    noFences: 'You have no saved Geo-Fences yet. Open Geo-Fence to pin a location, pick a bus and save it.',
    fencesTitle: 'Your saved Geo-Fences:',
    altNone: 'No available bus covers {place} right now.',
    altCoveredOff: '{n} other bus(es) cover {place} but are not reporting live right now.',
    altTitle: 'Available buses covering {place}:',
    coversNone: 'No bus route covers {place} in the current data.',
    coversTitle: 'Buses whose route covers {place}:',
    noLocation: 'Location is off. Turn on location in the app (or set a manual pin on the Live Map) to find buses near you.',
    nearbyNone: 'No live bus positions near you right now.',
    nearbyTitle: 'Closest live buses to you:',
    unread: 'You have {n} unread alert(s). Open Smart Announcements to see them. Official college announcements are not published by the data source; only your Geo-Fence alerts and departure reminders are stored.',
    noBusSpecified: 'Tell me the bus number, for example "Bus 20", or ask about your allotted bus.',
    yourBus: 'Your allotted bus is Bus {bus}',
    help: 'I can help with bus locations, availability, routes and stops, alternatives for your boarding stop, nearby buses, Geo-Fences, notifications, occupancy and event buses. I only use live MVIT data and your saved RideMap data. What do you need?',
    live: 'live',
    cached: 'not live (cached)',
  },
  ta: {
    offline: 'குறிப்பு: நேரடி இணைப்பு இயக்கத்தில் இல்லை. {time} வரை கிடைத்த தகவல் பயன்படுத்தப்படுகிறது.',
    noBus: 'தற்போதைய MVIT பஸ் பட்டியலில் அந்த எண்ணுடன் பஸ் இல்லை.',
    available: 'கிடைக்கிறது',
    unavailable: 'கிடைக்கவில்லை',
    moving: 'நகருகிறது',
    stopped: 'நின்றுள்ளது',
    lastUpdate: 'கடைசி புதுப்பிப்பு',
    position: 'இருப்பிடம்',
    status: 'நிலை',
    route: 'வழி',
    stops: 'நிறுத்தங்கள்',
    distance: 'உங்களிடமிருந்து தூரம்',
    noPosition: 'இப்போது நேரடி இருப்பிடம் இல்லை. கடைசி அறிக்கை: {time}.',
    allotted: 'உங்கள் ஒதுக்கப்பட்ட பஸ்: பஸ் {bus}.',
    askBusList: 'பஸ் எண்ணைச் சொன்னால் நான் பார்க்கிறேன் (எ.கா. "Bus 20"). கிடைக்கும் பஸ்கள்: {list}.',
    etaNo: 'வருகை நேரம் (ETA) கிடைக்கவில்லை. MVIT தகவல் மூலம் வழி தூரம் அல்லது நேர அட்டவணையை வெளியிடவில்லை; RideMap ஊகிக்காது.',
    eventsNo: 'அதிகாரப்பூர்வ நிகழ்வு போக்குவரத்து தகவல் இல்லை. MVIT தகவல் மூலம் நிகழ்வு பஸ் அட்டவணை, புறப்பாடு நேரம் அல்லது இருக்கைகளை வெளியிடவில்லை.',
    occupancyNo: 'நேரடி நிரப்பு தகவல் கிடைக்கவில்லை. MVIT தகவல் மூலத்தில் பயணிகள் எண்ணிக்கை இல்லை. பஸ் {bus} கொள்ளளவு {cap} இருக்கைகள் (மூலத்திலிருந்து). காலி இருக்கைகள் எண்ணிக்கை கிடைக்கவில்லை.',
    noFences: 'இன்னும் சேமித்த ஜியோ-ஃபென்ஸ் இல்லை. ஜியோ-ஃபென்ஸ் பக்கத்தில் இடத்தைக் குறித்து, பஸ்ஸைத் தேர்ந்து சேமிக்கவும்.',
    fencesTitle: 'உங்கள் ஜியோ-ஃபென்ஸ்கள்:',
    altNone: 'இப்போது {place}-ஐ உள்ளடக்கிய கிடைக்கும் பஸ் இல்லை.',
    altCoveredOff: '{n} பிற பஸ்கள் {place}-ஐ உள்ளடக்குகின்றன, ஆனால் நேரடி தகவல் இல்லை.',
    altTitle: '{place}-ஐ உள்ளடக்கிய கிடைக்கும் பஸ்கள்:',
    coversNone: 'தற்போதைய தகவலில் {place}-ஐ எந்த பஸ் வழியும் உள்ளடக்கவில்லை.',
    coversTitle: '{place}-ஐ உள்ளடக்கிய பஸ்கள்:',
    noLocation: 'இருப்பிடம் நிறுத்தத்தில் உள்ளது. அருகிலுள்ள பஸ்களைக் காண இருப்பிடத்தை இயக்கவும் அல்லது வரைபடத்தில் இருப்பிடத்தை அமைக்கவும்.',
    nearbyNone: 'இப்போது அருகில் நேரடி பஸ் இருப்பிடங்கள் இல்லை.',
    nearbyTitle: 'உங்களுக்கு அருகிலுள்ள நேரடி பஸ்கள்:',
    unread: '{n} படிக்காத அறிவிப்பு உள்ளன. அறிவிப்புகள் பக்கத்தில் பார்க்கவும். அதிகாரப்பூர்வ கல்லூரி அறிவிப்புகள் தகவல் மூலத்தில் இல்லை; உங்கள் ஜியோ-ஃபென்ஸ் அறிவிப்புகளும் நினைவூட்டல்களும் மட்டுமே சேமிக்கப்படும்.',
    noBusSpecified: 'பஸ் எண்ணைச் சொல்லவும் (எ.கா. "Bus 20") அல்லது உங்கள் பஸ் பற்றி கேட்கவும்.',
    yourBus: 'உங்கள் ஒதுக்கப்பட்ட பஸ்: பஸ் {bus}',
    help: 'பஸ் இருப்பிடம், கிடைக்கும் தன்மை, வழிகள் மற்றும் நிறுத்தங்கள், மாற்று பஸ்கள், அருகிலுள்ள பஸ்கள், ஜியோ-ஃபென்ஸ், அறிவிப்புகள், நிரப்பு மற்றும் நிகழ்வு பஸ்கள் பற்றி உதவ முடியும். நேரடி MVIT தகவல் மற்றும் சேமித்த RideMap தகவலை மட்டுமே பயன்படுத்துகிறேன்.',
    live: 'நேரடி',
    cached: 'நேரடி இல்லை (சேமிப்பு)',
  },
};

function fmt(str, vars) {
  let out = str;
  for (const [k, v] of Object.entries(vars || {})) out = out.split(`{${k}}`).join(String(v));
  return out;
}

function extractBusNo(text) {
  const m = /(?:bus|பஸ்)\s*(?:no\.?|number|எண்)?\s*0?(\d{1,2})\b/i.exec(text);
  if (m) return m[1];
  const only = /^\s*0?(\d{1,2})\s*$/.exec(text);
  if (only) return only[1];
  return null;
}

function describeBus(bus, ctx, L) {
  const { lang, location, now, connection } = ctx;
  const available = isBusAvailable(bus, now);
  const parts = [];
  parts.push(`${L.route}: ${routeLabel(bus)}`);
  parts.push(`${L.status}: ${available ? L.available : L.unavailable}`);
  if (available) {
    const d = location.coords ? distanceKm(location.coords, { lat: bus.lat, lon: bus.lon }) : null;
    const moving = Number(bus.speed) > 0;
    parts.push(`${L.position}: ${bus.lat.toFixed(5)}, ${bus.lon.toFixed(5)} (${connection === 'live' ? L.live : L.cached})`);
    parts.push(`${L.lastUpdate}: ${formatDateTime(bus.systemTime * 1000, lang)} (${timeAgo(bus.systemTime * 1000, lang, now)})`);
    parts.push(`${L.moving}: ${moving ? `${L.moving} (${bus.speed} km/h)` : L.stopped}`);
    if (d !== null) parts.push(`${L.distance}: ${formatDistance(d)}`);
  } else {
    parts.push(L.noPosition.replace('{time}', bus.systemTime ? formatDateTime(bus.systemTime * 1000, lang) : '—'));
  }
  const stops = (bus.stops || []).map((s) => prettyName(s.name));
  if (stops.length) {
    const shown = stops.slice(0, 12);
    parts.push(`${L.stops} (${stops.length}): ${shown.join(' → ')}${stops.length > shown.length ? ' → …' : ''}`);
  }
  return `🚌 Bus ${bus.busNo}\n- ${parts.join('\n- ')}`;
}

export function buildChatReply(rawText, ctx) {
  const text = String(rawText || '').trim();
  if (!text) return ctx.t('chat.greeting');
  const lower = text.toLowerCase();
  const lang = ctx.lang === 'ta' ? 'ta' : 'en';
  const L = S[lang];
  const { t, buses, state, now, connection, snapshotAt } = ctx;
  const has = (re) => re.test(lower);
  const profile = state.profile;
  const allottedNo = profile.allottedBus;
  const boarding = profile.boardingLocation || '';

  const offlinePrefix =
    connection !== 'live' ? `⚠ ${fmt(L.offline, { time: snapshotAt ? formatDateTime(snapshotAt, lang) : '—' })}\n\n` : '';
  const wrap = (body) => offlinePrefix + body;

  if (has(/^(hi|hello|hey|vanakkam)\b|வணக்கம்/)) {
    return `${t('chat.greeting')}\n\n${L.help}`;
  }

  // Geo-Fence list
  if (has(/geofence|geo[- ]?fence|fence|ஜியோ|பென்ஸ்/)) {
    const fences = state.geofences || [];
    if (fences.length === 0) return wrap(L.noFences);
    const lines = fences.map((f) => {
      const bus = findBusByNumber(buses, f.busNo);
      let stateText = '';
      if (bus && isBusAvailable(bus, now)) {
        const d = distanceKm({ lat: bus.lat, lon: bus.lon }, f);
        if (d !== null) {
          stateText = d <= f.radius / 1000 ? ` (${t('geofence.inside')})` : ` (${t('geofence.outside')}, ${formatDistance(d)})`;
        }
      }
      return `• ${f.label || t('geofence.defaultLabel')} — Bus ${f.busNo} — radius ${f.radius} m — ${f.enabled ? t('geofence.alertOn') : t('geofence.alertOff')}${stateText}`;
    });
    return wrap(`${L.fencesTitle}\n${lines.join('\n')}`);
  }

  // Alternative buses
  if (has(/alternative|alternate|another bus|other bus|backup|மாற்று/)) {
    if (!boarding) return wrap(t('profile.notSet'));
    const covering = buses.filter((b) => busMatchesLocation(b, boarding) && b.busNo !== allottedNo);
    const availableOnes = covering.filter((b) => isBusAvailable(b, now));
    const allotted = findBusByNumber(buses, allottedNo);
    const allottedNote = allotted
      ? `${L.yourBus.replace('{bus}', allotted.busNo)} — ${isBusAvailable(allotted, now) ? L.available : L.unavailable}.`
      : '';
    if (availableOnes.length === 0) {
      return wrap(
        [allottedNote, `${L.altNone.replace('{place}', boarding)} ${fmt(L.altCoveredOff, { n: covering.length, place: boarding })}`]
          .filter(Boolean)
          .join('\n')
      );
    }
    const lines = availableOnes.map((b) => `• Bus ${b.busNo} — ${routeLabel(b)} — ${L.available}`);
    return wrap([allottedNote, `${L.altTitle.replace('{place}', boarding)}`, ...lines, '', t('alt.advice')].filter(Boolean).join('\n'));
  }

  // Arrival / ETA
  if (has(/arrival|eta|when will|when does|what time.*(reach|arrive|come)|எப்போது|வருகை|எத்தனை மணிக்கு/)) {
    const no = extractBusNo(text);
    const bus = no ? findBusByNumber(buses, no) : findBusByNumber(buses, allottedNo);
    const extra = bus ? `\n\n${describeBus(bus, ctx, L)}` : '';
    return wrap(L.etaNo + extra);
  }

  // Events
  if (has(/event|function|symposium|sports day|workshop|விழா|நிகழ்வு/)) {
    return wrap(L.eventsNo);
  }

  // Occupancy
  if (has(/crowd|occupanc|how full|free seat|available seat|passenger|கூட்ட|நிரம்ப|இருக்கை/)) {
    const no = extractBusNo(text);
    const bus = findBusByNumber(buses, no || allottedNo);
    const cap = bus && Number.isFinite(bus.seatCount) ? bus.seatCount : null;
    const body = fmt(L.occupancyNo, { bus: bus ? bus.busNo : (no || allottedNo), cap: cap !== null ? cap : t('status.notAvailable') });
    return wrap(body);
  }

  // Nearby buses
  if (has(/nearby|near me|closest|around me|அருகில்|அருகிலுள்ள/)) {
    if (!ctx.location.coords) return wrap(L.noLocation);
    const live = buses.filter((b) => isBusAvailable(b, now) && Number.isFinite(b.lat) && Number.isFinite(b.lon));
    const withDist = live
      .map((b) => ({ b, d: distanceKm(ctx.location.coords, { lat: b.lat, lon: b.lon }) }))
      .filter((x) => x.d !== null)
      .sort((x, y) => x.d - y.d)
      .slice(0, 4);
    if (withDist.length === 0) return wrap(L.nearbyNone);
    const lines = withDist.map(
      ({ b, d }) =>
        `• Bus ${b.busNo} — ${formatDistance(d)} — ${routeLabel(b)} — ${Number(b.speed) > 0 ? L.moving : L.stopped} — ${L.available}`
    );
    return wrap(`${L.nearbyTitle}\n${lines.join('\n')}`);
  }

  // Which bus covers my location
  if (has(/which bus|what bus|cover|my (boarding )?(location|stop|place)|எந்த பஸ்|உள்ளடக்க/)) {
    if (!boarding) return wrap(`${t('profile.notSet')}. ${L.noBusSpecified}`);
    const covering = buses.filter((b) => busMatchesLocation(b, boarding));
    if (covering.length === 0) return wrap(L.coversNone.replace('{place}', boarding));
    const lines = covering.map((b) => {
      const stop = matchingStop(b, boarding);
      return `• Bus ${b.busNo}${b.busNo === allottedNo ? ` (${t('routes.allottedBadge')})` : ''} — ${routeLabel(b)} — ${isBusAvailable(b, now) ? L.available : L.unavailable}${stop ? ` — ${t('stops')}: ${prettyName(stop.name)}` : ''}`;
    });
    return wrap(`${L.coversTitle.replace('{place}', boarding)}\n${lines.join('\n')}`);
  }

  // Notifications / announcements
  if (has(/notification|announce|unread|alert|அறிவிப்பு/)) {
    const unread = (state.notifications || []).filter((n) => !n.read).length;
    return wrap(fmt(L.unread, { n: unread }));
  }

  // Availability / where is my bus / specific bus
  if (has(/available|availability|where|my bus|location|status|track|என் பஸ்|எங்கே|கிடைக்க|நிலை/)) {
    const no = extractBusNo(text);
    const targetNo = no || allottedNo;
    const bus = findBusByNumber(buses, targetNo);
    if (!bus) {
      if (no) return wrap(L.noBus);
      return wrap(allottedNo ? L.yourBus.replace('{bus}', allottedNo) + '\n\n' + L.noBusSpecified : L.noBusSpecified);
    }
    const prefix = !no && allottedNo ? L.allotted.replace('{bus}', allottedNo) + '\n\n' : '';
    return wrap(prefix + describeBus(bus, ctx, L));
  }

  // Route / stops / timing for a bus
  if (has(/route|stop|timing|schedule|timetable|வழி|நிறுத்தம்|நேரம்|timetable/)) {
    const no = extractBusNo(text);
    const targetNo = no || allottedNo;
    const bus = findBusByNumber(buses, targetNo);
    if (!bus) return wrap(no ? L.noBus : L.noBusSpecified);
    const extra = has(/timing|schedule|timetable|நேரம்/) ? `\n\n${L.etaNo}` : '';
    return wrap(describeBus(bus, ctx, L) + extra);
  }

  // A bare bus number or "Bus NN" mention
  const no = extractBusNo(text);
  if (no) {
    const bus = findBusByNumber(buses, no);
    if (!bus) return wrap(L.noBus);
    return wrap(describeBus(bus, ctx, L));
  }

  const availableNos = buses.filter((b) => isBusAvailable(b, now)).map((b) => b.busNo).sort();
  return wrap(
    `${L.help}\n\n${L.askBusList.replace('{list}', availableNos.length ? availableNos.join(', ') : '—')}`
  );
}
