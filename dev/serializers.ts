import type { BlockSerializer } from '@supportprotoboost/payload-plugin-ai-readiness'

/**
 * Example custom serializer: renders the CTA block as a quote followed by a list of links,
 * instead of the generic output. Shows how a site can take control of one block type.
 */
export const ctaSerializer: BlockSerializer = ({ block }) => {
  const heading = typeof block.heading === 'string' ? block.heading : ''
  const body = typeof block.body === 'string' ? block.body : ''
  const links = Array.isArray(block.links) ? (block.links as { label: string; url: string }[]) : []

  const quote = [heading && `**${heading}**`, body]
    .filter(Boolean)
    .map((line) => `> ${line}`)
    .join('\n>\n')
  const list = links.map((link) => `- [${link.label}](${link.url})`).join('\n')

  return [quote, list].filter(Boolean).join('\n\n')
}
