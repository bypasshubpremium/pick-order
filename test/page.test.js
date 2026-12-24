import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const html = read('index.html')
const scripts = readdirSync(new URL('..', import.meta.url)).filter((name) => name.endsWith('.js'))

test('the page allows only its own files and no connections', () => {
  assert.ok(html.includes(`content="default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"`))
  assert.doesNotMatch(html, /\sstyle=|<style|\son[a-z]+=|https?:|(?:src|href)="\//)
})

test('nothing is stored, sent, put in the address or read as markup', () => {
  for (const name of scripts) assert.doesNotMatch(read(name), /localStorage|sessionStorage|fetch\(|XMLHttpRequest|console\.|innerHTML|outerHTML|insertAdjacentHTML|history\.|location\.|document\.title|Math\.random/, name)
})

test('every id the script asks for is in the page', () => {
  const asked = [...read('app.js').matchAll(/byId\('([\w-]+)'\)/g)].map((found) => found[1])
  assert.ok(asked.length >= 8)
  for (const id of asked) assert.ok(html.includes(`id="${id}"`), id)
})

test('the page says what a code does and does not prove', () => {
  assert.match(html, /does not show/)
  assert.match(html, /until they liked/)
})

test('dark mode and visible focus are styled, without gradients', () => {
  const css = read('style.css')
  assert.match(css, /prefers-color-scheme: dark/)
  assert.match(css, /:focus-visible/)
  assert.doesNotMatch(css, /gradient|https?:|@import/)
})
