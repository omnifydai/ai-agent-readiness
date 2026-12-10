import type { Payload, PayloadRequest, SanitizedCollectionConfig, Where } from 'payload'

import type { MarkdownStatus, ResolvedCollectionOptions } from './types.js'

import { buildMarkdown } from './markdown/buildMarkdown.js'
import { type ReadinessScore, scoreMarkdown } from './score/scoreMarkdown.js'
import { toCollectionSlug } from './utilities/collectionSlug.js'

/** Context flag so other hooks can tell a regenerate save from a normal edit */
export const REGENERATE_CONTEXT_KEY = 'aiReadinessRegenerate'

const hasDrafts = (collection: SanitizedCollectionConfig) =>
  Boolean(collection.versions && collection.versions.drafts)

type DocArgs = {
  collection: SanitizedCollectionConfig
  id: number | string
  /** `false` (the default) checks the user's read/update access, like the REST API does */
  overrideAccess?: boolean
  req?: PayloadRequest
}

/**
 * Loads the version an editor sees in the admin: the latest draft when the collection
 * has drafts, otherwise the doc itself.
 */
const findLatest = async (
  payload: Payload,
  { id, collection, overrideAccess = false, req }: DocArgs,
): Promise<Record<string, unknown>> => {
  const doc = await payload.findByID({
    id,
    collection: toCollectionSlug(payload, collection.slug),
    depth: 0,
    draft: hasDrafts(collection),
    overrideAccess,
    req,
  })
  return { ...doc }
}

/**
 * Compares the stored markdown with what the plugin would generate now.
 * "outdated" means the content (or something it links to) changed since it was generated.
 * Also scores the stored markdown, since that's what AI tools actually get.
 */
export const getMarkdownStatus = async (
  payload: Payload,
  args: { options: ResolvedCollectionOptions; req: PayloadRequest } & DocArgs,
): Promise<{ markdown: string; score: null | ReadinessScore; status: MarkdownStatus }> => {
  const doc = await findLatest(payload, args)
  const stored = doc[args.options.markdownField]
  const markdown = typeof stored === 'string' ? stored : ''

  if (!markdown.trim()) {
    return { markdown, score: null, status: 'missing' }
  }

  const fresh = await buildMarkdown({
    collection: args.collection,
    doc,
    options: args.options,
    req: args.req,
  })
  const meta = doc.meta
  const score = scoreMarkdown(markdown, {
    metaDescription: meta && typeof meta === 'object' && 'description' in meta ? meta.description : undefined,
  })
  return { markdown, score, status: fresh === markdown ? 'up-to-date' : 'outdated' }
}

/**
 * Saves the doc with no changes so the beforeChange hook writes fresh markdown.
 *
 * Drafts are handled so nothing gets published by accident:
 * - latest version is a draft → save a new draft (the published doc is untouched and gets
 *   fresh markdown the next time it's published)
 * - otherwise → save the doc as it is (stays published)
 */
export const regenerateDoc = async (
  payload: Payload,
  args: { options: ResolvedCollectionOptions } & DocArgs,
): Promise<string> => {
  const { id, collection, options, overrideAccess = false, req } = args
  const latest = await findLatest(payload, args)
  const saveAsDraft = hasDrafts(collection) && latest._status === 'draft'

  const updated: Record<string, unknown> = {
    ...(await payload.update({
    id,
    collection: toCollectionSlug(payload, collection.slug),
    context: { [REGENERATE_CONTEXT_KEY]: true },
    data: {},
    depth: 0,
    draft: saveAsDraft,
    overrideAccess,
    req,
  })),
  }

  const markdown = updated[options.markdownField]
  return typeof markdown === 'string' ? markdown : ''
}

/** Docs whose markdown field is empty or was never set */
export const missingMarkdownWhere = (markdownField: string): Where => ({
  or: [{ [markdownField]: { exists: false } }, { [markdownField]: { equals: '' } }],
})

/**
 * Generates markdown for up to `limit` docs that don't have any yet.
 * Returns how many were done and how many are still left, so callers can loop.
 */
export const backfillCollection = async (
  payload: Payload,
  args: {
    collection: SanitizedCollectionConfig
    limit?: number
    options: ResolvedCollectionOptions
    overrideAccess?: boolean
    req?: PayloadRequest
  },
): Promise<{ failed: number; remaining: number; updated: number }> => {
  const { collection, limit = 50, options, overrideAccess = false, req } = args
  const where = missingMarkdownWhere(options.markdownField)

  const { docs } = await payload.find({
    collection: toCollectionSlug(payload, collection.slug),
    depth: 0,
    limit,
    overrideAccess,
    pagination: false,
    req,
    where,
  })

  let updated = 0
  let failed = 0
  for (const doc of docs) {
    try {
      await regenerateDoc(payload, { id: doc.id, collection, options, overrideAccess, req })
      updated++
    } catch (error) {
      failed++
      payload.logger.error({
        err: error,
        msg: `AI Readiness: could not generate markdown for ${collection.slug} ${String(doc.id)}`,
      })
    }
  }

  const { totalDocs } = await payload.count({
    collection: toCollectionSlug(payload, collection.slug),
    overrideAccess,
    req,
    where,
  })

  // Docs that keep failing would otherwise be counted as "remaining" forever
  return { failed, remaining: Math.max(totalDocs - failed, 0), updated }
}
