import type { Config } from 'payload'

import type {
  AiReadinessCollectionOptions,
  PayloadPluginAiReadinessConfig,
  ResolvedCollectionOptions,
} from './types.js'

import { aiReadinessEndpoints } from './endpoints/aiReadiness.js'
import { addMarkdownTab } from './fields/markdownTab.js'
import { generateMarkdownHook } from './hooks/generateMarkdown.js'
import { llmsEndpoints } from './llms/endpoints.js'
import { backfillCollection } from './regenerate.js'
import { isCollectionSlug } from './utilities/collectionSlug.js'

export { markdownPath } from './llms/endpoints.js'
export { lexicalToMarkdown } from './markdown/lexicalToMarkdown.js'
export { scoreMarkdown } from './score/scoreMarkdown.js'
export type * from './types.js'

const resolveOptions = (
  pluginOptions: PayloadPluginAiReadinessConfig,
  collectionOptions: AiReadinessCollectionOptions | true | undefined,
): ResolvedCollectionOptions => {
  const local = collectionOptions === true || !collectionOptions ? {} : collectionOptions
  return {
    backfillOnInit: local.backfillOnInit ?? pluginOptions.backfillOnInit ?? false,
    blocksField: local.blocksField ?? pluginOptions.blocksField ?? 'layout',
    generateOnSave: local.generateOnSave ?? pluginOptions.generateOnSave ?? true,
    includeFields: local.includeFields ?? pluginOptions.includeFields ?? [],
    includeTitle: local.includeTitle ?? pluginOptions.includeTitle ?? true,
    markdownField: local.markdownField ?? pluginOptions.markdownField ?? 'markdown',
    serializers: { ...pluginOptions.serializers, ...local.serializers },
    skipFields: [...(pluginOptions.skipFields ?? []), ...(local.skipFields ?? [])],
    slugField: local.slugField ?? pluginOptions.slugField ?? 'slug',
    tabLabel: local.tabLabel ?? pluginOptions.tabLabel ?? 'AI Readiness',
  }
}

export const payloadPluginAiReadiness =
  (pluginOptions: PayloadPluginAiReadinessConfig) =>
  (config: Config): Config => {
    // A Map keyed by plain strings, so lookups work whether or not generated types exist
    const optionsBySlug = new Map(Object.entries(pluginOptions.collections))
    const backfillOnInit: { options: ResolvedCollectionOptions; slug: string }[] = []
    const enabledCollections: { options: ResolvedCollectionOptions; slug: string }[] = []

    config.collections = (config.collections ?? []).map((collection) => {
      const collectionOptions = optionsBySlug.get(collection.slug)
      if (!collectionOptions) {
        return collection
      }

      const options = resolveOptions(pluginOptions, collectionOptions)

      // The field is always added, even when disabled, so the database schema stays the same
      if (pluginOptions.disabled) {
        return {
          ...collection,
          fields: addMarkdownTab(collection.fields, options, { showButton: false }),
        }
      }

      enabledCollections.push({ slug: collection.slug, options })

      if (options.backfillOnInit) {
        backfillOnInit.push({ slug: collection.slug, options })
      }

      return {
        ...collection,
        admin: {
          ...collection.admin,
          components: {
            ...collection.admin?.components,
            // "Generate missing markdown" above the list of documents
            beforeListTable: [
              ...(collection.admin?.components?.beforeListTable ?? []),
              {
                clientProps: { collectionSlug: collection.slug },
                path: '@supportprotoboost/payload-plugin-ai-readiness/client#BackfillMarkdownButton',
              },
            ],
          },
        },
        endpoints: [
          ...(Array.isArray(collection.endpoints) ? collection.endpoints : []),
          ...aiReadinessEndpoints(collection.slug, options),
        ],
        fields: addMarkdownTab(collection.fields, options, { showButton: true }),
        hooks: {
          ...collection.hooks,
          beforeChange: [...(collection.hooks?.beforeChange ?? []), generateMarkdownHook(options)],
        },
      }
    })

    // llms.txt, llms-full.txt and the per-page markdown route
    if (!pluginOptions.disabled && pluginOptions.llms !== false && enabledCollections.length > 0) {
      config.endpoints = [
        ...(config.endpoints ?? []),
        ...llmsEndpoints(enabledCollections, pluginOptions.llms ?? {}),
      ]
    }

    if (backfillOnInit.length > 0) {
      const incomingOnInit = config.onInit

      config.onInit = async (payload) => {
        if (incomingOnInit) {
          await incomingOnInit(payload)
        }

        // Runs in the background so a big backfill doesn't delay startup
        void (async () => {
          for (const { slug, options } of backfillOnInit) {
            if (!isCollectionSlug(payload, slug)) {
              continue
            }
            const collection = payload.collections[slug].config
            let total = 0
            for (;;) {
              const result = await backfillCollection(payload, {
                collection,
                options,
                overrideAccess: true,
              })
              total += result.updated
              if (result.remaining === 0 || result.updated === 0) {
                break
              }
            }
            if (total > 0) {
              payload.logger.info(`AI Readiness: generated markdown for ${total} ${slug} docs`)
            }
          }
        })().catch((error: unknown) => {
          payload.logger.error({ err: error, msg: 'AI Readiness: backfill on init failed' })
        })
      }
    }

    return config
  }
