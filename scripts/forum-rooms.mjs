// Sets up the forum's rooms and its DAO members' group, as a Ruby script for Discourse's own "rails runner".
// Zero dependencies; nothing in Discourse's code is changed, only its data, the way an administrator would.
//
//   The DAO members' group  "dao_members", shown as "DAO members" with a flair. Discourse fills it by itself from the
//                           sign-in: a player who ticked "Show that I am a DAO member" on the game's yes page, and whose
//                           wallet is in the DAO, brings the group "dao-member" (server/oidc.js). Nobody else is in it.
//   The rooms               one per seat of the Senate (public/governance.js SEATS, public/rooms.js ROOMS), slug
//                           room-<seat>, and four for the whole community: Charter, Proposals, Ideas, Help.
//   The first post          in each seat's room: Pip's question and Beep's other side, marked as written by AI.
//                           Posted only when the room is made, so it is never posted twice.
//
//   node scripts/forum-rooms.mjs --out forum-rooms.rb --wiki wiki.gameoflife.digital
//   docker exec app rails runner /shared/forum-rooms.rb       (deploy/community-setup.sh does both by itself)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEATS } from '../public/governance.js';
import { ROOMS } from '../public/rooms.js';
import { roomSlug } from './guide-to-wiki.mjs';
import { DAO_GROUP } from '../server/oidc.js';

export const FORUM_GROUP = 'dao_members';
const TERMINATOR = 'GOL_FORUM_ROOMS_JSON';

/** @typedef {{ slug: string, name: string, color: string, about: string, first: { title: string, raw: string } | null }} ForumRoom */

/** @param {string} wiki the wiki's host @returns {ForumRoom[]} */
export function forumRooms(wiki) {
  const charter = `https://${wiki}/wiki/Charter`;
  /** @type {ForumRoom[]} */
  const common = [
    { slug: 'charter', name: 'Charter', color: '1E2A44', about: `The DAO's constitution and how it is read. The text is on the wiki: ${charter}. It changes only by its own vote (Part XIII).`, first: null },
    { slug: 'proposals', name: 'Proposals', color: '2E7D32', about: 'Proposals for the Assembly: what should change, why, and what it costs. One proposal a topic.', first: null },
    { slug: 'ideas', name: 'Ideas', color: 'E39B1C', about: 'Ideas for the game, Pip\'s places and the DAO, before they are proposals.', first: null },
    { slug: 'help', name: 'Help', color: '1F5FA8', about: 'Questions about playing, signing in and the forum itself. Never post a password, a recovery code or secret words: nobody here will ever ask for them.', first: null },
  ];
  const seats = SEATS.map((seat, i) => {
    const room = ROOMS[seat.key];
    return {
      slug: roomSlug(seat.key),
      name: `${room.icon} ${seat.name}`.slice(0, 50),
      color: '7A3E9D',
      about: `Seat ${i + 1} of ${SEATS.length} of the Senate${seat.patron ? `, under its patron ${seat.patron}` : ''}. The room where the people of this field talk, and where its senator listens.`,
      first: {
        title: `${seat.name}: Pip asks the first question`,
        raw: [
          `**Pip asks:** ${room.ask}`,
          '',
          `**Beep, the other side:** ${room.other}`,
          '',
          '---',
          '*Both lines were written by AI to start the talk; Pip and Beep are AI characters of the game. Nobody here has to agree with either of them. Answer in your own words, and leave out anything personal about yourself or others.*',
        ].join('\n'),
      },
    };
  });
  return [...common, ...seats];
}

/** The Ruby that Discourse runs. Data goes in as JSON in a heredoc that Ruby reads as it is (no interpolation).
 * @param {{ wiki: string }} o @returns {string} */
export function forumRoomsRuby({ wiki }) {
  if (!/^[a-z0-9.-]+$/.test(wiki)) throw new Error('--wiki takes a host name, like wiki.gameoflife.digital');
  const data = JSON.stringify({ rooms: forumRooms(wiki), group: { name: FORUM_GROUP, full: 'DAO members', title: 'DAO member', claim: DAO_GROUP,
    bio: 'Members of the Game of Life DAO who chose to show it when they signed in with their game account. The forum never learns their wallet.' } }, null, 1);
  if (data.includes(TERMINATOR)) throw new Error('The rooms\' text may not contain the heredoc terminator.');
  return `# Written by scripts/forum-rooms.mjs (deploy/community-setup.sh runs it). Safe to run again: it only adds what is missing.
require 'json'
DATA = JSON.parse(<<~'${TERMINATOR}')
${data}
${TERMINATOR}

def step(what)
  yield
  puts "  #{what}"
rescue StandardError => e
  puts "  could not: #{what} (#{e.class}: #{e.message})"
end

system_user = Discourse.system_user
g = DATA['group']

step("the group #{g['full']}") do
  group = Group.find_by(name: g['name']) || Group.new(name: g['name'])
  group.full_name = g['full']
  group.title = g['title']
  group.flair_icon = 'users' if group.respond_to?(:flair_icon=)
  group.bio_raw = g['bio']
  group.visibility_level = Group.visibility_levels[:public]
  group.members_visibility_level = Group.visibility_levels[:logged_on_users]
  group.mentionable_level = Group::ALIAS_LEVELS[:nobody]
  group.messageable_level = Group::ALIAS_LEVELS[:nobody]
  group.public_admission = false
  group.allow_membership_requests = false
  group.save!
  # Filled from the sign-in: the group the game sends ("groups" claim) becomes membership here, and leaves with it.
  if defined?(AssociatedGroup) && defined?(GroupAssociatedGroup)
    associated = AssociatedGroup.find_or_create_by!(name: g['claim'], provider_name: 'oidc', provider_id: g['claim'])
    GroupAssociatedGroup.find_or_create_by!(group: group, associated_group: associated)
  else
    puts '  this Discourse has no associated groups: link the group by hand (deploy/COMMUNITY.md, "DAO members")'
  end
end

DATA['rooms'].each do |room|
  step("the room #{room['name']}") do
    category = Category.find_by(slug: room['slug'], parent_category_id: nil)
    next if category
    category = Category.new(name: room['name'], slug: room['slug'], color: room['color'], text_color: 'FFFFFF', user: system_user)
    category.save!
    if category.topic && category.topic.first_post
      PostRevisor.new(category.topic.first_post).revise!(system_user, { raw: room['about'] }, skip_validations: true)
    end
    if room['first']
      PostCreator.create!(system_user, title: room['first']['title'], raw: room['first']['raw'], category: category.id, skip_validations: true)
    end
  end
end
`;
}

/** @param {string[]} argv */
function main(argv) {
  let out = '', wiki = 'wiki.gameoflife.digital';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') out = argv[++i] || '';
    else if (argv[i] === '--wiki') wiki = argv[++i] || '';
    else throw new Error(`Unknown option ${argv[i]}. Use --out FILE and --wiki HOST.`);
  }
  const ruby = forumRoomsRuby({ wiki });
  if (out) writeFileSync(out, ruby); else process.stdout.write(ruby);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error instanceof Error ? error.message : error); process.exit(1); }
}
