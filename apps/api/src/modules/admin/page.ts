/*
 * The admin page: plain HTML and a small script, no build step. Colours from the app's theme
 * (apps/mobile/src/theme/tokens.ts). Everything that comes from the server is put in with
 * textContent, never as HTML.
 */

export const ADMIN_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>DevBus admin · Flagged riders</title>
<style>
  :root {
    --pine: #136F53; --pine-dark: #0D5440; --ink: #15201B; --paper: #F5F3EE; --surface: #FFFFFF;
    --line: #E3DFD6; --muted: #5B6660; --soft: #3E4943; --signal-text: #BE3824; --mint: #E1EEE8;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--paper); color: var(--ink);
    font: 15px/1.5 Manrope, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  main { max-width: 1080px; margin: 0 auto; padding: 32px 20px 64px; }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  h1 { font-size: 28px; font-weight: 800; margin: 0; letter-spacing: -0.01em; }
  h2 { font-size: 19px; font-weight: 800; margin: 32px 0 4px; }
  p { margin: 4px 0 0; color: var(--soft); }
  .card {
    background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
    padding: 20px; margin-top: 24px; max-width: 420px;
  }
  label { display: block; font-weight: 700; margin-top: 14px; }
  input {
    width: 100%; min-height: 44px; margin-top: 6px; padding: 8px 12px; font: inherit; color: var(--ink);
    border: 1px solid var(--line); border-radius: 12px; background: var(--surface);
  }
  input:focus-visible, button:focus-visible { outline: 2px solid var(--pine); outline-offset: 2px; }
  button {
    min-height: 44px; padding: 0 18px; font: inherit; font-weight: 700; border-radius: 999px;
    border: 1px solid var(--pine); background: var(--pine); color: var(--surface); cursor: pointer;
  }
  button:hover { background: var(--pine-dark); }
  button.secondary { background: var(--surface); color: var(--pine); }
  button.secondary:hover { background: var(--mint); }
  button:disabled { opacity: 0.6; cursor: default; }
  .actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
  .message { min-height: 1.5em; margin-top: 12px; color: var(--signal-text); }
  .note { color: var(--muted); }
  .table { overflow-x: auto; margin-top: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--line); white-space: nowrap; }
  th { font-size: 13px; color: var(--muted); font-weight: 700; }
  tr:last-child td { border-bottom: 0; }
  td.number, th.number { text-align: right; font-variant-numeric: tabular-nums; }
  .low { color: var(--signal-text); font-weight: 700; }
  .id { font-family: ui-monospace, Consolas, monospace; font-size: 13px; color: var(--soft); }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>Flagged riders</h1>
      <p>DevBus admin · riders the location worker doubted, and their trips</p>
    </div>
    <div class="actions" id="signed-in-actions" hidden>
      <button type="button" id="refresh" class="secondary">Refresh</button>
      <button type="button" id="sign-out" class="secondary">Sign out</button>
    </div>
  </header>

  <section id="sign-in" class="card" hidden aria-labelledby="sign-in-title">
    <h2 id="sign-in-title" style="margin-top:0">Sign in</h2>
    <p>With the phone number of an admin account, as in the app.</p>
    <form id="phone-form">
      <label for="phone">Mobile number</label>
      <input id="phone" name="phone" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="9876543210" required>
      <div class="actions"><button type="submit" id="send">Send code</button></div>
    </form>
    <form id="code-form" hidden>
      <label for="code">6-digit code</label>
      <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
      <div class="actions">
        <button type="submit" id="verify">Sign in</button>
        <button type="button" id="other-number" class="secondary">Other number</button>
      </div>
    </form>
    <p class="message" id="sign-in-message" role="alert"></p>
  </section>

  <section id="flags" hidden>
    <p class="message" id="flags-message" role="alert"></p>
    <h2>Flagged trips</h2>
    <p class="note">Trips on which a rider sent points from a mock-location app, or stayed more than 300 m from the bus for over a minute.</p>
    <p class="note" id="trips-empty" hidden>No flagged trips.</p>
    <div class="table" id="trips-table" hidden>
      <table>
        <thead><tr>
          <th scope="col">Last flag</th><th scope="col">Route</th><th scope="col">Departure</th>
          <th scope="col">Status</th><th scope="col" class="number">Flagged riders</th>
          <th scope="col" class="number">Mock location</th><th scope="col" class="number">Not on bus</th>
          <th scope="col">Trip</th>
        </tr></thead>
        <tbody id="trips"></tbody>
      </table>
    </div>

    <h2>Flagged riders</h2>
    <p class="note">Trust starts at 0.50, rises 0.05 with each trip that agrees with others to the last stop, falls 0.10 when flagged as not on the bus and 0.30 for a mock location. Below 0.50 a rider no longer counts as trusted.</p>
    <p class="note" id="users-empty" hidden>No flagged riders.</p>
    <div class="table" id="users-table" hidden>
      <table>
        <thead><tr>
          <th scope="col">Last flag</th><th scope="col">Rider</th><th scope="col">Role</th>
          <th scope="col" class="number">Trust</th><th scope="col" class="number">Mock location</th>
          <th scope="col" class="number">Not on bus</th><th scope="col" class="number">Said on it</th>
          <th scope="col" class="number">Said not</th>
        </tr></thead>
        <tbody id="users"></tbody>
      </table>
    </div>
  </section>
