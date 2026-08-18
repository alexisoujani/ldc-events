import { getStore } from '@netlify/blobs';

const KEY = 'state';

const SEED_STORES = [
  { id: 'bonnyrigg',    name: 'Bonnyrigg Plaza',        region: 'Head Office', area: 'Eddie Te-Lai' },
  { id: 'burwood',      name: 'Westfield Burwood',      region: 'Head Office', area: 'Christina Cao' },
  { id: 'castle',       name: 'Castle Towers',          region: 'Head Office', area: 'Christina Cao' },
  { id: 'charlestown',  name: 'Charlestown Square',     region: 'Newcastle',   area: 'Luke Bohling' },
  { id: 'chatswood',    name: 'Westfield Chatswood',    region: 'Head Office', area: 'Christina Cao' },
  { id: 'coolangatta',  name: 'The Strand Coolangatta', region: 'Queensland',  area: 'Jack Suzor' },
  { id: 'dapto',        name: 'Dapto Mall',             region: 'Keegan',      area: 'Casey Greig' },
  { id: 'eastgardens',  name: 'Westfield East Gardens', region: 'Leon',        area: 'Hiddy Dinkha' },
  { id: 'bexley',       name: 'Forest Road Bexley',     region: 'Leon',        area: 'Hiddy Dinkha' },
  { id: 'glendale',     name: 'Glendale City Centre',   region: 'Newcastle',   area: 'Luke Bohling' },
  { id: 'hornsby',      name: 'Westfield Hornsby',      region: 'Hornsby',     area: 'Luke Bohling' },
  { id: 'kotara',       name: 'Westfield Kotara',       region: 'Newcastle',   area: 'Luke Bohling' },
  { id: 'liverpoolwf',  name: 'Westfield Liverpool',    region: 'Head Office', area: 'Eddie Te-Lai' },
  { id: 'macarthur',    name: 'Macarthur Square',       region: 'Head Office', area: 'Vince Borg' },
  { id: 'macquarie',    name: 'Macquarie Centre',       region: 'Head Office', area: 'Christina Cao' },
  { id: 'marrickville', name: 'Marrickville',           region: 'Leon',        area: 'Hiddy Dinkha' },
  { id: 'moorest',      name: 'Moore Street Liverpool', region: 'Head Office', area: 'Eddie Te-Lai' },
  { id: 'parramatta',   name: 'Westfield Parramatta',   region: 'Head Office', area: 'Vince Borg' },
  { id: 'penrith',      name: 'Westfield Penrith',      region: 'Head Office', area: 'Vince Borg' },
  { id: 'roselands',    name: 'HomeCo Roselands',       region: 'Leon',        area: 'Hiddy Dinkha' },
  { id: 'shellharbour', name: 'Stockland Shellharbour', region: 'Keegan',      area: 'Casey Greig' },
  { id: 'topryde',      name: 'Top Ryde City',          region: 'Head Office', area: 'Christina Cao' },
  { id: 'tuggerah',     name: 'Westfield Tuggerah',     region: 'Head Office', area: 'Christina Cao' },
  { id: 'warrawong',    name: 'Warrawong Plaza',        region: 'Keegan',      area: 'Casey Greig' },
  { id: 'westpoint',    name: 'Westpoint Blacktown',    region: 'Head Office', area: 'Vince Borg' },
  { id: 'wetherill',    name: 'Stockland Wetherill Park', region: 'Head Office', area: 'Eddie Te-Lai' }
];

const EMPTY = { stores: SEED_STORES, events: [], claims: [] };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
  });
}

function roleFor(pass) {
  const admin = process.env.ADMIN_PASSWORD;
  const manager = process.env.MANAGER_PASSWORD;
  if (admin && pass === admin) return 'admin';
  if (manager && pass === manager) return 'manager';
  return null;
}

async function readState(blobs) {
  const saved = await blobs.get(KEY, { type: 'json' });
  if (!saved) return { ...EMPTY };
  return {
    stores: saved.stores?.length ? saved.stores : SEED_STORES,
    events: saved.events || [],
    claims: saved.claims || []
  };
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Could not read that request.' }, 400);
  }

  const role = roleFor(body.password);
  if (!role) return json({ error: 'That password is not recognised.' }, 401);

  const needsAdmin = ['saveEvent', 'deleteEvent', 'saveStores'];
  if (needsAdmin.includes(body.action) && role !== 'admin') {
    return json({ error: 'Only Head Office can change events.' }, 403);
  }

  const blobs = getStore({ name: 'ldc-events', consistency: 'strong' });
  const state = await readState(blobs);
  const now = new Date().toISOString();

  switch (body.action) {
    case 'login':
      return json({ role, ...state });

    case 'getState':
      return json({ role, ...state });

    case 'saveEvent': {
      const e = body.event || {};
      if (!e.name || !Array.isArray(e.dates) || e.dates.length === 0) {
        return json({ error: 'An event needs a name and at least one date.' }, 400);
      }
      const existing = state.events.findIndex((x) => x.id === e.id);
      const record = { ...e, id: e.id || `ev_${Date.now()}`, updatedAt: now };
      if (existing >= 0) {
        state.events[existing] = { ...state.events[existing], ...record };
      } else {
        record.createdAt = now;
        state.events.push(record);
      }
      // Drop claims whose date is no longer on offer.
      state.claims = state.claims.filter(
        (c) => c.eventId !== record.id || record.dates.includes(c.date)
      );
      break;
    }

    case 'deleteEvent':
      state.events = state.events.filter((e) => e.id !== body.eventId);
      state.claims = state.claims.filter((c) => c.eventId !== body.eventId);
      break;

    case 'saveStores':
      if (!Array.isArray(body.stores) || body.stores.length === 0) {
        return json({ error: 'The store list cannot be empty.' }, 400);
      }
      state.stores = body.stores;
      break;

    case 'claim': {
      const { eventId, storeId, date, claimedBy } = body;
      const event = state.events.find((e) => e.id === eventId);
      const store = state.stores.find((s) => s.id === storeId);
      if (!event || !store) return json({ error: 'That event or store no longer exists.' }, 404);
      if (!event.dates.includes(date)) return json({ error: 'That date is not on offer.' }, 400);
      state.claims = state.claims.filter(
        (c) => !(c.eventId === eventId && c.storeId === storeId)
      );
      state.claims.push({
        eventId,
        storeId,
        date,
        claimedBy: (claimedBy || '').trim() || 'Store manager',
        claimedAt: now
      });
      break;
    }

    case 'unclaim':
      state.claims = state.claims.filter(
        (c) => !(c.eventId === body.eventId && c.storeId === body.storeId)
      );
      break;

    default:
      return json({ error: 'Unknown action.' }, 400);
  }

  await blobs.setJSON(KEY, state);
  return json({ role, ...state });
};
