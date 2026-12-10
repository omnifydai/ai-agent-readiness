import type { CollectionBeforeChangeHook } from 'payload'

import type { ResolvedCollectionOptions } from '../types.js'

import { buildMarkdown } from '../markdown/buildMarkdown.js'
import { REGENERATE_CONTEXT_KEY } from '../regenerate.js'

/**
 * Runs before every create/update and writes fresh markdown into the read-only field,
 * so it's always in sync with the blocks and is returned by the REST/GraphQL/Local APIs.
 * With `generateOnSave: false` it only does that for saves made by the Generate button or backfill.
 */
export const generateMarkdownHook =
  (options: ResolvedCollectionOptions): CollectionBeforeChangeHook =>
  async ({ collection, context, data, originalDoc, req }) => {
    const isRegenerate = Boolean(context?.[REGENERATE_CONTEXT_KEY])

    if (!options.generateOnSave && !isRegenerate) {
      // Manual mode: keep whatever was generated last, and never accept markdown sent by a client
      data[options.markdownField] = originalDoc?.[options.markdownField] ?? null
      return data
    }

    // On partial updates `data` may not include every field, so fill gaps from the saved doc
    const doc: Record<string, unknown> = { ...originalDoc, ...data }

    data[options.markdownField] = await buildMarkdown({ collection, doc, options, req })

    return data
  }
