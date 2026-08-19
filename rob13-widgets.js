// ============================================================================
// rob13-widgets.js
// Site-wide floating widgets: How It Works, Bug Report, and Notification Bell.
// Loaded on every page, AFTER rob13-data.js, rob13-auth.js, and rob13-db.js.
// Injects its own HTML/CSS on DOMContentLoaded so no page template has to
// repeat the markup.
//
// Depends on (all defined elsewhere on the page, loaded earlier):
//   - rob13EscapeHtml()        (rob13-data.js block)
//   - rob13GetSession()        (rob13-auth.js block)
//   - rob13DB.*                (rob13-db.js)
// Every call into those is guarded with a typeof/null check, so this file
// degrades gracefully (bug form still works anonymously, bell just stays
// hidden) on any page where auth/db aren't configured yet.
// ============================================================================

function rob13InjectWidgets() {
  rob13InjectWidgetStyles();

  // ---------------------------------------------------------------------
  // Floating action buttons
  // ---------------------------------------------------------------------
  const fabGroup = document.createElement('div');
  fabGroup.className = 'rob13-fab-group';
  fabGroup.innerHTML = `
    <button type="button" class="rob13-fab" id="rob13-bell-fab" title="Notifications" aria-label="Notifications" hidden>
      🔔<span class="rob13-bell-badge" id="rob13-bell-badge" hidden>0</span>
    </button>
    <button type="button" class="rob13-fab" id="rob13-hiw-fab" title="How It Works" aria-label="How rob13 works">❓</button>
    <button type="button" class="rob13-fab" id="rob13-bug-fab" title="Report a Bug" aria-label="Report a bug">🐞</button>
  `;
  document.body.appendChild(fabGroup);

  // ---------------------------------------------------------------------
  // How It Works modal (unchanged from before)
  // ---------------------------------------------------------------------
  const hiwOverlay = document.createElement('div');
  hiwOverlay.className = 'rob13-modal-overlay';
  hiwOverlay.id = 'rob13-hiw-overlay';
  hiwOverlay.hidden = true;
  hiwOverlay.innerHTML = `
    <div class="rob13-modal" role="dialog" aria-label="How rob13 works">
      <button type="button" class="rob13-modal-close" data-close-modal="rob13-hiw-overlay" aria-label="Close">✕</button>
      <h2>How rob13 Works</h2>
      <p class="rob13-modal-sub">A quick tour of the systems that make this different from a plain writing site.</p>

      <div class="rob13-hiw-step">
        <div class="rob13-hiw-icon">🏷️</div>
        <div>
          <h3>The 4-Tag System</h3>
          <p>Every story gets up to 4 tags (like "Slow Burn" or "Anti-Hero") on top of its genre. Tags power the filter chips on the Explore page, so readers can find exactly the kind of story they're in the mood for — not just a broad genre bucket.</p>
        </div>
      </div>

      <div class="rob13-hiw-step">
        <div class="rob13-hiw-icon">🧠</div>
        <div>
          <h3>The AI Writing Assistant</h3>
          <p>In the chapter editor, the AI panel on the right gives feedback as you write — pacing, dialogue, plot consistency, and an overall chapter score. Type an idea into the Chapter Idea box and hit Generate to get a structured starting draft built around it.</p>
        </div>
      </div>

      <div class="rob13-hiw-step">
        <div class="rob13-hiw-icon">🔥</div>
        <div>
          <h3>Streaks &amp; Your Library</h3>
          <p>Your daily streak counts consecutive days you visit rob13 — it resets if you skip a day. Your Library page keeps track of what you're currently reading (with your exact chapter saved), your favorites, and your own drafts and published stories.</p>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(hiwOverlay);

  // ---------------------------------------------------------------------
  // Bug Report modal — now writes to Supabase via rob13DB.submitBugReport()
  // instead of localStorage.
  // ---------------------------------------------------------------------
  const bugOverlay = document.createElement('div');
  bugOverlay.className = 'rob13-modal-overlay';
  bugOverlay.id = 'rob13-bug-overlay';
  bugOverlay.hidden = true;
  bugOverlay.innerHTML = `
    <div class="rob13-modal" role="dialog" aria-label="Report a bug">
      <button type="button" class="rob13-modal-close" data-close-modal="rob13-bug-overlay" aria-label="Close">✕</button>
      <h2>Report a Bug</h2>
      <p class="rob13-modal-sub">Found something broken? Let us know what happened.</p>

      <label class="rob13-field-label" for="rob13-bug-title">Issue title</label>
      <input type="text" id="rob13-bug-title" placeholder="e.g. Publish button does nothing">

      <label class="rob13-field-label" for="rob13-bug-type">Issue type</label>
      <select id="rob13-bug-type">
        <option value="visual">Visual / Layout bug</option>
        <option value="ai">AI feature issue</option>
        <option value="broken-button">Broken button / link</option>
        <option value="other">Other</option>
      </select>

      <label class="rob13-field-label" for="rob13-bug-desc">Description</label>
      <textarea id="rob13-bug-desc" placeholder="What did you expect to happen, and what happened instead?"></textarea>

      <button type="button" class="cta-button" id="rob13-bug-submit" style="margin-top:1rem; width:100%;">Submit Report</button>
      <p id="rob13-bug-saved-note" style="color:#8bf7c5; font-size:0.85rem; margin-top:0.5rem;" hidden>Thanks — your report was saved.</p>
      <p id="rob13-bug-error-note" style="color:#ffb4b4; font-size:0.85rem; margin-top:0.5rem;" hidden></p>
    </div>
  `;
  document.body.appendChild(bugOverlay);

  // ---------------------------------------------------------------------
  // Notification panel (new)
  // ---------------------------------------------------------------------
  const notifOverlay = document.createElement('div');
  notifOverlay.className = 'rob13-modal-overlay';
  notifOverlay.id = 'rob13-notif-overlay';
  notifOverlay.hidden = true;
  notifOverlay.innerHTML = `
    <div class="rob13-modal" role="dialog" aria-label="Notifications">
      <button type="button" class="rob13-modal-close" data-close-modal="rob13-notif-overlay" aria-label="Close">✕</button>
      <h2>Notifications</h2>
      <button type="button" class="secondary-button" id="rob13-notif-mark-all" style="margin:0.6rem 0 1rem;">Mark all as read</button>
      <div id="rob13-notif-list"></div>
      <p id="rob13-notif-empty" style="color:#9fcffb; font-size:0.9rem;" hidden>You're all caught up.</p>
    </div>
  `;
  document.body.appendChild(notifOverlay);

  // ---------------------------------------------------------------------
  // Shared open/close plumbing for all three overlays
  // ---------------------------------------------------------------------
  function openModal(id) { document.getElementById(id).hidden = false; }
  function closeModal(id) { document.getElementById(id).hidden = true; }

  document.getElementById('rob13-hiw-fab').addEventListener('click', () => openModal('rob13-hiw-overlay'));
  document.getElementById('rob13-bug-fab').addEventListener('click', () => openModal('rob13-bug-overlay'));
  document.getElementById('rob13-bell-fab').addEventListener('click', async () => {
    openModal('rob13-notif-overlay');
    await rob13LoadNotificationPanel();
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  [hiwOverlay, bugOverlay, notifOverlay].forEach(overlay => {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.hidden = true; });
  });

  // ---------------------------------------------------------------------
  // Bug report submit handler
  // ---------------------------------------------------------------------
  document.getElementById('rob13-bug-submit').addEventListener('click', async () => {
    const titleEl = document.getElementById('rob13-bug-title');
    const typeEl = document.getElementById('rob13-bug-type');
    const descEl = document.getElementById('rob13-bug-desc');
    const savedNote = document.getElementById('rob13-bug-saved-note');
    const errorNote = document.getElementById('rob13-bug-error-note');
    const submitBtn = document.getElementById('rob13-bug-submit');

    savedNote.hidden = true;
    errorNote.hidden = true;

    const title = titleEl.value.trim();
    const type = typeEl.value;
    const desc = descEl.value.trim();
    if (!title || !desc) {
      errorNote.textContent = 'Please fill in both a title and a description.';
      errorNote.hidden = false;
      return;
    }

    if (typeof rob13DB === 'undefined') {
      errorNote.textContent = 'Bug reporting is not available on this page yet.';
      errorNote.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    const typeLabel = typeEl.options[typeEl.selectedIndex].textContent;
    const { error } = await rob13DB.submitBugReport({
      description: title + '\n\nIssue type: ' + typeLabel + '\n\n' + desc,
    });
    submitBtn.disabled = false;

    if (error) {
      errorNote.textContent = 'Could not save your report — please try again.';
      errorNote.hidden = false;
      return;
    }

    titleEl.value = '';
    descEl.value = '';
    savedNote.hidden = false;
    setTimeout(() => { closeModal('rob13-bug-overlay'); savedNote.hidden = true; }, 1400);
  });

  // ---------------------------------------------------------------------
  // Notification bell: mark-all-read handler + initial badge/visibility
  // ---------------------------------------------------------------------
  document.getElementById('rob13-notif-mark-all').addEventListener('click', async () => {
    if (typeof rob13DB === 'undefined') return;
    await rob13DB.markAllNotificationsRead();
    await rob13LoadNotificationPanel();
    await rob13RefreshNotificationBadge();
  });

  rob13SetupNotificationBell();
}

// Injects the small amount of extra CSS the new bell/notification UI needs,
// without touching every page's existing (much larger) <style> block.
function rob13InjectWidgetStyles() {
  if (document.getElementById('rob13-widgets-extra-styles')) return;
  const style = document.createElement('style');
  style.id = 'rob13-widgets-extra-styles';
  style.textContent = `
    .rob13-bell-badge {
      position: absolute;
      top: -4px;
      right: -4px;
      min-width: 18px;
      height: 18px;
      padding: 0 4px;
      border-radius: 999px;
      background: #ff5f7e;
      color: #fff;
      font-size: 0.68rem;
      font-weight: 700;
      line-height: 18px;
      text-align: center;
      box-shadow: 0 0 0 2px #0b0d11;
    }
    #rob13-bell-fab { position: relative; }
    .rob13-notif-item {
      padding: 0.7rem 0.6rem;
      border-radius: 12px;
      margin-bottom: 0.5rem;
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.07);
      cursor: pointer;
      transition: background 0.2s ease, border-color 0.2s ease;
    }
    .rob13-notif-item:hover { background: rgba(255,255,255,0.08); }
    .rob13-notif-item.unread {
      border-color: rgba(0,240,255,0.35);
      background: rgba(0,240,255,0.06);
    }
    .rob13-notif-message { font-size: 0.92rem; color: #e9f7ff; margin-bottom: 0.2rem; }
    .rob13-notif-time { font-size: 0.75rem; color: #9fcffb; }
  `;
  document.head.appendChild(style);
}

// Shows/hides the bell and sets its unread badge, based on whether someone
// is actually signed in. Safe to call on pages with no auth/db configured.
// Also opens a realtime subscription so the badge (and an open panel) update
// instantly when a new notification comes in -- e.g. a followed story
// publishing a chapter -- without needing a page reload.
let rob13NotifChannel = null;

async function rob13SetupNotificationBell() {
  const bellBtn = document.getElementById('rob13-bell-fab');
  if (!bellBtn) return;
  if (typeof rob13DB === 'undefined' || typeof rob13GetSession !== 'function') {
    bellBtn.hidden = true;
    return;
  }

  const session = await rob13GetSession();
  if (!session) { bellBtn.hidden = true; return; }

  bellBtn.hidden = false;
  await rob13RefreshNotificationBadge();

  rob13NotifChannel = await rob13DB.subscribeToMyNotifications(async () => {
    await rob13RefreshNotificationBadge();
    const panel = document.getElementById('rob13-notif-overlay');
    if (panel && !panel.hidden) {
      await rob13LoadNotificationPanel();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (rob13NotifChannel) rob13DB.unsubscribeChannel(rob13NotifChannel);
  });
}

async function rob13RefreshNotificationBadge() {
  const badge = document.getElementById('rob13-bell-badge');
  if (!badge || typeof rob13DB === 'undefined') return;

  const { data: count, error } = await rob13DB.getUnreadNotificationCount();
  if (error) return;

  if (count > 0) {
    badge.hidden = false;
    badge.textContent = count > 99 ? '99+' : String(count);
  } else {
    badge.hidden = true;
  }
}

async function rob13LoadNotificationPanel() {
  const list = document.getElementById('rob13-notif-list');
  const empty = document.getElementById('rob13-notif-empty');
  if (!list || typeof rob13DB === 'undefined') return;

  empty.hidden = true;
  list.innerHTML = '<p style="color:#9fcffb; font-size:0.85rem;">Loading…</p>';

  const { data: notifications, error } = await rob13DB.getNotifications({ limit: 30 });
  if (error) {
    list.innerHTML = '<p style="color:#ffb4b4; font-size:0.85rem;">Could not load notifications right now.</p>';
    return;
  }

  if (!notifications || !notifications.length) {
    list.innerHTML = '';
    empty.hidden = false;
    return;
  }

  list.innerHTML = notifications.map(n => {
    const message = n.message || n.body || n.title || 'New notification';
    const when = n.created_at ? new Date(n.created_at).toLocaleString() : '';
    return `
      <div class="rob13-notif-item${n.is_read ? '' : ' unread'}" data-id="${n.id}">
        <p class="rob13-notif-message">${rob13EscapeHtml(message)}</p>
        <p class="rob13-notif-time">${rob13EscapeHtml(when)}</p>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.rob13-notif-item').forEach(item => {
    item.addEventListener('click', async () => {
      if (!item.classList.contains('unread')) return;
      const id = item.dataset.id;
      item.classList.remove('unread');
      await rob13DB.markNotificationRead(id);
      await rob13RefreshNotificationBadge();
    });
  });
}

document.addEventListener('DOMContentLoaded', rob13InjectWidgets);
