/**
 * ZENITHS AI — Offline Roadside & Vigilance Helper
 * 100% on-device, zero network required. Provides instant guides, GPS coords,
 * emergency call shortcuts, and Google Maps / geo: search links.
 */

const ROADSIDE_DATA = {
  tire: {
    title: 'Flat Tire',
    mapQuery: 'tire repair shop near me',
    steps: [
      'Slow down smoothly, hazard lights on, pull onto flat firm shoulder.',
      'Set parking brake and place warning triangle behind the car.',
      'Loosen lug nuts 1/2 turn before jacking; lift at reinforced pinch weld.',
      'Swap to spare, hand-tighten in a star pattern, lower car, then torque tight.',
      'If no spare or unsafe roadside, tap Open Maps or call highway help.'
    ]
  },
  fuel: {
    title: 'Out of Fuel / Charge',
    mapQuery: 'petrol pump EV charging station near me',
    steps: [
      'Turn off A/C and non-essential electronics to extend remaining range.',
      'Coast safely off the lane with hazard lights on.',
      'If EV: check nearby DC fast chargers via Open Maps below.',
      'If empty on highway: stay behind guardrail and call 1033 (NHAI) or 112.'
    ]
  },
  jumpstart: {
    title: 'Jumpstart / Dead Battery',
    mapQuery: 'car battery service near me',
    steps: [
      'Park helper car close (not touching). Both cars OFF.',
      'Connect RED (+) to dead battery (+), then RED (+) to good battery (+).',
      'Connect BLACK (-) to good battery (-), then BLACK (-) to bare unpainted metal on dead car.',
      'Start good car, wait 2 min, then start dead car. Remove cables in reverse order.'
    ]
  },
  towing: {
    title: 'Towing & Recovery',
    mapQuery: 'towing service center near me',
    steps: [
      'Move clear of traffic and turn on hazard lights.',
      'Copy your GPS coordinates below to share with the tow operator.',
      'Put automatic cars in Neutral before winching onto a flatbed.',
      'Use 1033 (Highway Helpline) or 112 for immediate emergency assistance.'
    ]
  },
  overheat: {
    title: 'Engine Overheating',
    mapQuery: 'car mechanic workshop near me',
    steps: [
      'Turn A/C OFF and turn cabin heater ON full to pull heat from the engine.',
      'Pull over safely and shut the engine OFF immediately.',
      'NEVER open the radiator cap while hot — wait at least 30 minutes.',
      'Check coolant level once cool; call towing if steam or leaks continue.'
    ]
  },
  drowsy: {
    title: 'Feeling Drowsy',
    mapQuery: 'rest stop cafe near me',
    steps: [
      'Pull over at the next safe rest area or brightly lit fuel station.',
      'Take a 15–20 minute power nap (coffee takes ~20 min to kick in).',
      'Switch on Monitor tab to keep eye-closure & head-turn alerts active.'
    ]
  },
  emergency: {
    title: 'Emergency Help',
    mapQuery: 'hospital police station near me',
    steps: [
      'Call 112 (All-in-one Emergency) or 1033 (National Highway Helpline).',
      'Copy your live GPS coordinates below and read them to the operator.',
      'Stay visible behind barriers away from moving lanes.'
    ]
  }
};

function matchOfflineIntent(input) {
  const q = (input || '').toLowerCase();
  if (/tire|tyre|puncture|flat|wheel/.test(q)) return ROADSIDE_DATA.tire;
  if (/fuel|gas|petrol|diesel|ev|charg|empty|range/.test(q)) return ROADSIDE_DATA.fuel;
  if (/jump|battery|dead|start|crank/.test(q)) return ROADSIDE_DATA.jumpstart;
  if (/tow|breakdown|stuck|service|recover/.test(q)) return ROADSIDE_DATA.towing;
  if (/heat|steam|smoke|coolant|temp|radiator|engine/.test(q)) return ROADSIDE_DATA.overheat;
  if (/sleep|drows|tired|nap|rest|cafe|coffee|monitor/.test(q)) return ROADSIDE_DATA.drowsy;
  if (/crash|accident|hurt|injur|police|ambulance|112|1033|sos|help|location|gps|map/.test(q)) return ROADSIDE_DATA.emergency;
  return {
    title: 'Offline Assistant',
    mapQuery: q.trim() || 'service center near me',
    steps: [
      'Try asking about: flat tire, out of fuel, jumpstart, towing, overheating, drowsy, or emergency.',
      'Tap Open Maps below to search "' + (q.trim() || 'service center near me') + '" with your GPS.'
    ]
  };
}

function openMapSearch(query, coords) {
  const q = encodeURIComponent(query);
  const url = coords
    ? `https://www.google.com/maps/search/${q}/@${coords.lat},${coords.lng},14z`
    : `https://www.google.com/maps/search/${q}`;
  window.open(url, '_blank', 'noopener');
}

window.ROADSIDE_DATA = ROADSIDE_DATA;
window.matchOfflineIntent = matchOfflineIntent;
window.openMapSearch = openMapSearch;
