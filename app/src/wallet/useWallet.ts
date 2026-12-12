import { useRef, useState } from 'react'
import * as Haptics from 'expo-haptics'
import { revoke, walletError, walletRequest, type Operation } from './mwa'
import type { Network, Proof, Session } from './proof'

export function useWallet() {
  const [session, setSession] = useState<Session | null>(null)
  const [proof, setProof] = useState<Proof | null>(null)
  const [network, setNetwork] = useState<Network>('devnet')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [costs, setCosts] = useState<Record<string, number>>({})
  const locked = useRef(false)
  async function perform(op: Operation) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    if (op.type === 'proof') setProof(null)
    try {
      const result = await walletRequest(network, session, op)
      setSession(result.session)
      if (result.proof) setProof(result.proof)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      return result
    } catch (e) {
      setError(walletError(e))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  async function disconnect() {
    if (!session || locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await revoke(session)
    } catch {
      setError('Disconnected here. Check your wallet to revoke any remaining authorization.')
    } finally {
      setSession(null)
      setCosts({})
      setProof(null)
      setBusy(false)
      locked.current = false
    }
  }
  function selectNetwork(chain: Network) {
    if (session || locked.current) return
    setError('')
    setNetwork(chain)
    setProof(null)
  }
  return {
    session,
    proof,
    network,
    busy,
    error,
    costs,
    setCosts,
    perform,
    disconnect,
    selectNetwork,
    clearError: () => setError(''),
  }
}
export type Wallet = ReturnType<typeof useWallet>
