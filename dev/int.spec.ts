import type { Payload } from 'payload'

import config from '@payload-config'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { lexicalToMarkdown } from '../src/markdown/lexicalToMarkdown.js'
import { samplePage, sampleRichText } from './samplePage.js'

let payload: Payload

afterAll(async () => {
  await payload.destroy()
})

beforeAll(async () => {
  payload = await getPayload({ config })
})

describe('lexicalToMarkdown', () => {
  test('converts headings, inline formatting and lists', async () => {
    const markdown = await lexicalToMarkdown(sampleRichText)

    expect(markdown).toBe(
      [
        '## Why AI readiness matters',
        'Search assistants read your pages as **plain text**, so _structure_ matters.',
        '- Clear headings\n- Short paragraphs',
      ].join('\n\n'),
    )
  })

  test('returns an empty string for empty or invalid input', async () => {
    expect(await lexicalToMarkdown(null)).toBe('')
    expect(await lexicalToMarkdown({ foo: 'bar' })).toBe('')
  })
})

describe('AI Readiness plugin', () => {
  test('adds the markdown field to pages', () => {
    const fields = payload.collections.pages.config.flattenedFields
    expect(fields.find((field) => field.name === 'markdown')?.type).toBe('code')
  })

  test('generates markdown from blocks when a page is created', async () => {
    const page = await payload.create({
      collection: 'pages',
      data: { ...samplePage, slug: 'markdown-test' },
    })

    expect(page.markdown).toBe(
      [
        '# Welcome',
        '## Welcome to our site',
        'We help teams ship faster.',
        '## Why AI readiness matters',
        'Search assistants read your pages as **plain text**, so _structure_ matters.',
        '- Clear headings\n- Short paragraphs',
        // the cta block uses the custom serializer from dev/serializers.ts
        '> **Ready to talk?**\n>\n> Book a 20 minute call with our team.',
        '- [Contact us](https://example.com/contact)',
      ].join('\n\n') + '\n',
    )
  })

  test('keeps block markdown when only the title changes', async () => {
    const page = await payload.create({
      collection: 'pages',
      data: { ...samplePage, slug: 'partial-update-test' },
    })

    const updated = await payload.update({
      id: page.id,
      collection: 'pages',
      data: { title: 'Renamed' },
    })

    expect(updated.markdown).toMatch(/^# Renamed\n/)
    expect(updated.markdown).toContain('## Welcome to our site')
  })

  test('ignores markdown sent by the client', async () => {
    const page = await payload.create({
      collection: 'pages',
      data: { ...samplePage, slug: 'overwrite-test', markdown: 'hacked' },
    })

    expect(page.markdown).not.toBe('hacked')
  })
})
