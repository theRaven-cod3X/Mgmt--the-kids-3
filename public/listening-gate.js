// Euterpe's shelves (patron-music.html): the official YouTube links wait in a <template> until a grown-up confirms
// they are 18 or older. The answer lasts for this visit only: nothing is stored, sent or played.
const button = /** @type {HTMLButtonElement | null} */ (document.getElementById('listening-adult'));
const shelves = /** @type {HTMLTemplateElement | null} */ (document.getElementById('listening-shelves'));
const place = document.getElementById('listening-links');
if (button && shelves && place) {
  button.hidden = false;
  button.addEventListener('click', () => {
    place.replaceChildren(shelves.content.cloneNode(true));
    button.setAttribute('aria-expanded', 'true');
    button.hidden = true;
    place.focus();
  }, { once: true });
}
