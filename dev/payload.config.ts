import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { payloadPluginAiReadiness } from '@supportprotoboost/payload-plugin-ai-readiness'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { CallToActionBlock, ContentBlock, HeroBlock } from './blocks.js'
import { testEmailAdapter } from './helpers/testEmailAdapter.js'
import { seed } from './seed.js'
import { ctaSerializer } from './serializers.js'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (!process.env.ROOT_DIR) {
  process.env.ROOT_DIR = dirname
}

const buildConfigWithMemoryDB = async () => {
  if (process.env.NODE_ENV === 'test') {
    const memoryDB = await MongoMemoryReplSet.create({
      replSet: {
        count: 3,
        dbName: 'payloadmemory',
      },
    })

    process.env.DATABASE_URL = `${memoryDB.getUri()}&retryWrites=true`
  }

  return buildConfig({
    admin: {
      importMap: {
        baseDir: path.resolve(dirname),
      },
    },
    collections: [
      {
        slug: 'posts',
        fields: [],
      },
      {
        slug: 'pages',
        // Public read access so llms.txt and the .md route work for logged-out visitors
        access: { read: () => true },
        admin: {
          useAsTitle: 'title',
        },
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'slug', type: 'text', admin: { position: 'sidebar' } },
          {
            name: 'layout',
            type: 'blocks',
            blocks: [HeroBlock, ContentBlock, CallToActionBlock],
          },
        ],
      },
      {
        slug: 'media',
        fields: [{ name: 'alt', type: 'text' }],
        upload: {
          staticDir: path.resolve(dirname, 'media'),
        },
      },
    ],
    db: mongooseAdapter({
      ensureIndexes: true,
      url: process.env.DATABASE_URL || '',
    }),
    editor: lexicalEditor(),
    email: testEmailAdapter,
    onInit: async (payload) => {
      await seed(payload)
    },
    plugins: [
      payloadPluginAiReadiness({
        collections: {
          pages: {
            // These are the defaults, written out so you can see what's configurable
            blocksField: 'layout',
            markdownField: 'markdown',
            tabLabel: 'AI Readiness',
          },
        },
        llms: {
          description: 'Sample site for testing the AI Readiness plugin.',
          siteName: 'Plugin dev site',
        },
        serializers: {
          cta: ctaSerializer,
        },
      }),
    ],
    secret: process.env.PAYLOAD_SECRET || 'test-secret_key',
    sharp,
    typescript: {
      outputFile: path.resolve(dirname, 'payload-types.ts'),
    },
  })
}

export default buildConfigWithMemoryDB()
