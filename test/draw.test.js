import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { countRepeats, drawOrder, fingerprint, makeCode, maxEntries, maxNameLength, normaliseCode, parseCount, parseNames, pickIndex, recordText, shuffle } from '../draw.js'

const source = (words) => {
  const queue = [...words]
  return () => queue.shift()
}

const digest = (data) => createHash('sha256').update(data).digest()

/** A second reading of the rule written in the README, using Node's SHA-256. */
function expectedOrder(names, seed) {
  const list = [...names].sort()
  const key = digest(`pick-order v1\n${seed}\n${list.join('\n')}`)
  let block = 0
  let words = []
  const next = () => {
    if (words.length === 0) {
      const counter = Buffer.alloc(4)
      counter.writeUInt32BE(block++)
      const hash = digest(Buffer.concat([key, counter]))
      words = Array.from({ length: 8 }, (_, i) => hash.readUInt32BE(i * 4))
    }
    return words.shift()
  }
  for (let last = list.length - 1; last > 0; last -= 1) {
    const limit = 2 ** 32 - (2 ** 32 % (last + 1))
    let word = next()
    while (word >= limit) word = next()
    const chosen = word % (last + 1)
    ;[list[last], list[chosen]] = [list[chosen], list[last]]
  }
  return list
}

test('names are one per line, tidied and put in one fixed order', () => {
  assert.deepEqual(parseNames('  Bora \r\n\r\nAyse\t  Gul\rcem\n   \n'), ['Ayse Gul', 'Bora', 'cem'])
  assert.deepEqual(parseNames(''), [])
  assert.deepEqual(parseNames('\n\n \n'), [])
  assert.deepEqual(parseNames('\uFEFFzoe\nzoe'), ['zoe', 'zoe'])
})

test('Turkish names keep their letters, however they were typed', () => {
  const names = parseNames('ahmet\nŞule\nI\u0307pek\nIlgaz\nÇağla\nAys\u0327e\nBora')
  assert.deepEqual(names, ['Ayşe', 'Bora', 'Ilgaz', 'ahmet', 'Çağla', 'İpek', 'Şule'])
})

test('a list that is too big is refused with a sentence', () => {
  assert.equal(parseNames('a\n'.repeat(maxEntries)).length, maxEntries)
  assert.throws(() => parseNames('a\n'.repeat(maxEntries + 1)), /100,000 names/)
  assert.throws(() => parseNames('x'.repeat(maxNameLength + 1)), /200 characters/)
  assert.throws(() => parseNames('x'.repeat(5_000_000)), /200 characters/)
})

test('only letters and digits of a code count', () => {
  assert.equal(normaliseCode(' k7qm-2f9d xh4r '), 'K7QM2F9DXH4R')
  assert.equal(normaliseCode('１２３'), '123')
  assert.equal(normaliseCode('1.234,50'), '123450')
  assert.equal(normaliseCode('şans ı'), 'ŞANSI')
  assert.equal(normaliseCode(' - . '), '')
})

test('a new code avoids look-alikes and throws away bytes that would bias it', () => {
  const queue = [255, 248, 0, 247, 30, 31]
  const fake = (array) => {
    for (let i = 0; i < array.length; i += 1) array[i] = queue.length ? queue.shift() : 1
    return array
  }
  assert.equal(makeCode(fake), '2ZZ2-3333-3333')
  for (let i = 0; i < 50; i += 1) assert.match(makeCode(), /^([2-9A-HJKMNP-Z]{4}-){2}[2-9A-HJKMNP-Z]{4}$/)
  assert.notEqual(makeCode(), makeCode())
})

test('a word past the last whole multiple is thrown away', async () => {
  assert.equal(await pickIndex(3, source([4294967295, 5])), 2)
  assert.equal(await pickIndex(3, source([4294967294])), 2)
  assert.equal(await pickIndex(4, source([4294967295])), 3)
})

