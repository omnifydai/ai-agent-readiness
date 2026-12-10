import { withPayload } from '@payloadcms/next/withPayload'
import { fileURLToPath } from 'url'
import path from 'path'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  // Public URLs for the AI Readiness plugin: /llms.txt, /llms-full.txt, /about.md, /posts/hello.md
  async rewrites() {
    return [
      { destination: '/api/ai-readiness/llms.txt', source: '/llms.txt' },
      { destination: '/api/ai-readiness/llms-full.txt', source: '/llms-full.txt' },
      { destination: '/api/ai-readiness/md/pages/:slug', source: '/:slug([\\w-]+)\\.md' },
      {
        destination: '/api/ai-readiness/md/:collection/:slug',
        source: '/:collection([\\w-]+)/:slug([\\w-]+)\\.md',
      },
    ]
  },
  serverExternalPackages: ['mongodb-memory-server'],
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
