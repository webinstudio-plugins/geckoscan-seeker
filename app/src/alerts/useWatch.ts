import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { checkRules, currentRules, removeWatch, syncTasks, toggleWatch, watch } from './monitor'
import type { NewRule, Rule } from './rules'

export function useWatch() {
  const [rules, setRules] = useState<Rule[]>([])
  const [message, setMessage] = useState('')
  const [checking, setChecking] = useState(false)
  const refresh = useCallback(async () => {
    setChecking(true)
    try {
      setRules(await checkRules())
      setMessage('')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Watch refresh failed.')
    } finally {
      setChecking(false)
    }
  }, [])
  useEffect(() => {
    let live = true
    async function restore() {
      const saved = await currentRules()
      if (!live) return
      setRules(saved)
      try {
        await syncTasks(saved)
      } catch {
        setMessage('Android background checks unavailable. Keep the app open to check watches.')
        return
      }
      await refresh()
    }
    const resume = () => void restore().catch(() => setMessage('Could not load your local watchlist.'))
    resume()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') resume()
    })
    const id = setInterval(() => {
      if (AppState.currentState === 'active') void refresh()
    }, 60_000)
    return () => {
      live = false
      clearInterval(id)
      subscription.remove()
    }
  }, [refresh])
  async function add(input: NewRule) {
    setRules(await watch(input))
    void refresh()
  }
  async function change(rule: Rule, remove = false) {
    try {
      setRules(await (remove ? removeWatch(rule.id) : toggleWatch(rule)))
      setMessage('')
      if (!remove && !rule.enabled) void refresh()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not update this rule.')
    }
  }
  return { rules, message, checking, refresh, add, change }
}
export type Watch = ReturnType<typeof useWatch>
