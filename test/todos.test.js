import { describe, expect, it } from 'vitest'
import { parseTitle, parseUpdate, toTodo } from '../worker/todos.js'

describe('parseTitle', () => {
  it('returns the trimmed title when it is usable', () => {
    expect(parseTitle('  Buy milk  ')).toEqual({ ok: true, title: 'Buy milk' })
  })

  it.each([
    ['an empty string', ''],
    ['spaces only', '   '],
    ['tabs and newlines only', '\t\n '],
  ])('rejects %s as a missing title', (_label, raw) => {
    expect(parseTitle(raw)).toEqual({ ok: false, error: 'Title is required' })
  })

  it.each([
    ['a number', 42],
    ['null', null],
    ['undefined', undefined],
    ['an object', { title: 'Buy milk' }],
    ['an array', ['Buy milk']],
    ['a boolean', true],
  ])('treats %s as a missing title rather than coercing it', (_label, raw) => {
    expect(parseTitle(raw)).toEqual({ ok: false, error: 'Title is required' })
  })

  it('accepts a title of exactly 200 characters', () => {
    const title = 'a'.repeat(200)
    expect(parseTitle(title)).toEqual({ ok: true, title })
  })

  it('rejects a title longer than 200 characters', () => {
    expect(parseTitle('a'.repeat(201))).toEqual({
      ok: false,
      error: 'Title must be 200 characters or fewer',
    })
  })

  it('trims before measuring length, so 200 characters padded with spaces still fits', () => {
    const title = 'a'.repeat(200)
    expect(parseTitle(`   ${title}   `)).toEqual({ ok: true, title })
  })
})

describe('parseUpdate', () => {
  const existing = { title: 'Buy milk', completed: false }

  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('reports a 404 when the existing todo is %s', (_label, missing) => {
    expect(parseUpdate({ title: 'Buy bread' }, missing)).toEqual({
      ok: false,
      status: 404,
      error: 'Todo not found',
    })
  })

  it('reports the 404 before validating the patch, so a bad patch on a missing todo is still a 404', () => {
    expect(parseUpdate({ title: '', completed: 'yes' }, undefined)).toEqual({
      ok: false,
      status: 404,
      error: 'Todo not found',
    })
  })

  // Regression guard: an absent field must be carried over, never blanked.
  it('leaves both fields untouched when the patch is empty', () => {
    expect(parseUpdate({}, { title: 'Buy milk', completed: true })).toEqual({
      ok: true,
      next: { title: 'Buy milk', completed: true },
    })
  })

  // Regression guard: patching one field must not blank the other.
  it('keeps the existing completed flag when only the title is patched', () => {
    expect(parseUpdate({ title: 'Buy bread' }, { title: 'Buy milk', completed: true })).toEqual({
      ok: true,
      next: { title: 'Buy bread', completed: true },
    })
  })

  it('keeps the existing title when only completed is patched', () => {
    expect(parseUpdate({ completed: true }, existing)).toEqual({
      ok: true,
      next: { title: 'Buy milk', completed: true },
    })
  })

  // `'title' in patch` requires an object. The HTTP shell is responsible for
  // normalising a null / 42 / "str" JSON body to {} before calling the core,
  // and {} must then be a clean no-op update.
  it('treats the normalised empty-object patch from a non-object request body as a no-op', () => {
    expect(parseUpdate({}, existing)).toEqual({ ok: true, next: { ...existing } })
  })

  it('applies the title patch through parseTitle, trimming it', () => {
    expect(parseUpdate({ title: '  Buy bread  ' }, existing)).toEqual({
      ok: true,
      next: { title: 'Buy bread', completed: false },
    })
  })

  it.each([
    ['an empty title', '   ', 'Title is required'],
    ['a non-string title', 42, 'Title is required'],
    ['an over-long title', 'a'.repeat(201), 'Title must be 200 characters or fewer'],
  ])('propagates the parseTitle error for %s as a 400', (_label, title, error) => {
    expect(parseUpdate({ title }, existing)).toEqual({ ok: false, status: 400, error })
  })

  it.each([
    ['the number 0', 0],
    ['the number 1', 1],
    ["the string 'true'", 'true'],
    ["the string 'false'", 'false'],
    ['null', null],
    ['undefined', undefined],
    ['an object', {}],
  ])('rejects %s as a completed value', (_label, completed) => {
    expect(parseUpdate({ completed }, existing)).toEqual({
      ok: false,
      status: 400,
      error: 'Completed must be a boolean',
    })
  })

  it('accepts false as a real completed value rather than treating it as absent', () => {
    expect(parseUpdate({ completed: false }, { title: 'Buy milk', completed: true })).toEqual({
      ok: true,
      next: { title: 'Buy milk', completed: false },
    })
  })

  it('applies a title and a completed flag together', () => {
    expect(parseUpdate({ title: '  Buy bread  ', completed: true }, existing)).toEqual({
      ok: true,
      next: { title: 'Buy bread', completed: true },
    })
  })

  it('ignores keys that are not title or completed', () => {
    expect(parseUpdate({ id: 99, createdAt: 'nonsense' }, existing)).toEqual({
      ok: true,
      next: { ...existing },
    })
  })
})

describe('toTodo', () => {
  it('maps a completed row to booleans and camelCases created_at', () => {
    expect(toTodo({ id: 1, title: 'Buy milk', completed: 1, created_at: '2026-08-26T00:00:00Z' })).toEqual({
      id: 1,
      title: 'Buy milk',
      completed: true,
      createdAt: '2026-08-26T00:00:00Z',
    })
  })

  it('maps the SQLite 0 integer to false', () => {
    expect(toTodo({ id: 2, title: 'Buy bread', completed: 0, created_at: '2026-08-26T00:00:00Z' })).toEqual({
      id: 2,
      title: 'Buy bread',
      completed: false,
      createdAt: '2026-08-26T00:00:00Z',
    })
  })
})
