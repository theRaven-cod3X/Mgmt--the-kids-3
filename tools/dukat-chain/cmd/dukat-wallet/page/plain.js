/** A line somebody typed, as plain text: letters, numbers and signs, no line breaks and nothing that can't be seen.
 * Unseen signs go first, because one may stand between two spaces or between a letter and its accent. So plain text
 * stays as it is when it is made plain again. */
export const plain = (text, most) => [...String(text).replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S}\s]/gu, '').replace(/\s+/g, ' ').normalize('NFC').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, most).join('').trim();
