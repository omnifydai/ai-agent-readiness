'use client'

import { Button, toast, useConfig, useDocumentInfo, useField, useFormModified } from '@payloadcms/ui'
import { useCallback, useEffect, useState } from 'react'

import type { ReadinessScore as Score } from '../score/scoreMarkdown.js'
import type { MarkdownStatus } from '../types.js'

import { apiURL } from './apiURL.js'
import { ReadinessScore } from './ReadinessScore.js'

type Props = {
  /** Passed from the plugin as clientProps */
  markdownField: string
}

type State = 'error' | 'loading' | MarkdownStatus

const noteStyle = { color: 'var(--theme-elevation-500)', margin: 0 }

/**
 * Sits above the markdown field in the AI Readiness tab.
 *
 * - "Generate" when the page has no markdown yet (for example, pages saved before the plugin)
 * - "Regenerate" only when the saved content no longer matches the markdown
 * - otherwise just says the markdown is up to date
 *
 * Below that it shows the AI readiness score of the saved markdown, with tips.
 */
export const GenerateMarkdownButton = ({ markdownField }: Props) => {
  const { config } = useConfig()
  const { id, collectionSlug, lastUpdateTime } = useDocumentInfo()
  const isModified = useFormModified()
  const { setValue } = useField<string>({ path: markdownField })

  const [state, setState] = useState<State>('loading')
  const [score, setScore] = useState<null | Score>(null)
  const [isWorking, setIsWorking] = useState(false)
  // Bumped after Generate so the status and score are fetched again
  const [refreshKey, setRefreshKey] = useState(0)

  const endpoint =
    id && collectionSlug ? apiURL(config, `/${collectionSlug}/${id}/ai-readiness`) : undefined

  // Ask the server whether the stored markdown still matches the content.
  // Runs again after every save (lastUpdateTime changes).
  useEffect(() => {
    if (!endpoint) {
      return
    }
    const controller = new AbortController()
    setState('loading')
    fetch(endpoint, { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as { score?: null | Score; status?: MarkdownStatus }
        setState(response.ok && body.status ? body.status : 'error')
        setScore(body.score ?? null)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState('error')
        }
      })
    return () => controller.abort()
  }, [endpoint, lastUpdateTime, refreshKey])

  const generate = useCallback(async () => {
    if (!endpoint) {
      return
    }
    setIsWorking(true)
    try {
      const response = await fetch(endpoint, { credentials: 'include', method: 'POST' })
      const body = (await response.json()) as { error?: string; markdown?: string }
      if (!response.ok || typeof body.markdown !== 'string') {
        throw new Error(body.error || 'Could not generate markdown')
      }
      // Show the new markdown without marking the form as having unsaved changes
      setValue(body.markdown, true)
      setRefreshKey((key) => key + 1)
      toast.success('Markdown generated')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate markdown')
    } finally {
      setIsWorking(false)
    }
  }, [endpoint, setValue])

  let content: React.ReactNode = null

  if (!endpoint) {
    content = <p style={noteStyle}>Save the page first, then generate its markdown here.</p>
  } else if (isModified) {
    content = (
      <p style={noteStyle}>You have unsaved changes. Save the page, then check the markdown here.</p>
    )
  } else if (state === 'missing' || state === 'outdated') {
    content = (
      <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--base)' }}>
        <Button buttonStyle="secondary" disabled={isWorking} margin={false} onClick={generate} size="small">
          {isWorking ? 'Generating…' : state === 'missing' ? 'Generate' : 'Regenerate'}
        </Button>
        <p style={noteStyle}>
          {state === 'missing'
            ? 'This page has no markdown yet.'
            : 'The content changed since this markdown was generated.'}
        </p>
      </div>
    )
  } else if (state === 'up-to-date') {
    content = <p style={noteStyle}>✓ Markdown is up to date.</p>
  } else if (state === 'error') {
    content = <p style={noteStyle}>Couldn’t check the markdown status.</p>
  }

  return (
    <div style={{ marginBottom: 'var(--base)' }}>
      {score && !isModified && <ReadinessScore score={score} />}
      {content}
    </div>
  )
}
