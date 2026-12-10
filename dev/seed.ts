import type { Payload } from 'payload'

import { devUser } from './helpers/credentials.js'
import { samplePage } from './samplePage.js'

export const seed = async (payload: Payload) => {
  const { totalDocs } = await payload.count({
    collection: 'users',
    where: {
      email: {
        equals: devUser.email,
      },
    },
  })

  if (!totalDocs) {
    await payload.create({
      collection: 'users',
      data: devUser,
    })
  }

  // One sample page so the AI Readiness tab has something to show right away
  const { totalDocs: pageCount } = await payload.count({
    collection: 'pages',
    where: { slug: { equals: samplePage.slug } },
  })

  if (!pageCount) {
    try {
      await payload.create({ collection: 'pages', data: samplePage })
    } catch (error) {
      payload.logger.error({ err: error, msg: 'Could not seed the sample page' })
    }
  }
}