test('the shuffle works from the last place to the first', async () => {
  const names = Object.freeze(['a', 'b', 'c', 'd'])
  assert.deepEqual(await shuffle(names, source([0, 0, 0])), ['b', 'c', 'd', 'a'])
  assert.deepEqual(await shuffle(names, source([3, 2, 1])), ['a', 'b', 'c', 'd'])
  assert.deepEqual(await shuffle([], source([])), [])
  assert.deepEqual(await shuffle(['a'], source([])), ['a'])
})

test('a draw follows the written rule, for short and long lists', async () => {
  const lists = [['solo'], ['Ali', 'Veli'], parseNames('ahmet\nŞule\nİpek\nIlgaz\nÇağla'), Array.from({ length: 2000 }, (_, i) => `ticket ${i}`)]
  for (const names of lists) assert.deepEqual(await drawOrder(names, 'K7QM-2F9D-XH4R'), expectedOrder(names, 'K7QM2F9DXH4R'))
})

test('the same list and code give the same result, whatever order or case they arrive in', async () => {
  const names = Object.freeze(['Deniz', 'Ece', 'Can', 'Bora', 'Ada', 'Filiz', 'Gül', 'Han'])
  const first = await drawOrder(names, 'abcd-1234')
  assert.deepEqual(await drawOrder([...names].reverse(), ' ABCD 1234 '), first)
  assert.deepEqual([...first].sort(), [...names].sort())
  assert.notDeepEqual(await drawOrder(names, 'abcd-1235'), first)
  assert.notDeepEqual(await drawOrder([...names, 'Ilk'], 'abcd-1234'), first)
})

test('a draw needs a code with something in it', async () => {
  await assert.rejects(drawOrder(['a', 'b'], ' -- '), /letters or digits/)
})

test('all six orders of three names come up about equally often', async () => {
  const seen = new Map()
  for (let seed = 0; seed < 6000; seed += 1) {
    const order = (await drawOrder(['a', 'b', 'c'], `seed ${seed}`)).join('')
    seen.set(order, (seen.get(order) ?? 0) + 1)
  }
  assert.equal(seen.size, 6)
  for (const [order, times] of seen) assert.ok(times > 880 && times < 1120, `${order} ${times}`)
})

test('the fingerprint names the list, not the order it was typed in', async () => {
  const hex = digest('Ada\nBora').toString('hex')
  const expected = `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`
  assert.equal(await fingerprint(['Bora', 'Ada']), expected)
  assert.notEqual(await fingerprint(['Ada', 'Bora', 'Bora']), expected)
})

test('how many to pick: empty means everyone', () => {
  assert.equal(parseCount('', 5), 5)
  assert.equal(parseCount('  ', 5), 5)
  assert.equal(parseCount(' 3 ', 5), 3)
  assert.equal(parseCount('007', 9), 7)
  for (const text of ['0', '-1', '6', '2,5', '2.5', '1e1', 'two', '٣', '9'.repeat(1000)]) assert.equal(parseCount(text, 5), null, text.slice(0, 10))
})

test('repeated entries are counted', () => {
  assert.equal(countRepeats(['a', 'a', 'a', 'b', 'b', 'c']), 3)
  assert.equal(countRepeats(['a', 'b']), 0)
  assert.equal(countRepeats([]), 0)
})

test('the record holds everything needed to repeat the draw', () => {
  const text = recordText({ code: 'ABCD-EFGH-JKMN', names: ['Ada', 'Bora', 'Can'], picked: ['Can', 'Ada'], mark: '1111-2222-3333-4444' })
  assert.equal(text, ['Draw record (pick-order v1)', 'Code: ABCD-EFGH-JKMN', 'Entries: 3', 'List fingerprint: 1111-2222-3333-4444', 'Picked: 2', '', 'Result:', '1. Can', '2. Ada', '', 'List:', 'Ada', 'Bora', 'Can', ''].join('\n'))
})
