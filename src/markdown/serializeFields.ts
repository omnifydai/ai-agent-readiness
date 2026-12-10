import type { Block, Field, PayloadRequest } from 'payload'

import { fieldAffectsData, tabHasName } from 'payload/shared'

import type { BlockData, BlockSerializer, SerializeFieldsFn } from '../types.js'

import { isCollectionSlug as isCollectionSlugFor } from '../utilities/collectionSlug.js'
import { lexicalToMarkdown } from './lexicalToMarkdown.js'

type Args = {
  req: PayloadRequest
  serializers: Record<string, BlockSerializer>
  /** Extra field names to leave out, from the plugin options */
  skipFields?: string[]
}

// Text fields with these names become headings instead of paragraphs
const HEADING_NAMES = /^(?:title|heading|headline)$/i
const SUBHEADING_NAMES = /^(?:subtitle|subheading|subheadline)$/i
// Fields that are bookkeeping, not content
const SKIP_NAMES = new Set(['blockName', 'blockType', 'id'])
// Settings-type text fields that hold IDs or styling, not words a reader sees
const SETTINGS_NAMES =
  /^(?:anchor|anchorid|anchorlink|htmlid|sectionid|blockid|cssclass|classname|customclass|slug)$/i
// A markdown link on its own, like `[Contact](/contact)`, used to turn link rows into a list
const LINK_ONLY = /^\[[^\]]*\]\([^)]*\)$/

const join = (parts: string[]) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n')

/**
 * Data fields at this level, looking inside rows and collapsibles (which don't nest data).
 * Payload's website-template link field puts `label`, `url` and `reference` inside rows.
 */
const flattenDataFields = (fields: Field[]): Field[] =>
  fields.flatMap((field) =>
    field.type === 'row' || field.type === 'collapsible'
      ? flattenDataFields(field.fields)
      : fieldAffectsData(field)
        ? [field]
        : [],
  )

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Builds the generic serializers for one request. They're created per request
 * because custom block serializers and upload lookups need `req`.
 */
