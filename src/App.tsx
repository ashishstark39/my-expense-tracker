import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { DataProvider } from './data'
import Login from './screens/Login'
import Home from './screens/Home'
import Add from './screens/Add'
import Trends from './screens/Trends'
import Tips from './screens/Tips'
import Settings from './screens/Settings'
import Search from './screens/Search'
import { SyncBanner } from './components/SyncBanner'
import { setPref } from './lib/store'
import { TabBar } from './components/TabBar'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) setPref('et.snapshot', null)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <div className="center-msg muted">Loading…</div>
  if (!session) return <Login />

  return (
    <DataProvider>
      <HashRouter>
        <SyncBanner />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/add" element={<Add />} />
          <Route path="/edit/:id" element={<Add />} />
          <Route path="/trends" element={<Trends />} />
          <Route path="/tips" element={<Tips />} />
          <Route path="/search" element={<Search />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
        <TabBar />
      </HashRouter>
    </DataProvider>
  )
}
