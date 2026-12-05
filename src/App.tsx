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
import { TabBar } from './components/TabBar'

const Soon = () => <div className="page muted">Coming soon</div>

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <div className="center-msg muted">Loading…</div>
  if (!session) return <Login />

  return (
    <DataProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/add" element={<Add />} />
          <Route path="/edit/:id" element={<Add />} />
          <Route path="/trends" element={<Trends />} />
          <Route path="/tips" element={<Tips />} />
          <Route path="/settings" element={<Soon />} />
        </Routes>
        <TabBar />
      </HashRouter>
    </DataProvider>
  )
}
