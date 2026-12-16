import { createClient, RealtimeChannel } from '@supabase/supabase-js'
import { authService } from './authService'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseBrowser = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null

export function subscribeToStudentFees(studentId: string, onChange: () => void): RealtimeChannel | null {
  const token = authService.getToken()
  if (!supabaseBrowser || !token) return null
  supabaseBrowser.realtime.setAuth(token)
  return supabaseBrowser
    .channel(`student-fees-${studentId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'fee_accounts', filter: `student_id=eq.${studentId}` }, onChange)
    .subscribe()
}
