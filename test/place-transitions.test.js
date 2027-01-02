import test from 'node:test';
import assert from 'node:assert/strict';
import { destination, stopPicture, sameBook } from '../crossroads/navigation.js';

const at = (file) => new URL(file + '.html', 'https://malign.io');

test('each route has a fixed destination and picture, independent of the fragment', () => {
  for (const [url, name, icon] of [
    ['https://malign.io/#adults-shop', 'Pip on Mars', '🪐'],
    ['https://www.malign.me/#view-adults', 'Pip’s garden', '🌱'],
    ['https://malign.tech/#view-kids', 'Pip’s workshop', '🔧'],
    ['https://shop.malign.tech/', 'Pip’s idea box', '🛍️'],
    ['https://malign.me/pip-books.html', 'Pip’s little books', '📚'],
    ['https://malign.io/music.html#view-kids', 'Heart and Soul', '🎵'],
    ['https://malign.io/artists.html', 'To the artists', '🎵'],
    ['https://malign.io/family.html', 'Balanced Family', '💞'],
    ['https://malign.tech/games/family.html', 'Balanced Family', '💞'],
    ['https://malign.tech/games/', 'Pip’s games', '🎮'],
    ['https://malign.me/makers/muse-gaia.html', 'The muses', '✨'],
    ['https://raven.malign.me/author.html#listen', 'About the author', '🪶'],
  ]) {
    const title = destination(new URL(url));
    assert.equal(title, name);
    assert.equal(stopPicture(title), icon);
  }
  for (const url of ['https://other.invalid/', 'http://malign.me/', 'https://malign.tech/?test',
    'https://malign.me/unknown', 'https://malign.io:3000/map.html']) assert.equal(destination(new URL(url)), '');
  assert.equal(stopPicture('unknown'), '✦');
});

test('same-book links stay native between the index and its chapters in either direction', () => {
  for (const [first, second] of [['heroes','hero-cz'], ['hero-cz','hero-eu'], ['muses','muse-gaia'], ['muse-tayo','muse-odin'], ['music','artists']]) {
    const a = at(first), b = at(second);
    b.hash = '#view-teens';
    assert.ok(sameBook(a, b));
    assert.ok(sameBook(b, a));
  }
  const hero = at('hero-cz');
  for (const other of [hero, at('muse-tayo'), at('music'), at('map'), at('hero'), new URL('https://other.invalid/heroes.html')]) {
    assert.equal(sameBook(hero, other), false);
  }
});