</main>
<script src="/admin/admin.js"></script>
</body>
</html>
`;

export const ADMIN_SCRIPT = `'use strict';
(function () {
  var KEY = 'devbus-admin-session';
  var TRUSTED = 0.5;
  var byId = function (id) { return document.getElementById(id); };

  function session() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (error) { return null; }
  }
  function save(value) {
    if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
    else sessionStorage.removeItem(KEY);
  }
  function say(id, text) { byId(id).textContent = text || ''; }
  function show(id, visible) { byId(id).hidden = !visible; }

  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
  async function problemOf(response) {
    try {
      var body = await response.json();
      return (body.error && body.error.message) || response.statusText;
    } catch (error) {
      return response.statusText || 'Something went wrong';
    }
  }

  function showSignIn(message) {
    show('flags', false);
    show('signed-in-actions', false);
    show('sign-in', true);
    say('sign-in-message', message);
  }

  byId('phone-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    say('sign-in-message', '');
    byId('send').disabled = true;
    try {
      var response = await post('/v1/auth/otp', { phone: byId('phone').value.trim() });
      if (!response.ok) return say('sign-in-message', await problemOf(response));
      show('phone-form', false);
      show('code-form', true);
      byId('code').focus();
    } catch (error) {
      say('sign-in-message', 'Could not reach the server.');
    } finally {
      byId('send').disabled = false;
    }
  });

  byId('code-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    say('sign-in-message', '');
    byId('verify').disabled = true;
    try {
      var response = await post('/v1/auth/verify', {
        phone: byId('phone').value.trim(),
        code: byId('code').value.trim(),
      });
      if (!response.ok) return say('sign-in-message', await problemOf(response));
      save(await response.json());
      byId('code').value = '';
      show('code-form', false);
      show('phone-form', true);
      await load();
    } catch (error) {
      say('sign-in-message', 'Could not reach the server.');
    } finally {
      byId('verify').disabled = false;
    }
  });

  byId('other-number').addEventListener('click', function () {
    show('code-form', false);
    show('phone-form', true);
    say('sign-in-message', '');
  });
  byId('sign-out').addEventListener('click', function () {
    save(null);
    showSignIn('');
  });
  byId('refresh').addEventListener('click', function () { void load(); });

  /** With the access token; once more with a new one when it has run out. */
  async function signedInGet(url) {
    var current = session();
    if (!current) return null;
    var response = await fetch(url, { headers: { authorization: 'Bearer ' + current.accessToken } });
    if (response.status !== 401) return response;
    var refreshed = await post('/v1/auth/refresh', { refreshToken: current.refreshToken });
    if (!refreshed.ok) { save(null); return null; }
    save(await refreshed.json());
    return fetch(url, { headers: { authorization: 'Bearer ' + session().accessToken } });
  }

  async function load() {
    say('flags-message', '');
    try {
      var response = await signedInGet('/v1/admin/flags');
      if (!response) return showSignIn('');
      if (response.status === 403) {
        save(null);
        return showSignIn('This account is not an admin. Make it one with: pnpm --filter @devbus/api make-admin <number>, then sign in again.');
      }
      if (!response.ok) {
        show('flags', true);
        return say('flags-message', await problemOf(response));
      }
      render(await response.json());
      show('sign-in', false);
      show('signed-in-actions', true);
      show('flags', true);
    } catch (error) {
      show('flags', true);
      say('flags-message', 'Could not reach the server.');
    }
  }

  function when(iso) {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  }
  function cell(row, text, className) {
    var td = document.createElement('td');
    td.textContent = String(text);
    if (className) td.className = className;
    row.appendChild(td);
  }
  function fill(bodyId, tableId, emptyId, items, addCells) {
    var body = byId(bodyId);
    body.replaceChildren();
    items.forEach(function (item) {
      var row = document.createElement('tr');
      addCells(row, item);
      body.appendChild(row);
    });
    show(tableId, items.length > 0);
    show(emptyId, items.length === 0);
  }

  function render(flags) {
    fill('trips', 'trips-table', 'trips-empty', flags.trips, function (row, trip) {
      cell(row, when(trip.lastFlagAt));
      cell(row, trip.routeCode + (trip.direction === 'outbound' ? ' out' : ' back'));
      cell(row, trip.serviceDate + ' ' + trip.departTime);
      cell(row, trip.status);
      cell(row, trip.flaggedRiders, 'number');
      cell(row, trip.mockLocation, 'number');
      cell(row, trip.offBus, 'number');
      cell(row, trip.tripId.slice(0, 8), 'id');
    });
    fill('users', 'users-table', 'users-empty', flags.users, function (row, user) {
      cell(row, when(user.lastFlagAt));
      cell(row, user.name || user.userId.slice(0, 8), user.name ? '' : 'id');
      cell(row, user.role);
      cell(row, user.trustScore.toFixed(2), user.trustScore < TRUSTED ? 'number low' : 'number');
      cell(row, user.mockLocation, 'number');
      cell(row, user.offBus, 'number');
      cell(row, user.saidOnBus, 'number');
      cell(row, user.saidNotOnBus, 'number');
    });
  }

  if (session()) void load();
  else showSignIn('');
})();
`;
