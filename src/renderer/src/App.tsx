import React, { useEffect, useState } from 'react'
import { AppStateProvider } from './hooks/useAppState'
import { MainHub } from './views/main/MainHub'
import { DesktopCanvas } from './views/desktop/DesktopCanvas'
import { AlertPopup } from './views/popups/AlertPopup'
import { QuickAddPopup } from './views/popups/QuickAddPopup'

function parseHashRoute(hash: string): { path: string; query: URLSearchParams } {
  const cleaned = hash.replace(/^#/, '') || '/main'
  const [pathPart, queryPart] = cleaned.split('?')
  return {
    path: pathPart || '/main',
    query: new URLSearchParams(queryPart || '')
  }
}

const RouterView: React.FC = () => {
  const [route, setRoute] = useState(() => parseHashRoute(window.location.hash))

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute(window.location.hash))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (route.path === '/desktop') {
    const layer = route.query.get('layer') === 'top' ? 'top' : 'bottom'
    return <DesktopCanvas layer={layer} />
  }

  if (route.path === '/popup/alert') {
    return <AlertPopup />
  }

  if (route.path === '/popup/quick-add') {
    return <QuickAddPopup initialDate={route.query.get('date') || undefined} />
  }

  return (
    <MainHub
      initialTab={route.query.get('tab') || undefined}
      initialEditTaskId={route.query.get('editTaskId') || undefined}
      initialCreateTaskTitle={
        route.query.has('createTaskTitle')
          ? (route.query.get('createTaskTitle') ?? '')
          : undefined
      }
    />
  )
}

export const App: React.FC = () => {
  return (
    <AppStateProvider>
      <RouterView />
    </AppStateProvider>
  )
}
