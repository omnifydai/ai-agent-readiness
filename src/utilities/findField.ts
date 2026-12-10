import type { Field } from 'payload'

import { fieldAffectsData, tabHasName } from 'payload/shared'

/**
 * Finds a field by name at the top level of a document. It may sit inside rows, collapsibles
 * or unnamed tabs, because those don't change where the data is stored.
 */
export const findField = (fields: Field[], name: string): Field | undefined => {
  for (const field of fields) {
    if (fieldAffectsData(field) && field.name === name) {
      return field
    }
    if (field.type === 'row' || field.type === 'collapsible') {
      const found = findField(field.fields, name)
      if (found) {
        return found
      }
    }
    if (field.type === 'tabs') {
      for (const tab of field.tabs) {
        if (!tabHasName(tab)) {
          const found = findField(tab.fields, name)
          if (found) {
            return found
          }
        }
      }
    }
  }
  return undefined
}
