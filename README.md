# Lion's Den Event Diary

Head Office posts TCG events with a pool of candidate dates. Store managers sign in,
pick the date that suits their store, and it confirms straight away. Every store gets
its own calendar, plus a whole-of-network view.

## What's here

| File | What it does |
| --- | --- |
| `index.html` | The whole front end — sign-in, date picker, calendars, admin |
| `netlify/functions/api.mjs` | Checks passwords, reads and writes the data |
| `netlify.toml` | Points `/api` at the function |
| `package.json` | One dependency: Netlify Blobs, which stores the data |

## Environment variables

Set these in Netlify under **Site configuration → Environment variables**:

- `ADMIN_PASSWORD` — Head Office. Can post, edit and delete events, and manage the store list.
- `MANAGER_PASSWORD` — shared across all store managers. Can pick dates only.

Managers choose their store from a dropdown and type their name when booking, so
every booking is attributable even though the password is shared.

## Data

Everything lives in a Netlify Blobs store called `ldc-events`, under one key, `state`:

```
{ stores: [...], events: [...], claims: [...] }
```

The store list seeds itself on first load and is editable in the app.

## Rules currently in force

- Any store can book any date. Two stores may run the same event on the same day.
- A booking confirms instantly. No Head Office approval step.
- A store holds one date per event, and can move or release it any time.
- Deleting an event, or removing a date from an event, removes the bookings attached to it.
