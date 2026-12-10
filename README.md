# Payload AI Readiness

A [Payload CMS](https://payloadcms.com) 3.x plugin that turns your block-based pages into clean
markdown for AI assistants and search engines.

- **AI Readiness tab** on each page: the generated markdown, a 0–100 readiness score with tips,
  and a Generate / Regenerate button
- **`/llms.txt`**, **`/llms-full.txt`** and **`/<slug>.md`** routes so AI tools can read your site
- **Backfill** for pages that existed before the plugin was installed
- Works with any blocks: a generic serializer handles text, rich text (Lexical), uploads, links,
  arrays, groups and nested blocks, and you can override any block with your own serializer

<!-- Screenshots: replace these placeholders -->
<!-- ![AI Readiness tab](./docs/ai-readiness-tab.png) -->
<!-- ![llms.txt](./docs/llms-txt.png) -->

## Install

```bash
pnpm add @supportprotoboost/payload-plugin-ai-readiness
```

Requires Payload `^3.0.0`, Next.js 15 or 16 and React 19.

## Quick start

```ts
// payload.config.ts
import { payloadPluginAiReadiness } from '@supportprotoboost/payload-plugin-ai-readiness'

export default buildConfig({
  // ...
  plugins: [
    payloadPluginAiReadiness({
      collections: { pages: true },
      llms: { siteName: 'My Site', description: 'What the site is about.' },
    }),
  ],
})
```

Then regenerate the import map (the plugin adds admin components):

```bash
pnpm payload generate:importmap
```

Open a page in the admin and go to the **AI Readiness** tab. For pages created before the plugin,
click **Generate missing markdown** above the list of pages, or set `backfillOnInit: true`.

## Public URLs (llms.txt and .md)

The plugin serves everything under `/api/ai-readiness/`. Add these rewrites to `next.config.mjs`
to give them public URLs:

```js
async rewrites() {
  return [
    { source: '/llms.txt', destination: '/api/ai-readiness/llms.txt' },
    { source: '/llms-full.txt', destination: '/api/ai-readiness/llms-full.txt' },
    { source: '/:slug([\\w-]+)\\.md', destination: '/api/ai-readiness/md/pages/:slug' },
    { source: '/:collection([\\w-]+)/:slug([\\w-]+)\\.md', destination: '/api/ai-readiness/md/:collection/:slug' },
  ]
},
```

These routes only return published docs and use the visitor's `read` access, so your pages
need public read access (for example `read: () => true` or "published only").

## Options

Every option except `collections`, `disabled` and `llms` can be set at the top level (as a
default) or per collection.

| Option           | Default          | What it does |
| ---------------- | ---------------- | ------------ |
| `collections`    | required         | `{ pages: true, posts: { blocksField: 'content' } }` |
| `blocksField`    | `'layout'`       | The blocks field to read (top level, or inside rows / collapsibles / unnamed tabs) |
| `includeFields`  | `[]`             | Extra fields to include before the blocks, e.g. `['hero']` |
| `skipFields`     | `[]`             | Field names to leave out (anchor IDs, CSS classes and slugs are skipped already) |
| `serializers`    | `{}`             | Custom markdown per block slug (see below) |
| `includeTitle`   | `true`           | Start the markdown with `# Title` |
| `generateOnSave` | `true`           | Regenerate on every save. `false` = only via the Generate / Regenerate button |
| `backfillOnInit` | `false`          | Generate missing markdown in the background on startup |
| `markdownField`  | `'markdown'`     | Name of the stored, read-only field |
| `slugField`      | `'slug'`         | Field used for `.md` and llms.txt URLs |
| `tabLabel`       | `'AI Readiness'` | Admin tab label |
| `llms`           | `{}`             | `{ siteName, description, baseUrl, fullText }`, or `false` to turn the routes off |
| `disabled`       | `false`          | Keep the field (same database shape) but turn everything else off |

### Custom block serializers

```ts
import type { BlockSerializer } from '@supportprotoboost/payload-plugin-ai-readiness'

const cta: BlockSerializer = async ({ block, defaultSerializer }) =>
  `> ${String(block.heading)}\n\n${await defaultSerializer()}`

payloadPluginAiReadiness({ collections: { pages: true }, serializers: { cta } })
```

### Readiness score

The score checks the saved markdown for: a title, H2 sections, heading order, 300+ words,
short paragraphs, image alt text, descriptive link text, lists, and a meta description when the
SEO plugin's `meta` group exists. `scoreMarkdown(markdown)` is exported if you want it elsewhere.

### Endpoints

| Method | Path | Auth |
| ------ | ---- | ---- |
| GET    | `/api/<collection>/:id/ai-readiness` (status + score) | logged in |
| POST   | `/api/<collection>/:id/ai-readiness` (regenerate)     | logged in, update access |
| POST   | `/api/<collection>/ai-readiness/backfill`             | logged in, update access |
| GET    | `/api/ai-readiness/llms.txt`, `llms-full.txt`, `md/:collection/:slug` | public read access |

With drafts enabled, regenerating a doc whose latest version is a draft saves a new draft and
never publishes it.

## Development

```bash
pnpm install
pnpm dev            # dev app at http://localhost:3000/admin (dev@payloadcms.com / test)
pnpm lint
pnpm typecheck
pnpm test:int
pnpm build
```

## Publishing

Releases are published by GitHub Actions (`.github/workflows/release.yml`) using npm trusted
publishing, so no npm token is stored and every release gets a provenance attestation.

```bash
pnpm version patch   # bumps package.json, commits, and tags vX.Y.Z
git push --follow-tags
```

The tag runs the full CI first and publishes only if it passes. The tag must match the
`package.json` version.

The workflow builds a tarball with `pnpm pack` (which applies `publishConfig`, so `exports`
point at `dist/`) and publishes that tarball. To publish by hand, use **`pnpm publish`**, never
a plain `npm publish` from the folder: in development `exports` point at `src/*.ts`, and a
`prepublishOnly` guard stops `npm publish` with an error.

## License

MIT © Omnifyd AI.
