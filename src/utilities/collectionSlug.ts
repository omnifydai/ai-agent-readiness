import type { CollectionSlug, Payload } from 'payload'

/**
 * Narrows a string to a collection slug by checking that the collection really exists.
 * Using a check instead of `as CollectionSlug` keeps this type-safe whether or not the
 * host project has generated types.
 */
export const isCollectionSlug = (payload: Payload, slug: unknown): slug is CollectionSlug =>
  typeof slug === 'string' && slug in payload.collections

export const toCollectionSlug = (payload: Payload, slug: string): CollectionSlug => {
  const name = slug
  if (!isCollectionSlug(payload, slug)) {
    throw new Error(`AI Readiness: unknown collection "${name}"`)
  }
  return slug
}
