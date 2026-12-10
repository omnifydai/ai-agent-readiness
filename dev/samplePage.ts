/**
 * A sample page with one of each block, used by the seed and the integration tests.
 * The rich text is Lexical JSON, the same shape the admin editor saves.
 */

type LexicalNode = { [key: string]: unknown; type: string; version: number }

const text = (value: string, format = 0): LexicalNode => ({
  type: 'text',
  detail: 0,
  format,
  mode: 'normal',
  style: '',
  text: value,
  version: 1,
})

const element = (
  type: string,
  children: LexicalNode[],
  extra: Record<string, unknown> = {},
) => ({
  type,
  children,
  direction: 'ltr' as const,
  format: '' as const,
  indent: 0,
  version: 1,
  ...extra,
})

export const sampleRichText = {
  root: element('root', [
    element('heading', [text('Why AI readiness matters')], { tag: 'h2' }),
    element('paragraph', [
      text('Search assistants read your pages as '),
      text('plain text', 1),
      text(', so '),
      text('structure', 2),
      text(' matters.'),
    ]),
    element(
      'list',
      [
        element('listitem', [text('Clear headings')], { value: 1 }),
        element('listitem', [text('Short paragraphs')], { value: 2 }),
      ],
      { listType: 'bullet', start: 1, tag: 'ul' },
    ),
  ]),
}

export const samplePage = {
  slug: 'welcome',
  layout: [
    {
      blockType: 'hero' as const,
      heading: 'Welcome to our site',
      subheading: 'We help teams ship faster.',
    },
    {
      blockType: 'content' as const,
      content: sampleRichText,
    },
    {
      blockType: 'cta' as const,
      body: 'Book a 20 minute call with our team.',
      heading: 'Ready to talk?',
      links: [{ label: 'Contact us', url: 'https://example.com/contact' }],
    },
  ],
  title: 'Welcome',
}