export const createSerializer = ({ req, serializers, skipFields = [] }: Args) => {
  const extraSkips = new Set(skipFields)
  const shouldSkip = (name: string) =>
    SKIP_NAMES.has(name) || SETTINGS_NAMES.test(name) || extraSkips.has(name)

  const isCollectionSlug = (slug: unknown) => isCollectionSlugFor(req.payload, slug)

  /**
   * Turns a reference to another document into a site path: pages become `/slug`,
   * other collections `/collection/slug`. Accepts `{ relationTo, value }` or a bare ID.
   */
  const resolveInternalLink = async (
    reference: unknown,
    relationTo?: string | string[],
  ): Promise<string | undefined> => {
    let collection: unknown = typeof relationTo === 'string' ? relationTo : undefined
    let doc = reference

    if (isRecord(reference) && 'relationTo' in reference && 'value' in reference) {
      collection = reference.relationTo
      doc = reference.value
    }

    if ((typeof doc === 'string' || typeof doc === 'number') && isCollectionSlug(collection)) {
      try {
        // draft: true so links to pages that aren't published yet still resolve
        doc = await req.payload.findByID({ id: doc, collection, depth: 0, draft: true, req })
      } catch {
        return undefined
      }
    }

    if (!isRecord(doc) || typeof doc.slug !== 'string') {
      return undefined
    }
    const slug = isCollectionSlug(collection) ? collection : undefined
    if (!slug || slug === 'pages') {
      // The home page's slug is "home" but it lives at the site root
      return doc.slug === 'home' ? '/' : `/${doc.slug}`
    }
    return `/${slug}/${doc.slug}`
  }

  /**
   * Link groups look like `{ type, label, url, reference, newTab, appearance }`
   * (the shape used by Payload's website template). Returns undefined when `data` isn't a link.
   */
  const serializeLink = async (data: Record<string, unknown>, fields: Field[]) => {
    const dataFields = flattenDataFields(fields)
    const names = new Set(dataFields.map((field) => ('name' in field ? field.name : '')))
    const urlKey = ['url', 'href'].find((key) => names.has(key))
    if (!names.has('label') || (!urlKey && !names.has('reference'))) {
      return undefined
    }

    const label = typeof data.label === 'string' ? data.label : ''
    let href: string | undefined
    const wantsReference = data.type === 'reference' || (!urlKey && Boolean(data.reference))
    if (wantsReference && data.reference) {
      const referenceField = dataFields.find(
        (field) => 'name' in field && field.name === 'reference',
      )
      const relationTo =
        referenceField && 'relationTo' in referenceField ? referenceField.relationTo : undefined
      href = await resolveInternalLink(data.reference, relationTo)
    } else if (urlKey && typeof data[urlKey] === 'string') {
      href = data[urlKey]
    }

    if (!label && !href) {
      return ''
    }
    return href ? `[${label || href}](${href})` : label
  }

  /** Upload fields store an ID. Look the file up so we can print its URL and alt text. */
  const serializeUpload = async (value: unknown, relationTo: string | string[]) => {
    let collection: unknown = Array.isArray(relationTo) ? undefined : relationTo
    let doc: unknown = value

    // Uploads that allow several collections store `{ relationTo, value }`
    if (Array.isArray(relationTo) && isRecord(value)) {
      collection = value.relationTo
      doc = value.value
    }

    if ((typeof doc === 'string' || typeof doc === 'number') && isCollectionSlug(collection)) {
      try {
        doc = await req.payload.findByID({
          id: doc,
          collection,
          depth: 0,
          req,
        })
      } catch {
        return ''
      }
    }

    if (!isRecord(doc) || typeof doc.url !== 'string') {
      return ''
    }
    const label = [doc.alt, doc.filename].find(
      (value): value is string => typeof value === 'string' && value.length > 0,
    ) ?? ''
    const isImage = typeof doc.mimeType === 'string' ? doc.mimeType.startsWith('image/') : true
    return isImage ? `![${label}](${doc.url})` : `[${label}](${doc.url})`
  }

  /** Lexical upload and block nodes live inside rich text but need the same handling as fields */
  const resolveLexicalNode = async (node: Record<string, unknown>) => {
    if (node.type === 'upload') {
      return serializeUpload(node.value, String(node.relationTo))
    }
    if (isRecord(node.fields) && typeof node.fields.blockType === 'string') {
      return serializeBlocks([node.fields as BlockData], [])
    }
    return ''
  }

  /** Fallback when we have data but no field config: print every string we can find */
  const serializeUnknown = (data: unknown): string => {
    if (typeof data === 'string') {
      return data
    }
    if (Array.isArray(data)) {
      return join(data.map(serializeUnknown))
    }
    if (isRecord(data)) {
      return join(
        Object.entries(data)
          .filter(([key]) => !shouldSkip(key))
          .map(([, value]) => serializeUnknown(value)),
      )
    }
    return ''
  }

  const serializeFields: SerializeFieldsFn = async ({ data, fields }) => {
    const out: string[] = []

    // A link group (label + url or reference) reads better as one markdown link
    const link = await serializeLink(data, fields)
    if (link !== undefined) {
      return link
    }

    for (const field of fields) {
      if (fieldAffectsData(field)) {
        if (shouldSkip(field.name) || field.hidden || field.admin?.hidden) {
          continue
        }
      }
      out.push(await serializeField(field, data))
    }

    return join(out)
  }

  const serializeField = async (field: Field, data: Record<string, unknown>): Promise<string> => {
    switch (field.type) {
      case 'array': {
        const rows = data[field.name]
        if (!Array.isArray(rows)) {
          return ''
        }
        const parts: string[] = []
        for (const row of rows) {
          if (isRecord(row)) {
            parts.push(await serializeFields({ data: row, fields: field.fields }))
          }
        }
        // Rows that are each just a link (a button row, a nav list) become a bullet list
        const cleaned = parts.map((part) => part.trim()).filter(Boolean)
        if (cleaned.length > 1 && cleaned.every((part) => LINK_ONLY.test(part))) {
          return cleaned.map((part) => `- ${part}`).join('\n')
        }
        return join(cleaned)
      }

      case 'blocks': {
        const blocks = data[field.name]
        return Array.isArray(blocks)
          ? serializeBlocks(blocks as BlockData[], getBlockConfigs(field, req))
          : ''
      }

      case 'collapsible':
      case 'row':
        // Layout-only fields: their children's data sits on the same level
        return serializeFields({ data, fields: field.fields })

      case 'group': {
        const groupData = 'name' in field && field.name ? data[field.name] : data
        return isRecord(groupData) ? serializeFields({ data: groupData, fields: field.fields }) : ''
      }

      case 'richText':
        return lexicalToMarkdown(data[field.name], {
          resolveInternalLink: (doc) => resolveInternalLink(doc),
          resolveNode: resolveLexicalNode,
        })

      case 'tabs': {
        const parts: string[] = []
        for (const tab of field.tabs) {
          const tabData = tabHasName(tab) ? data[tab.name] : data
          if (isRecord(tabData)) {
            parts.push(await serializeFields({ data: tabData, fields: tab.fields }))
          }
        }
        return join(parts)
      }

      case 'text': {
        const value = data[field.name]
        if (typeof value !== 'string' || !value.trim()) {
          return ''
        }
        if (HEADING_NAMES.test(field.name)) {
          return `## ${value}`
        }
        if (SUBHEADING_NAMES.test(field.name)) {
          return `### ${value}`
        }
        return value
      }

      case 'textarea': {
        const value = data[field.name]
        return typeof value === 'string' ? value : ''
      }

      case 'upload':
        return data[field.name] ? serializeUpload(data[field.name], field.relationTo) : ''

      default:
        // select, checkbox, number, date, relationship, json...: settings, not page content
        return ''
    }
  }

  const serializeBlocks = async (blocks: BlockData[], blockConfigs: Block[]): Promise<string> => {
    const parts: string[] = []

    for (const block of blocks) {
      if (!isRecord(block) || typeof block.blockType !== 'string') {
        continue
      }
      const blockConfig =
        blockConfigs.find((config) => config.slug === block.blockType) ??
        findGlobalBlock(block.blockType, req)

      const defaultSerializer = async () =>
        blockConfig
          ? serializeFields({ data: block, fields: blockConfig.fields })
          : serializeUnknown(block)

      const custom = serializers[block.blockType]
      parts.push(
        custom
          ? await custom({ block, blockConfig, defaultSerializer, req, serializeFields })
          : await defaultSerializer(),
      )
    }

    return join(parts)
  }

  return { serializeBlocks, serializeFields }
}

/** Blocks can be inline on the field or referenced by slug from `config.blocks` */
export const getBlockConfigs = (
  field: { blockReferences?: (Block | string)[]; blocks: Block[] },
  req: PayloadRequest,
): Block[] => {
  const references = (field.blockReferences ?? []).map((ref) =>
    typeof ref === 'string' ? findGlobalBlock(ref, req) : ref,
  )
  return [...field.blocks, ...references].filter((block): block is Block => Boolean(block))
}

const findGlobalBlock = (slug: string, req: PayloadRequest): Block | undefined =>
  req.payload.config.blocks?.find((block) => block.slug === slug)
