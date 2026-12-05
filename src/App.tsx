import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { DataProvider } from './data'
import Login from './screens/Login'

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
      <div className="center-msg">
        <p>Signed in.</p>
        <button className="btn ghost" onClick={() => void supabase.auth.signOut()}>Log out</button>
      </div>
    </DataProvider>
  )
}
