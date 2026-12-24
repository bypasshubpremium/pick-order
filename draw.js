export const maxEntries = 100_000
export const maxNameLength = 200

const codeLetters = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const codeLength = 12
const wordsPerBlock = 8
const mostBlocksAtOnce = 64

/** @typedef {() => number | Promise<number>} NextWord returns the next 32-bit number */

/**
 * One entry per line, tidied and sorted so that typing order does not matter.
 * @param {string} text
 * @returns {string[]}
 */
export function parseNames(text) {
  const names = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.normalize('NFC').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .sort()
  if (names.length > maxEntries) throw new Error(`That is more than ${maxEntries.toLocaleString('en-US')} names. Split the list into smaller draws.`)
  if (names.some((name) => name.length > maxNameLength)) throw new Error(`One line is longer than ${maxNameLength} characters. Put one name on each line.`)
  return names
}

/**
 * @param {string} code
 * @returns {string} the letters and digits of the code, in capitals
 */
export function normaliseCode(code) {
  return code.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * @param {(bytes: Uint8Array) => Uint8Array} [fill] source of random bytes
 * @returns {string} a code such as K7QM-2F9D-XH4R
 */
export function makeCode(fill = (bytes) => crypto.getRandomValues(bytes)) {
  const limit = 256 - (256 % codeLetters.length)
  let code = ''
  while (code.length < codeLength) {
    const usable = [...fill(new Uint8Array(16))].filter((byte) => byte < limit)
    code += usable.slice(0, codeLength - code.length).map((byte) => codeLetters[byte % codeLetters.length]).join('')
  }
  return code.match(/.{4}/g).join('-')
}

async function sha256(data) {
  if (!globalThis.crypto?.subtle) throw new Error('Open this page over https (or on localhost). Drawing needs it.')
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
}

function withCounter(key, counter) {
  const input = new Uint8Array(key.length + 4)
  input.set(key)
  new DataView(input.buffer).setUint32(key.length, counter)
  return input
}

function readWords(hash) {
  const view = new DataView(hash.buffer)
  return Array.from({ length: wordsPerBlock }, (_, index) => view.getUint32(index * 4))
}

/** Words from SHA-256(key, block number), block after block. */
function wordSource(key) {
  let words = []
  let used = 0
  let block = 0
  let size = 1
  return async () => {
    if (used === words.length) {
      const hashes = await Promise.all(Array.from({ length: size }, (_, index) => sha256(withCounter(key, block + index))))
      words = hashes.flatMap(readWords)
      used = 0
      block += size
      size = Math.min(size * 2, mostBlocksAtOnce)
    }
    used += 1
    return words[used - 1]
  }
}

/**
 * A number from 0 to count - 1, each equally likely.
 * @param {number} count
 * @param {NextWord} nextWord
 * @returns {Promise<number>}
 */
export async function pickIndex(count, nextWord) {
  const limit = 2 ** 32 - (2 ** 32 % count)
  let word = await nextWord()
  while (word >= limit) word = await nextWord()
  return word % count
}

/**
 * Fisher-Yates shuffle, from the last place to the first.
 * @param {readonly string[]} items
 * @param {NextWord} nextWord
 * @returns {Promise<string[]>} a new array
 */
export async function shuffle(items, nextWord) {
  const result = [...items]
  for (let last = result.length - 1; last > 0; last -= 1) {
    const chosen = await pickIndex(last + 1, nextWord)
    const moved = result[last]
    result[last] = result[chosen]
    result[chosen] = moved
  }
  return result
}

/**
 * The order that this list and this code always give.
 * @param {readonly string[]} names as returned by parseNames
 * @param {string} code
 * @returns {Promise<string[]>}
 */
export async function drawOrder(names, code) {
  const seed = normaliseCode(code)
  if (!seed) throw new Error('The code needs some letters or digits. Clear the box to get a random one.')
  const list = [...names].sort()
  const key = await sha256(`pick-order v1\n${seed}\n${list.join('\n')}`)
  return shuffle(list, wordSource(key))
}

/**
 * A short mark of the list, to compare two lists without reading them.
 * @param {readonly string[]} names
 * @returns {Promise<string>}
 */
export async function fingerprint(names) {
  const hash = await sha256([...names].sort().join('\n'))
  const hex = Array.from(hash.slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return hex.match(/.{4}/g).join('-')
}

/**
 * @param {string} text the "how many" box
 * @param {number} total entries in the list
 * @returns {number | null} null when it is not a whole number from 1 to total
 */
export function parseCount(text, total) {
  const typed = text.trim()
  if (!typed) return total
  if (!/^\d{1,9}$/.test(typed)) return null
  const count = Number(typed)
  return count >= 1 && count <= total ? count : null
}

/**
 * @param {readonly string[]} sorted
 * @returns {number} entries that repeat the one before
 */
export function countRepeats(sorted) {
  return sorted.filter((name, index) => index > 0 && name === sorted[index - 1]).length
}

/**
 * @param {{ code: string, names: readonly string[], picked: readonly string[], mark: string }} draw
 * @returns {string} everything someone needs to repeat the draw
 */
export function recordText({ code, names, picked, mark }) {
  const lines = [
    'Draw record (pick-order v1)',
    `Code: ${code}`,
    `Entries: ${names.length}`,
    `List fingerprint: ${mark}`,
    `Picked: ${picked.length}`,
    '',
    'Result:',
    ...picked.map((name, index) => `${index + 1}. ${name}`),
    '',
    'List:',
    ...names,
    '',
  ]
  return lines.join('\n')
}
