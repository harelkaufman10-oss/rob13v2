// ============================================================================
// rob13-db.js
// Client-side Supabase data-access layer for rob13 -- NEW FEATURES ONLY
// (Plain <script src> file -- no bundler, no ES modules)
//
// Covers:
//   1. Read count increments (calls a safe SQL RPC function)
//   2. Follow / unfollow stories + follow-status checks
//   3. Notifications (fetch + mark read)
//   4. Bug reports (submit + fetch)
//
// This is a companion to your existing inline data layer (the block
// commented "rob13-db.js" inside each page, with functions like
// rob13FetchStoryByIdLive). That block stays as-is; this file only adds
// the 4 new features and does NOT duplicate anything it already does.
//
// LOAD ORDER (important):
//   1. Supabase SDK          <script src=".../supabase.js"></script>
//   2. rob13-auth.js block   (defines rob13GetSupabaseClient / rob13GetSession)
//   3. THIS FILE             <script src="rob13-db.js"></script>
// This file calls rob13GetSupabaseClient() at call-time (not load-time), so
// it just needs to run somewhere after that function is defined on the page.
//
// USAGE:
//   const { data, error } = await rob13DB.incrementReadCount(storyId, chapterId);
// ============================================================================

(function (global) {
  'use strict';

  // Resolves the actual initialized Supabase client via this project's own
  // rob13GetSupabaseClient() helper (defined in the rob13-auth.js block),
  // rather than assuming window.supabase IS the client -- on these pages
  // window.supabase is the SDK namespace, not an instance.
  function getClient() {
    if (typeof global.rob13GetSupabaseClient === 'function') {
      return global.rob13GetSupabaseClient();
    }
    console.error(
      '[rob13-db] rob13GetSupabaseClient() was not found on this page. ' +
      'Make sure the rob13-auth.js block loads before rob13-db.js.'
    );
    return null;
  }

  // Resolves the current signed-in user, preferring this project's own
  // rob13GetSession() helper (so we don't fetch the session twice in one
  // page), falling back to a direct client call if that helper isn't around.
  async function getSessionUser() {
    if (typeof global.rob13GetSession === 'function') {
      const session = await global.rob13GetSession();
      return session ? session.user : null;
    }
    const client = getClient();
    if (!client) return null;
    const res = await client.auth.getUser();
    return (res.data && res.data.user) ? res.data.user : null;
  }

  function result(data, error) {
    if (error) {
      console.error('[rob13-db]', error.message || error);
    }
    return { data: data == null ? null : data, error: error || null };
  }

  const NOT_CONNECTED = new Error('Not connected -- Supabase client is not configured.');
  const NOT_SIGNED_IN = new Error('You must be signed in to do that.');

  // ============================================================================
  // 1. READ COUNTER
  // ============================================================================

  async function incrementReadCount(storyId, chapterId) {
    if (!storyId || !chapterId) {
      return result(null, new Error('incrementReadCount: storyId and chapterId are required'));
    }
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const res = await client.rpc('increment_read_count', {
      p_story_id: storyId,
      p_chapter_id: chapterId,
    });

    return result(res.data, res.error);
  }

  // ============================================================================
  // 2. FOLLOWS
  // ============================================================================

  async function isFollowingStory(storyId) {
    const client = getClient();
    if (!client) return result(false, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(false, null); // not signed in -> simply "not following"

    const res = await client
      .from('follows')
      .select('id')
      .eq('story_id', storyId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (res.error) return result(false, res.error);
    return result(!!res.data, null);
  }

  async function toggleFollow(storyId) {
    if (!storyId) {
      return result(null, new Error('toggleFollow: storyId is required'));
    }
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(null, NOT_SIGNED_IN);

    // Check current state first.
    const checkRes = await client
      .from('follows')
      .select('id')
      .eq('story_id', storyId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (checkRes.error) return result(null, checkRes.error);

    if (checkRes.data) {
      // Currently following -> unfollow.
      const deleteRes = await client
        .from('follows')
        .delete()
        .eq('id', checkRes.data.id);

      if (deleteRes.error) return result(null, deleteRes.error);
      return result({ following: false }, null);
    } else {
      // Not following -> follow.
      const insertRes = await client
        .from('follows')
        .insert({ story_id: storyId, user_id: user.id });

      if (insertRes.error) return result(null, insertRes.error);
      return result({ following: true }, null);
    }
  }

  async function getFollowedStoryIds() {
    const client = getClient();
    if (!client) return result([], NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result([], null);

    const res = await client
      .from('follows')
      .select('story_id')
      .eq('user_id', user.id);

    if (res.error) return result([], res.error);
    return result(res.data.map(function (row) { return row.story_id; }), null);
  }

  // ============================================================================
  // 3. NOTIFICATIONS
  // ============================================================================

  async function getNotifications(options) {
    options = options || {};
    const unreadOnly = options.unreadOnly || false;
    const limit = options.limit || 50;

    const client = getClient();
    if (!client) return result([], NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result([], NOT_SIGNED_IN);

    let query = client
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    const res = await query;
    return result(res.data, res.error);
  }

  async function markNotificationRead(notificationId) {
    if (!notificationId) {
      return result(null, new Error('markNotificationRead: notificationId is required'));
    }
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const res = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .select()
      .maybeSingle();

    return result(res.data, res.error);
  }

  async function markAllNotificationsRead() {
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(null, NOT_SIGNED_IN);

    const res = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false)
      .select();

    return result(res.data, res.error);
  }

  async function getUnreadNotificationCount() {
    const client = getClient();
    if (!client) return result(0, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(0, null);

    const res = await client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (res.error) return result(0, res.error);
    return result(res.count || 0, null);
  }

  // Subscribes to realtime changes on the *current user's own* notification
  // rows (new notifications inserted by the publish-chapter trigger, or rows
  // updated e.g. by markNotificationRead elsewhere). Calls `onChange` on every
  // event -- same "something changed, re-fetch" pattern reader.html already
  // uses for story updates.
  //
  // Returns the Supabase realtime channel (or null if not signed in / not
  // connected) -- hold onto it and pass it to unsubscribeChannel() on page
  // teardown.
  async function subscribeToMyNotifications(onChange) {
    const client = getClient();
    if (!client) return null;

    const user = await getSessionUser();
    if (!user) return null;

    const channel = client
      .channel('rob13-notifications-' + user.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user.id },
        onChange
      )
      .subscribe();

    return channel;
  }

  function unsubscribeChannel(channel) {
    const client = getClient();
    if (client && channel) client.removeChannel(channel);
  }

  // ============================================================================
  // 4. BUG REPORTS
  // ============================================================================

  // Access key from your Web3Forms dashboard (https://web3forms.com) --
  // replace with the real key before going live. Left blank, the Supabase
  // insert below still runs fine; only the instant email notification is
  // skipped (with a console warning, so it's obvious in dev).
  const WEB3FORMS_ACCESS_KEY = '8de4ecf9-c8a7-4a48-960c-24cb526bdb11';

  // Fires the Web3Forms email notification. Deliberately NOT awaited by its
  // caller in the success/failure path of the Supabase insert -- the two are
  // independent side effects, so a flaky email API should never block or
  // fail the actual DB write the rest of the app depends on.
  async function sendBugReportEmail(report) {
    if (!WEB3FORMS_ACCESS_KEY || WEB3FORMS_ACCESS_KEY === 'YOUR_WEB3FORMS_ACCESS_KEY') {
      console.warn('[rob13-db] Web3Forms access key not configured -- skipping email notification.');
      return;
    }

    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: 'New rob13 bug report',
          from_name: 'rob13 Bug Reports',
          description: report.description,
          page_url: report.pageUrl,
          severity: report.severity,
          user_agent: report.userAgent,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        console.error('[rob13-db] Web3Forms notification failed:', json.message || json);
      }
    } catch (err) {
      console.error('[rob13-db] Web3Forms notification failed:', err);
    }
  }

  async function submitBugReport(report) {
    report = report || {};
    const description = report.description;

    if (!description || !description.trim()) {
      return result(null, new Error('submitBugReport: description is required'));
    }
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    // Attach the user if signed in, but don't require auth -- allow
    // anonymous bug reports too.
    const user = await getSessionUser();

    const normalized = {
      user_id: user ? user.id : null,
      description: description.trim(),
      page_url: report.pageUrl || (typeof window !== 'undefined' ? window.location.href : null),
      severity: report.severity || 'medium',
      user_agent: report.userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : null),
    };

    // NOTE: no .select() here on purpose -- the production RLS policy on
    // bug_reports is insert-only (no SELECT grant for the client at all,
    // not even on your own just-inserted row), so requesting the row back
    // would fail under RLS. { data: null, error: null } on success is
    // expected and correct; the caller only needs to know it didn't fail.
    const res = await client
      .from('bug_reports')
      .insert(normalized);

    // Fire the email notification regardless of the DB outcome's timing --
    // it's a "best effort, don't block" side channel, not part of the
    // { data, error } contract this function returns.
    sendBugReportEmail(normalized);

    return result(res.data, res.error);
  }

  async function getBugReports(options) {
    options = options || {};
    const limit = options.limit || 100;

    const client = getClient();
    if (!client) return result([], NOT_CONNECTED);

    let query = client
      .from('bug_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (options.status) {
      query = query.eq('status', options.status);
    }

    const res = await query;
    return result(res.data, res.error);
  }

  // ============================================================================
  // 5. READING STATS SYNC (streak + reading minutes -> profiles table)
  // ============================================================================
  // These were previously localStorage-only (device-local, lost on browser
  // switch/reset). This pushes the current values up to `profiles` so they
  // survive across devices. Requires two columns on `profiles`:
  //   streak integer default 0
  //   reading_minutes integer default 0
  // (see the ALTER TABLE snippet delivered alongside the RLS script.)

  async function syncReadingStats(stats) {
    stats = stats || {};
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(null, NOT_SIGNED_IN);

    const update = {};
    if (typeof stats.streak === 'number') update.streak = stats.streak;
    if (typeof stats.readingMinutes === 'number') update.reading_minutes = stats.readingMinutes;

    if (Object.keys(update).length === 0) {
      return result(null, new Error('syncReadingStats: nothing to sync (pass streak and/or readingMinutes)'));
    }

    const res = await client
      .from('profiles')
      .update(update)
      .eq('id', user.id)
      .select()
      .maybeSingle();

    return result(res.data, res.error);
  }

  // Fetches the cloud copy of these stats -- used on login to merge against
  // whatever's in localStorage (take the higher of the two, so switching
  // devices never *loses* progress, it only ever catches up).
  async function getMyReadingStats() {
    const client = getClient();
    if (!client) return result(null, NOT_CONNECTED);

    const user = await getSessionUser();
    if (!user) return result(null, NOT_SIGNED_IN);

    const res = await client
      .from('profiles')
      .select('streak, reading_minutes')
      .eq('id', user.id)
      .maybeSingle();

    return result(res.data, res.error);
  }

  // ============================================================================
  // Expose everything under a single global namespace: window.rob13DB
  // ============================================================================
  global.rob13DB = {
    // 1. Read counter
    incrementReadCount: incrementReadCount,
    // 2. Follows
    isFollowingStory: isFollowingStory,
    toggleFollow: toggleFollow,
    getFollowedStoryIds: getFollowedStoryIds,
    // 3. Notifications
    getNotifications: getNotifications,
    markNotificationRead: markNotificationRead,
    markAllNotificationsRead: markAllNotificationsRead,
    getUnreadNotificationCount: getUnreadNotificationCount,
    subscribeToMyNotifications: subscribeToMyNotifications,
    unsubscribeChannel: unsubscribeChannel,
    // 4. Bug reports
    submitBugReport: submitBugReport,
    getBugReports: getBugReports,
    // 5. Reading stats sync
    syncReadingStats: syncReadingStats,
    getMyReadingStats: getMyReadingStats,
  };

})(window);
