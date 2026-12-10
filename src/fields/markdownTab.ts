import type { Field } from 'payload'

import { fieldIsSidebar } from 'payload/shared'

import type { ResolvedCollectionOptions } from '../types.js'

/**
 * Adds a tab holding the Generate button and the read-only markdown field.
 *
 * - If the collection already has a top-level tabs field, the tab is appended to it.
 * - Otherwise the existing fields are wrapped in a "Content" tab next to the new tab.
 *   Tabs without a `name` don't change how data is stored, so this is safe for existing docs.
 *   Sidebar fields stay outside the tabs so they keep showing in the sidebar.
 */
export const addMarkdownTab = (
  fields: Field[],
  options: ResolvedCollectionOptions,
  { showButton }: { showButton: boolean },
): Field[] => {
  const markdownField: Field = {
    name: options.markdownField,
    type: 'code',
    admin: {
      description: options.generateOnSave
        ? 'Generated from this page’s blocks every time it is saved. Read-only: edit the blocks instead.'
        : 'Generated from this page’s blocks when you click Generate / Regenerate. Read-only.',
      editorOptions: { lineNumbers: 'off', wordWrap: 'on' },
      language: 'markdown',
      readOnly: true,
    },
    label: 'Markdown',
  }

  // A `ui` field stores nothing; it only renders the Generate / Regenerate button
  const buttonField: Field = {
    name: `${options.markdownField}Actions`,
    type: 'ui',
    admin: {
      components: {
        Field: {
          clientProps: { markdownField: options.markdownField },
          path: '@supportprotoboost/payload-plugin-ai-readiness/client#GenerateMarkdownButton',
        },
      },
    },
  }

  const markdownTab = {
    fields: showButton ? [buttonField, markdownField] : [markdownField],
    label: options.tabLabel,
  }

  const existingTabs = fields.find((field) => field.type === 'tabs')
  if (existingTabs && existingTabs.type === 'tabs') {
    existingTabs.tabs.push(markdownTab)
    return fields
  }

  const mainFields = fields.filter((field) => !fieldIsSidebar(field))
  const sidebarFields = fields.filter((field) => fieldIsSidebar(field))

  return [
    {
      type: 'tabs',
      tabs: [{ fields: mainFields, label: 'Content' }, markdownTab],
    },
    ...sidebarFields,
  ]
}
