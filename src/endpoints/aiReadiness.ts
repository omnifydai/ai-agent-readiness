import type { Endpoint, PayloadRequest } from 'payload'

import type { ResolvedCollectionOptions } from '../types.js'

import { backfillCollection, getMarkdownStatus, regenerateDoc } from '../regenerate.js'
import { toCollectionSlug } from '../utilities/collectionSlug.js'

const errorResponse = (error: unknown) => {
  const status =
    typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
      ? error.status
      : 500
  const message = error instanceof Error ? error.message : 'Something went wrong'
  return Response.json({ error: message }, { status })
}

/**
 * Adds three endpoints to the collection (shown for `pages`):
 *
 * - GET  /api/pages/:id/ai-readiness          → { status: 'missing' | 'outdated' | 'up-to-date', score }
 * - POST /api/pages/:id/ai-readiness          → regenerates and saves, returns { markdown }
 * - POST /api/pages/ai-readiness/backfill     → generates markdown for docs that have none
 *
 * All of them need a logged-in user and run with that user's access control.
 */
export const aiReadinessEndpoints = (
  slug: string,
  options: ResolvedCollectionOptions,
): Endpoint[] => {
  const getCollection = (req: PayloadRequest) =>
    req.payload.collections[toCollectionSlug(req.payload, slug)].config

  return [
  {
    handler: async (req) => {
      if (!req.user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      try {
        const result = await getMarkdownStatus(req.payload, {
          id: String(req.routeParams?.id),
          collection: getCollection(req),
          options,
          req,
        })
        return Response.json({ score: result.score, status: result.status })
      } catch (error) {
        return errorResponse(error)
      }
    },
    method: 'get',
    path: '/:id/ai-readiness',
  },
  {
    handler: async (req) => {
      if (!req.user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      try {
        const markdown = await regenerateDoc(req.payload, {
          id: String(req.routeParams?.id),
          collection: getCollection(req),
          options,
          req,
        })
        return Response.json({ markdown })
      } catch (error) {
        return errorResponse(error)
      }
    },
    method: 'post',
    path: '/:id/ai-readiness',
  },
  {
    handler: async (req) => {
      if (!req.user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      try {
        const result = await backfillCollection(req.payload, {
          collection: getCollection(req),
          options,
          req,
        })
        return Response.json(result)
      } catch (error) {
        return errorResponse(error)
      }
    },
    method: 'post',
    path: '/ai-readiness/backfill',
  },
]
}
