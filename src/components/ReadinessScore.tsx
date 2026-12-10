'use client'

import type { ReadinessScore as Score } from '../score/scoreMarkdown.js'

const scoreColor = (score: number) =>
  score >= 80 ? 'var(--theme-success-500)' : score >= 50 ? 'var(--theme-warning-500)' : 'var(--theme-error-500)'

/** Score badge plus a checklist: failed checks show their tip, passed ones are ticked */
export const ReadinessScore = ({ score }: { score: Score }) => {
  const failed = score.checks.filter((check) => !check.passed)
  const passed = score.checks.filter((check) => check.passed)

  return (
    <div
      style={{
        border: '1px solid var(--theme-elevation-150)',
        borderRadius: 'var(--style-radius-m)',
        marginBottom: 'var(--base)',
        padding: 'var(--base)',
      }}
    >
      <div style={{ alignItems: 'baseline', display: 'flex', gap: 'calc(var(--base) / 2)' }}>
        <strong style={{ color: scoreColor(score.score), fontSize: '2rem', lineHeight: 1 }}>
          {score.score}
        </strong>
        <span>/ 100 AI readiness score</span>
        <span style={{ color: 'var(--theme-elevation-500)', marginLeft: 'auto' }}>
          {score.wordCount} words
        </span>
      </div>

      {failed.length > 0 && (
        <ul style={{ margin: 'var(--base) 0 0', paddingLeft: '1.25rem' }}>
          {failed.map((check) => (
            <li key={check.id} style={{ marginBottom: 4 }}>
              <strong>{check.label}.</strong> {check.tip}
            </li>
          ))}
        </ul>
      )}

      {passed.length > 0 && (
        <p style={{ color: 'var(--theme-elevation-500)', margin: 'var(--base) 0 0' }}>
          {passed.map((check) => `✓ ${check.label}`).join('  ·  ')}
        </p>
      )}
    </div>
  )
}
