/**
 * Converts Payload's Lexical rich text JSON into markdown.
 *
 * This walks the saved JSON directly instead of booting a headless Lexical editor,
 * so the plugin doesn't need to know the site's editor config. Unknown node types
 * fall back to their children's text, so content is never silently dropped.
 */

type LexicalNode = {
  [key: string]: unknown
  children?: LexicalNode[]
  type: string
}

export type LexicalUploadResolver = (node: LexicalNode) => Promise<string>

type Options = {
  /** Turns an internal link's `doc` (`{ relationTo, value }`) into a URL like `/about` */
  resolveInternalLink?: (doc: unknown) => Promise<string | undefined>
  /** Called for `upload` and `block` / `inlineBlock` nodes, which need data outside the rich text */
  resolveNode?: LexicalUploadResolver
}

// Lexical stores text formatting as a bit mask on each text node
const IS_BOLD = 1
const IS_ITALIC = 1 << 1
const IS_STRIKETHROUGH = 1 << 2
const IS_CODE = 1 << 4

export const isLexicalState = (value: unknown): value is { root: LexicalNode } =>
  typeof value === 'object' &&
  value !== null &&
  'root' in value &&
  typeof (value as { root: unknown }).root === 'object'

export const lexicalToMarkdown = async (value: unknown, options: Options = {}): Promise<string> => {
  if (!isLexicalState(value)) {
    return ''
  }
  const blocks = await serializeBlockChildren(value.root.children ?? [], options)
  return joinBlocks(blocks)
}

const joinBlocks = (parts: string[]): string =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n')

/** Block-level nodes (paragraphs, headings, lists...) become separate markdown chunks */
const serializeBlockChildren = async (nodes: LexicalNode[], options: Options) => {
  const out: string[] = []
  for (const node of nodes) {
    out.push(await serializeBlockNode(node, options))
  }
  return out
}

const serializeBlockNode = async (node: LexicalNode, options: Options): Promise<string> => {
  switch (node.type) {
    case 'block':
    case 'upload':
      return options.resolveNode ? options.resolveNode(node) : ''

    case 'code': {
      const language = typeof node.language === 'string' ? node.language : ''
      return '```' + language + '\n' + (await serializeInline(node.children, options)) + '\n```'
    }

    case 'heading': {
      const tag = typeof node.tag === 'string' ? node.tag : 'h2'
      const level = Number(tag.replace('h', '')) || 2
      return `${'#'.repeat(level)} ${await serializeInline(node.children, options)}`
    }

    case 'horizontalrule':
      return '---'

    case 'list':
      return serializeList(node, options, 0)

    case 'paragraph':
      return serializeInline(node.children, options)

    case 'quote': {
      const text = await serializeInline(node.children, options)
      return text
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n')
    }

    default:
      // Unknown block node: keep its text if it has any
      if (node.children) {
        const nested = await serializeBlockChildren(node.children, options)
        return joinBlocks(nested)
      }
      return serializeInlineNode(node, options)
  }
}

const serializeList = async (
  node: LexicalNode,
  options: Options,
  depth: number,
): Promise<string> => {
  const indent = '  '.repeat(depth)
  const lines: string[] = []
  let index = typeof node.start === 'number' ? node.start : 1

  for (const item of node.children ?? []) {
    // A list item that only holds another list is how Lexical stores nesting
    const nestedLists = (item.children ?? []).filter((child) => child.type === 'list')
    const inlineChildren = (item.children ?? []).filter((child) => child.type !== 'list')

    if (inlineChildren.length > 0) {
      let marker = '-'
      if (node.listType === 'number') {
        marker = `${index}.`
        index++
      } else if (node.listType === 'check') {
        marker = item.checked ? '- [x]' : '- [ ]'
      }
      lines.push(`${indent}${marker} ${await serializeInline(inlineChildren, options)}`)
    }

    for (const nested of nestedLists) {
      lines.push(await serializeList(nested, options, depth + 1))
    }
  }

  return lines.join('\n')
}

const serializeInline = async (nodes: LexicalNode[] | undefined, options: Options) => {
  let out = ''
  for (const node of nodes ?? []) {
    out += await serializeInlineNode(node, options)
  }
  return out
}

const serializeInlineNode = async (node: LexicalNode, options: Options): Promise<string> => {
  switch (node.type) {
    case 'autolink':
    case 'link': {
      const text = await serializeInline(node.children, options)
      const url = await getLinkUrl(node, options)
      return url ? `[${text}](${url})` : text
    }

    case 'inlineBlock':
      return options.resolveNode ? options.resolveNode(node) : ''

    case 'linebreak':
      return '  \n'

    case 'tab':
      return '\t'

    case 'text':
      return formatText(
        typeof node.text === 'string' ? node.text : '',
        typeof node.format === 'number' ? node.format : 0,
      )

    default:
      return serializeInline(node.children, options)
  }
}

const formatText = (text: string, format: number): string => {
  if (!text.trim()) {
    return text
  }
  if (format & IS_CODE) {
    return `\`${text}\``
  }
  // Keep surrounding spaces outside the markers, or markdown won't parse them
  const core = text.trim()
  const leadLength = text.length - text.trimStart().length
  const lead = text.slice(0, leadLength)
  const trail = text.slice(leadLength + core.length)
  let result = core
  if (format & IS_BOLD) {
    result = `**${result}**`
  }
  if (format & IS_ITALIC) {
    result = `_${result}_`
  }
  if (format & IS_STRIKETHROUGH) {
    result = `~~${result}~~`
  }
  return `${lead}${result}${trail}`
}

const getLinkUrl = async (node: LexicalNode, options: Options): Promise<string | undefined> => {
  const fields = (node.fields ?? {}) as Record<string, unknown>
  if (fields.linkType !== 'internal' && typeof fields.url === 'string' && fields.url) {
    return fields.url
  }
  // Internal links point at a document: `{ relationTo, value }`
  if (fields.doc && options.resolveInternalLink) {
    return options.resolveInternalLink(fields.doc)
  }
  return typeof fields.url === 'string' && fields.url ? fields.url : undefined
}
