// When a player erases their game account, their forum account goes with it: Discourse anonymises it (its own
// "anonymize" action: the name becomes anonNNNN, the profile is emptied, the network addresses it kept are
// overwritten, the posts stay without a name), so nothing
// on the forum points to the player any more. The forum knows the player only by the number that means them to the
// forum (server/oidc.js), so that number is all the game sends.
//
// Switched on by FORUM_ERASE_API_KEY (a key made in the forum's admin pages for the user "system", with the scopes to
// look a user up and anonymise them; deploy/COMMUNITY.md, "Erasing an account") and FORUM_URL.

/** @typedef {'anonymised' | 'none' | 'failed'} ForumErased */

/**
 * @param {object} o
 * @param {string} o.forumUrl https://forum.gameoflife.digital
 * @param {string} o.key the forum's API key
 * @param {typeof fetch} [o.fetchImpl]
 * @returns {(subject: string) => Promise<ForumErased>}
 */
export function createForumEraser({ forumUrl, key, fetchImpl = fetch }) {
  const headers = { 'api-key': key, 'api-username': 'system', accept: 'application/json' };
  return async (subject) => {
    if (!/^[0-9a-f]{32}$/.test(subject)) return 'failed';
    try {
      const found = await fetchImpl(`${forumUrl}/u/by-external/oidc/${subject}.json`, { headers, signal: AbortSignal.timeout(8000) });
      if (found.status === 404) return 'none'; // never signed in to the forum
      if (!found.ok) return 'failed';
      const data = /** @type {{ user?: { id?: unknown } }} */ (await found.json());
      const id = data.user && data.user.id;
      if (!Number.isInteger(id) || /** @type {number} */ (id) < 1) return 'failed';
      const done = await fetchImpl(`${forumUrl}/admin/users/${id}/anonymize.json?anonymize_ip=0.0.0.0`, { method: 'PUT', headers, signal: AbortSignal.timeout(15_000) });
      return done.ok ? 'anonymised' : 'failed';
    } catch {
      return 'failed';
    }
  };
}
