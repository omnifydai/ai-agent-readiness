'use client'

import { Button, toast, useConfig } from '@payloadcms/ui'
import { useRouter } from 'next/navigation.js'
import { useCallback, useState } from 'react'

import { apiURL } from './apiURL.js'

type Props = {
  /** Passed from the plugin as clientProps */
  collectionSlug: string
}

type BackfillResult = { error?: string; failed: number; remaining: number; updated: number }

/**
 * Shown above the list view. Generates markdown for every doc in the collection that
 * doesn't have any yet, in batches, so it works for large collections too.
 */
export const BackfillMarkdownButton = ({ collectionSlug }: Props) => {
  const { config } = useConfig()
  const router = useRouter()
  const [progress, setProgress] = useState<null | string>(null)

  const run = useCallback(async () => {
    let total = 0
    let failed = 0
    setProgress('Starting…')
    try {
      // Each call handles one batch; keep going until nothing is left or a batch makes no progress
      for (;;) {
        const response = await fetch(apiURL(config, `/${collectionSlug}/ai-readiness/backfill`), {
          credentials: 'include',
          method: 'POST',
        })
        const result = (await response.json()) as BackfillResult
        if (!response.ok) {
          throw new Error(result.error || 'Could not generate markdown')
        }
        total += result.updated
        failed += result.failed
        setProgress(`Generated ${total}, ${result.remaining} left…`)
        if (result.remaining === 0 || result.updated === 0) {
          break
        }
      }
      if (total === 0 && failed === 0) {
        toast.info('Every document already has markdown.')
      } else {
        toast.success(
          `Generated markdown for ${total} document${total === 1 ? '' : 's'}` +
            (failed ? `, ${failed} failed (see server logs)` : ''),
        )
      }
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate markdown')
    } finally {
      setProgress(null)
    }
  }, [collectionSlug, config, router])

  return (
    <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--base)', marginBottom: 'var(--base)' }}>
      <Button buttonStyle="secondary" disabled={progress !== null} margin={false} onClick={run} size="small">
        Generate missing markdown
      </Button>
      {progress && <span style={{ color: 'var(--theme-elevation-500)' }}>{progress}</span>}
    </div>
  )
}
