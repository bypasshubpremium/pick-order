import { countRepeats, drawOrder, fingerprint, makeCode, parseCount, parseNames, recordText } from './draw.js'

const shownAtMost = 1000
const typingPause = 250

const byId = (id) => document.getElementById(id)
const namesInput = byId('names')
const countLine = byId('count')
const howManyInput = byId('winners')
const codeInput = byId('code')
const drawButton = byId('draw')
const message = byId('message')
const result = byId('result')
const resultTitle = byId('result-title')
const usedCode = byId('used-code')
const usedTotal = byId('used-total')
const usedMark = byId('used-mark')
const orderList = byId('order')
const more = byId('more')
const copyButton = byId('copy')
const copied = byId('copied')
const record = byId('record')

let version = 0
let countTimer = 0

const number = (value) => value.toLocaleString('en-US')

function say(text, isProblem = false) {
  message.textContent = text
  message.classList.toggle('problem', isProblem)
}

function describeList() {
  try {
    const names = parseNames(namesInput.value)
    const repeats = countRepeats(names)
    const total = names.length === 1 ? '1 entry' : `${number(names.length)} entries`
    const note = repeats ? ` ${number(repeats)} of them ${repeats === 1 ? 'repeats' : 'repeat'} another line, and each line is a separate chance.` : ''
    countLine.textContent = names.length ? `${total}.${note}` : ''
  } catch (error) {
    countLine.textContent = error.message
  }
}

function forget() {
  version += 1
  result.hidden = true
  say('')
}

function item(name) {
  const row = document.createElement('li')
  row.textContent = name
  return row
}

function show(draw) {
  const { code, names, picked, mark } = draw
  const all = picked.length === names.length
  resultTitle.textContent = all ? `Order of all ${number(names.length)}` : `Picked ${number(picked.length)} of ${number(names.length)}`
  usedCode.textContent = code
  usedTotal.textContent = number(names.length)
  usedMark.textContent = mark
  orderList.replaceChildren(...picked.slice(0, shownAtMost).map(item))
  more.textContent = picked.length > shownAtMost ? `The first ${number(shownAtMost)} are shown. The record has all ${number(picked.length)}.` : ''
  record.textContent = recordText(draw)
  copied.textContent = ''
  result.hidden = false
  say(all ? `Drawn. First: ${picked[0]}.` : `Drawn. First picked: ${picked[0]}.`)
}

function readList() {
  const names = parseNames(namesInput.value)
  if (names.length < 2) throw new Error('Type at least two names, one on each line.')
  const count = parseCount(howManyInput.value, names.length)
  if (count === null) throw new Error(`In "How many to pick", type a whole number from 1 to ${number(names.length)}, or leave it empty.`)
  return { names, count }
}

async function draw() {
  forget()
  const started = version
  drawButton.disabled = true
  try {
    const { names, count } = readList()
    const code = codeInput.value.trim() || makeCode()
    const order = await drawOrder(names, code)
    const mark = await fingerprint(names)
    if (started === version) show({ code, names, picked: order.slice(0, count), mark })
  } catch (error) {
    say(error.message, true)
  } finally {
    drawButton.disabled = false
  }
}

async function copyRecord() {
  try {
    await navigator.clipboard.writeText(record.textContent)
    copied.textContent = 'Copied.'
  } catch {
    copied.textContent = 'Copying did not work. Open "Full record" and copy it by hand.'
  }
}

namesInput.addEventListener('input', () => {
  forget()
  clearTimeout(countTimer)
  countTimer = setTimeout(describeList, typingPause)
})
howManyInput.addEventListener('input', forget)
codeInput.addEventListener('input', forget)
drawButton.addEventListener('click', draw)
copyButton.addEventListener('click', copyRecord)
describeList()
