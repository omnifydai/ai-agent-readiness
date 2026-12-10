import type { Block, CollectionSlug, Field, PayloadRequest } from 'payload'

/**
 * One block as it is stored on the document: `{ blockType, id, blockName, ...fields }`.
 */
export type BlockData = {
  [key: string]: unknown
  blockName?: null | string
  blockType: string
  id?: null | string
}

/**
 * Turns a list of fields plus their data into markdown, using the plugin's generic rules.
 * Handed to custom serializers so they can reuse it for part of a block.
 */
export type SerializeFieldsFn = (args: {
  data: Record<string, unknown>
  fields: Field[]
}) => Promise<string>

export type BlockSerializerArgs = {
  /** The block's data from the document */
  block: BlockData
  /** The block's config, when the plugin could find it */
  blockConfig?: Block
  /** Runs the built-in generic serializer for this block, so you can wrap or tweak its output */
  defaultSerializer: () => Promise<string>
  req: PayloadRequest
  serializeFields: SerializeFieldsFn
}

/**
 * Return markdown for one block. Return an empty string to leave the block out.
 */
export type BlockSerializer = (args: BlockSerializerArgs) => Promise<string> | string

export type AiReadinessCollectionOptions = {
  /**
   * Find docs with no markdown when Payload starts and generate it. Useful after installing the
   * plugin on a site that already has pages. Runs in the background and only touches empty docs.
   * @default false
   */
  backfillOnInit?: boolean
  /**
   * Name of the blocks field to read. Can sit at the top level or inside tabs, rows or collapsibles.
   * @default 'layout'
   */
  blocksField?: string
  /**
   * Regenerate the markdown on every save. Set to `false` to only generate it when someone
   * clicks Generate / Regenerate in the AI Readiness tab (or runs the backfill). The button then
   * shows "Regenerate" whenever the saved content has changed since the last generation.
   * @default true
   */
  generateOnSave?: boolean
  /**
   * Extra fields to include before the blocks, for example a `hero` group that sits outside the
   * blocks field. Same lookup rules as `blocksField`.
   * @example ['hero']
   */
  includeFields?: string[]
  /**
   * Put the document title (the collection's `useAsTitle` field) at the top as `# Title`.
   * @default true
   */
  includeTitle?: boolean
  /**
   * Name of the read-only field that stores the generated markdown.
   * @default 'markdown'
   */
  markdownField?: string
  /**
   * Custom serializers keyed by block slug. Merged over the top-level `serializers`.
   */
  serializers?: Record<string, BlockSerializer>
  /**
   * Field names to leave out of the markdown wherever they appear, on top of the built-in list
   * of settings fields (anchor IDs, CSS classes, slugs...).
   */
  skipFields?: string[]
  /**
   * Field that holds the page's URL slug, used for the `.md` route and llms.txt links.
   * @default 'slug'
   */
  slugField?: string
  /**
   * Label of the admin tab that shows the markdown.
   * @default 'AI Readiness'
   */
  tabLabel?: string
}

/**
 * Top-level options (`blocksField`, `markdownField`, `serializers`, ...) are defaults
 * for every collection. Per-collection options override them.
 */
export type PayloadPluginAiReadinessConfig = {
  /**
   * Collections to add the markdown tab to. Pass `true` to use the defaults,
   * or an options object to change them for that collection.
   *
   * @example
   * collections: { pages: true, posts: { blocksField: 'content' } }
   */
  collections: Partial<Record<CollectionSlug, AiReadinessCollectionOptions | true>>
  /**
   * Keep the field in the schema (so the database shape doesn't change) but stop generating markdown.
   */
  disabled?: boolean
  /**
   * Serve the markdown to AI tools: `/api/ai-readiness/llms.txt`, `/api/ai-readiness/llms-full.txt`
   * and `/api/ai-readiness/md/<collection>/<slug>`. Set to `false` to turn these endpoints off.
   */
  llms?: false | LlmsOptions
} & AiReadinessCollectionOptions

export type LlmsOptions = {
  /**
   * Public URL of the website (not the admin), used for links in llms.txt.
   * @default config.serverURL
   */
  baseUrl?: string
  /** One-line summary shown under the site name in llms.txt */
  description?: string
  /**
   * Also serve llms-full.txt with every page's markdown in one file.
   * @default true
   */
  fullText?: boolean
  /** Site name used as the llms.txt heading */
  siteName?: string
}

/** Options for one collection after defaults are applied */
export type ResolvedCollectionOptions = {
  backfillOnInit: boolean
  blocksField: string
  generateOnSave: boolean
  includeFields: string[]
  includeTitle: boolean
  markdownField: string
  serializers: Record<string, BlockSerializer>
  skipFields: string[]
  slugField: string
  tabLabel: string
}

/** What the status endpoint tells the admin button */
export type MarkdownStatus = 'missing' | 'outdated' | 'up-to-date'

export type { ReadinessCheck, ReadinessScore } from './score/scoreMarkdown.js'
