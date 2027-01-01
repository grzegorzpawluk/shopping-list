import { useState } from 'react'
import type { RepositorySyncStatus } from '../../data/repository'
import { Sheet } from '../../components/Sheet'
import { strings } from '../../lib/strings'
import type { ListRepository } from '../../data/repository'
import { useSyncStatus } from './useSyncStatus'

interface SyncStatusIndicatorProps {
  repository: ListRepository
}

function getStatusLabel(status: RepositorySyncStatus): string {
  if (status.mode === 'local') {
    return strings.syncLocal
  }
  if (status.state === 'pending') {
    return strings.syncPending
  }
  if (status.state === 'synchronized') {
    return strings.syncComplete
  }
  return strings.syncInProgress
}

function getStatusDescription(status: RepositorySyncStatus): string {
  if (status.mode === 'local') {
    return strings.syncLocalDescription
  }
  if (status.state === 'pending') {
    return strings.syncPendingDescription
  }
  if (status.state === 'synchronized') {
    return strings.syncCompleteDescription
  }
  return strings.syncInProgressDescription
}

function StatusIcon({ status }: { status: RepositorySyncStatus }) {
  const iconClassName =
    status.mode === 'shared' && status.state === 'synchronizing'
      ? 'size-4 shrink-0 motion-safe:animate-spin'
      : 'size-4 shrink-0'

  if (status.mode === 'local') {
    return (
      <svg
        aria-hidden="true"
        className={iconClassName}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <rect height="14" rx="2" width="20" x="2" y="5" />
        <path d="M6 9h.01M10 9h.01M2 15h20" />
      </svg>
    )
  }
  if (status.state === 'pending') {
    return (
      <svg
        aria-hidden="true"
        className={iconClassName}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    )
  }
  if (status.state === 'synchronized') {
    return (
      <svg
        aria-hidden="true"
        className={iconClassName}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <path d="M20 16.2A4.5 4.5 0 0 0 18 7.5h-1.3A6 6 0 1 0 5 16.3" />
        <path d="m8 13 3 3 5-6" />
      </svg>
    )
  }
  return (
    <svg
      aria-hidden="true"
      className={iconClassName}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      <path d="M20 7v5h-5M4 17v-5h5" />
      <path d="M5.64 9a7 7 0 0 1 11.55-2.6L20 12M4 12l2.81 5.6A7 7 0 0 0 18.36 15" />
    </svg>
  )
}

function getStatusClassName(status: RepositorySyncStatus): string {
  if (status.mode === 'local') {
    return 'border-slate-600 bg-slate-800 text-slate-200'
  }
  if (status.state === 'synchronized') {
    return 'border-emerald-800 bg-emerald-950 text-emerald-200'
  }
  return 'border-amber-800 bg-amber-950 text-amber-200'
}

export function SyncStatusIndicator({ repository }: SyncStatusIndicatorProps) {
  const [open, setOpen] = useState(false)
  const status = useSyncStatus(repository)
  const label = getStatusLabel(status)
  const modeLabel =
    status.mode === 'local' ? strings.syncLocalMode : strings.syncSharedMode
  const lastConfirmedLabel =
    status.lastConfirmedAt === null
      ? strings.syncNeverConfirmed
      : new Intl.DateTimeFormat('pl-PL', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(status.lastConfirmedAt)

  return (
    <>
      <button
        aria-label={strings.syncIndicatorAccessibleName(label)}
        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-medium sm:px-3 ${getStatusClassName(status)}`}
        onClick={() => setOpen(true)}
        type="button"
      >
        <StatusIcon status={status} />
        <span className="whitespace-nowrap">{label}</span>
      </button>
      <Sheet
        onClose={() => setOpen(false)}
        open={open}
        title={strings.syncDetailsTitle}
      >
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold">{strings.syncModeLabel}</dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-300">
              {modeLabel}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{strings.syncStatusLabel}</dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-300">{label}</dd>
          </div>
          <div>
            <dt className="font-semibold">{strings.syncLastConfirmedLabel}</dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-300">
              {lastConfirmedLabel}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{strings.syncPendingChangesLabel}</dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-300">
              {status.hasPendingChanges ? strings.yes : strings.no}
            </dd>
          </div>
          <p className="border-t border-slate-200 pt-3 text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {getStatusDescription(status)}
          </p>
        </dl>
      </Sheet>
    </>
  )
}
