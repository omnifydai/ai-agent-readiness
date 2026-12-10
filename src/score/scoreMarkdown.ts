/**
 * A simple, explainable AI readiness score (0-100) for one page's markdown.
 *
 * Each check has a weight; the score is the share of weight that passes. Every failed check
 * comes with a tip, so editors know what to fix. Pure function: easy to test and reuse.
 */

export type ReadinessCheck = {
  id: string
  label: string
  passed: boolean
  /** What to do when the check fails */
  tip: string
  weight: number
}

export type ReadinessScore = {
  checks: ReadinessCheck[]
  /** 0-100 */
  score: number
  wordCount: number
}

type Extra = {
  /** The page's SEO meta description, when the collection has a `meta` group (SEO plugin) */
  metaDescription?: unknown
}

const VAGUE_LINK_TEXT = /\[(?:click here|here|read more|learn more|more|link|this)\]\(/i
const EMPTY_IMAGE_ALT = /!\[\s*\]\(/

const countWords = (text: string) =>
  text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // keep link text, drop URLs
    .replace(/[#>*_`~-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length

export const scoreMarkdown = (markdown: string, extra: Extra = {}): ReadinessScore => {
  // Ignore code blocks; they aren't prose
  const text = markdown.replace(/```[\s\S]*?```/g, '')
  const lines = text.split('\n')
  const headings = lines
    .map((line) => /^(#{1,6}) \S/.exec(line)?.[1].length)
    .filter((level): level is number => typeof level === 'number')
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
  const paragraphs = blocks.filter((block) => !/^(?:#|>|- |\d+\. |!\[)/.test(block))
  const wordCount = countWords(text)

  const longestParagraph = Math.max(0, ...paragraphs.map(countWords))
  const headingJumps = headings.some((level, i) => i > 0 && level - headings[i - 1] > 1)

  const checks: ReadinessCheck[] = [
    {
      id: 'title',
      label: 'Has a page title (H1)',
      passed: headings.includes(1),
      tip: 'Give the page a title so the markdown starts with a clear H1.',
      weight: 15,
    },
    {
      id: 'sections',
      label: 'Split into sections with H2 headings',
      passed: headings.filter((level) => level === 2).length >= (wordCount > 300 ? 2 : 1),
      tip: 'Add H2 headings (block headings or rich-text headings) so AI tools can see the structure.',
      weight: 15,
    },
    {
      id: 'heading-order',
      label: 'Heading levels don’t skip',
      passed: !headingJumps,
      tip: 'Don’t jump from H2 to H4. Use the next level down so the outline makes sense.',
      weight: 10,
    },
    {
      id: 'length',
      label: 'Enough content (300+ words)',
      passed: wordCount >= 300,
      tip: `The page has ${wordCount} words. Thin pages are rarely quoted; aim for at least 300.`,
      weight: 15,
    },
    {
      id: 'paragraphs',
      label: 'Paragraphs are short (under 120 words)',
      passed: longestParagraph <= 120,
      tip: `The longest paragraph has ${longestParagraph} words. Break it up; short paragraphs are easier to quote.`,
      weight: 10,
    },
    {
      id: 'image-alt',
      label: 'Images have alt text',
      passed: !EMPTY_IMAGE_ALT.test(text),
      tip: 'Add alt text to every image in the Media collection. AI tools can’t see images without it.',
      weight: 10,
    },
    {
      id: 'link-text',
      label: 'Links have descriptive text',
      passed: !VAGUE_LINK_TEXT.test(text),
      tip: 'Replace “click here” or “read more” with text that says where the link goes.',
      weight: 10,
    },
    {
      id: 'lists',
      label: 'Uses lists for scannable info',
      passed: /^(?:\s*- |\s*\d+\. )/m.test(text),
      tip: 'Turn steps, features or key points into a bulleted or numbered list.',
      weight: 5,
    },
  ]

  if (extra.metaDescription !== undefined) {
    const description = typeof extra.metaDescription === 'string' ? extra.metaDescription.trim() : ''
    checks.push({
      id: 'meta-description',
      label: 'Has a meta description (50-160 characters)',
      passed: description.length >= 50 && description.length <= 160,
      tip: description
        ? `The meta description is ${description.length} characters. Aim for 50-160.`
        : 'Write a meta description in the SEO tab. It’s often used as the summary of the page.',
      weight: 10,
    })
  }

  const total = checks.reduce((sum, check) => sum + check.weight, 0)
  const passed = checks.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0)

  return { checks, score: Math.round((passed / total) * 100), wordCount }
}
