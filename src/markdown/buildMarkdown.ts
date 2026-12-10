import type { PayloadRequest, SanitizedCollectionConfig } from 'payload'

import type { ResolvedCollectionOptions } from '../types.js'

import { findField } from '../utilities/findField.js'
import { createSerializer, getBlockConfigs } from './serializeFields.js'

type Args = {
  collection: SanitizedCollectionConfig
  /** The document's data: the incoming data merged over the saved doc */
  doc: Record<string, unknown>
  options: ResolvedCollectionOptions
  req: PayloadRequest
}

/**
 * Builds the full markdown for one document: title, extra fields, then blocks.
 * Shared by the save hook, the status check and the regenerate endpoint so they always agree.
 */
export const buildMarkdown = async ({ collection, doc, options, req }: Args): Promise<string> => {
  const { serializeBlocks, serializeFields } = createSerializer({
    req,
    serializers: options.serializers,
    skipFields: options.skipFields,
  })

  const parts: string[] = []

  const titleField = collection.admin?.useAsTitle
  if (options.includeTitle && titleField && titleField !== 'id') {
    const title = doc[titleField]
    if (typeof title === 'string' && title.trim()) {
      parts.push(`# ${title.trim()}`)
    }
  }

  for (const name of options.includeFields) {
    const field = findField(collection.fields, name)
    if (field) {
      parts.push(await serializeFields({ data: { [name]: doc[name] }, fields: [field] }))
    }
  }

  const blocks = doc[options.blocksField]
  if (Array.isArray(blocks)) {
    const blocksField = findField(collection.fields, options.blocksField)
    const blockConfigs =
      blocksField?.type === 'blocks' ? getBlockConfigs(blocksField, req) : []
    parts.push(await serializeBlocks(blocks, blockConfigs))
  }

  return parts.filter(Boolean).join('\n\n') + '\n'
}
