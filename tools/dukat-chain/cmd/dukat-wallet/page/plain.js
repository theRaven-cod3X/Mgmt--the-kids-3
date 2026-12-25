/** A line somebody typed, as plain text: letters, numbers and signs, no line breaks and nothing that can't be seen. */
export const plain = (text, most) => [...String(text).normalize('NFC').replace(/\s+/g, ' ').replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S} ]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, most).join('').trim();
