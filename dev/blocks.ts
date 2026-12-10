import type { Block } from 'payload'

/**
 * Sample blocks for testing the plugin. They mirror what a typical marketing site has.
 * Swap these for your real site's blocks to see how the generic serializer handles them.
 */

export const HeroBlock: Block = {
  slug: 'hero',
  fields: [
    { name: 'heading', type: 'text', required: true },
    { name: 'subheading', type: 'textarea' },
    { name: 'image', type: 'upload', relationTo: 'media' },
  ],
  interfaceName: 'HeroBlock',
}

export const ContentBlock: Block = {
  slug: 'content',
  fields: [{ name: 'content', type: 'richText' }],
  interfaceName: 'ContentBlock',
}

export const CallToActionBlock: Block = {
  slug: 'cta',
  fields: [
    { name: 'heading', type: 'text', required: true },
    { name: 'body', type: 'textarea' },
    {
      name: 'links',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'url', type: 'text', required: true },
      ],
    },
  ],
  interfaceName: 'CallToActionBlock',
  labels: { plural: 'Calls to action', singular: 'Call to action' },
}
