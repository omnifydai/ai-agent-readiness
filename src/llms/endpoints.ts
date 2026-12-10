import type { Endpoint, PayloadRequest, SanitizedCollectionConfig, Where } from 'payload'

import type { LlmsOptions, ResolvedCollectionOptions } from '../types.js'

import { isCollectionSlug } from '../utilities/collectionSlug.js'

type EnabledCollection = { options: ResolvedCollectionOptions; slug: string }

const textResponse = (body: string, contentType: string, status = 200) =>
  new Response(body, {
    headers: {
      // Cache for 5 minutes at the CDN, serve stale while refreshing
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      'Content-Type': `${contentType}; charset=utf-8`,
    },
    status,
  })

const hasDrafts = (collection: SanitizedCollectionConfig) =>
  Boolean(collection.versions && collection.versions.drafts)

/** Only published docs that have markdown */
const publicWhere = (collection: SanitizedCollectionConfig, markdownField: string): Where => ({
  and: [
    { [markdownField]: { exists: true } },
    { [markdownField]: { not_equals: '' } },
    ...(hasDrafts(collection) ? [{ _status: { equals: 'published' } }] : []),
  ],
})

/** `/about.md` for pages, `/posts/hello.md` for other collections */
export const markdownPath = (collectionSlug: string, slug: string) =>
  collectionSlug === 'pages' ? `/${slug}.md` : `/${collectionSlug}/${slug}.md`

/** First real sentence of the markdown, for the llms.txt link note */
const summarize = (doc: Record<string, unknown>, markdown: string) => {
  const meta = doc.meta
  if (meta && typeof meta === 'object' && 'description' in meta && typeof meta.description === 'string' && meta.description.trim()) {
    return meta.description.trim()
  }
  const line = markdown
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^(?:[#>[]|- |\d+\. |!\[)/.test(l))
  if (!line) {
    return ''
  }
  return line.length > 160 ? `${line.slice(0, 157).trimEnd()}…` : line
}

/**
 * Loads every public doc of every enabled collection, using the visitor's access control
 * (anonymous visitors only see what your `read` access allows).
 */
const loadPublicDocs = async (req: PayloadRequest, collections: EnabledCollection[]) => {
  const groups: {
    docs: { markdown: string; path: string; summary: string; title: string }[]
    label: string
  }[] = []

  for (const { slug, options } of collections) {
    if (!isCollectionSlug(req.payload, slug)) {
      continue
    }
    const collection = req.payload.collections[slug].config
    const titleField = collection.admin?.useAsTitle ?? 'id'

    const { docs } = await req.payload.find({
      collection: slug,
      depth: 0,
      draft: false,
      limit: 1000,
      overrideAccess: false,
      req,
      where: publicWhere(collection, options.markdownField),
    })

    const entries = docs.flatMap((rawDoc) => {
      const doc: Record<string, unknown> = { ...rawDoc }
      const docSlug = doc[options.slugField]
      const markdown = doc[options.markdownField]
      if (typeof docSlug !== 'string' || typeof markdown !== 'string') {
        return []
      }
      const title = typeof doc[titleField] === 'string' ? doc[titleField] : docSlug
      return [{ markdown, path: markdownPath(slug, docSlug), summary: summarize(doc, markdown), title }]
    })

    const labels = collection.labels?.plural
    groups.push({ docs: entries, label: typeof labels === 'string' ? labels : slug })
  }

  return groups
}

/**
 * Root-level endpoints (under `/api`) that serve the markdown to AI tools:
 *
 * - GET /api/ai-readiness/llms.txt              → index of all pages (https://llmstxt.org)
 * - GET /api/ai-readiness/llms-full.txt         → every page's markdown in one file
 * - GET /api/ai-readiness/md/:collection/:slug  → one page's markdown (`.md` on the slug is optional)
 *
 * Point `/llms.txt` and `/about.md` at these with Next.js rewrites (see the README).
 */
export const llmsEndpoints = (
  collections: EnabledCollection[],
  llms: LlmsOptions,
): Endpoint[] => {
  const baseUrl = (req: PayloadRequest) =>
    (llms.baseUrl ?? req.payload.config.serverURL ?? '').replace(/\/$/, '')

  const endpoints: Endpoint[] = [
    {
      handler: async (req) => {
        const groups = await loadPublicDocs(req, collections)
        const base = baseUrl(req)

        const lines = [`# ${llms.siteName ?? 'Website'}`, '']
        if (llms.description) {
          lines.push(`> ${llms.description}`, '')
        }
        for (const group of groups) {
          if (group.docs.length === 0) {
            continue
          }
          lines.push(`## ${group.label}`, '')
          for (const doc of group.docs) {
            lines.push(`- [${doc.title}](${base}${doc.path})${doc.summary ? `: ${doc.summary}` : ''}`)
          }
          lines.push('')
        }
        return textResponse(lines.join('\n'), 'text/plain')
      },
      method: 'get',
      path: '/ai-readiness/llms.txt',
    },
    {
      handler: async (req) => {
        const params = req.routeParams ?? {}
        const collectionSlug = typeof params.collection === 'string' ? params.collection : ''
        const slug = (typeof params.slug === 'string' ? params.slug : '').replace(/\.md$/, '')
        const enabled = collections.find((c) => c.slug === collectionSlug)

        if (!enabled || !isCollectionSlug(req.payload, collectionSlug)) {
          return textResponse('Not found', 'text/plain', 404)
        }
        const collection = req.payload.collections[collectionSlug].config
        const { options } = enabled

        const { docs } = await req.payload.find({
          collection: collectionSlug,
          depth: 0,
          draft: false,
          limit: 1,
          overrideAccess: false,
          req,
          where: {
            and: [publicWhere(collection, options.markdownField), { [options.slugField]: { equals: slug } }],
          },
        })

        const doc: Record<string, unknown> | undefined = docs[0] ? { ...docs[0] } : undefined
        const markdown = doc?.[options.markdownField]
        if (typeof markdown !== 'string') {
          return textResponse('Not found', 'text/plain', 404)
        }
        return textResponse(markdown, 'text/markdown')
      },
      method: 'get',
      path: '/ai-readiness/md/:collection/:slug',
    },
  ]

  if (llms.fullText !== false) {
    endpoints.push({
      handler: async (req) => {
        const groups = await loadPublicDocs(req, collections)
        const base = baseUrl(req)
        const sections = groups.flatMap((group) =>
          group.docs.map((doc) => `<!-- ${base}${doc.path} -->\n\n${doc.markdown.trim()}`),
        )
        return textResponse(sections.join('\n\n---\n\n') + '\n', 'text/plain')
      },
      method: 'get',
      path: '/ai-readiness/llms-full.txt',
    })
  }

  return endpoints
}
