import { useState } from 'react'
import { View } from 'react-native'
import { Check, Server, Usb } from 'lucide-react-native'
import type { Source } from '../../../shared/model'
import { setOrigin, USB } from '../data'
import { Action, Chip, ErrorBox, Field, Sheet, T, c, styles, toast } from './kit'

export function Settings({
  close,
  base,
  source,
  saved,
}: {
  close: () => void
  base: string
  source: Source
  saved: (value: string, mode: Source) => void
}) {
  const [value, setValue] = useState(base)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function apply(input: string) {
    setBusy(true)
    setError('')
    try {
      const mode = await setOrigin(input)
      saved(input.trim().replace(/\/+$/, ''), mode)
      toast('Data source updated')
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet title="Data source" close={close} source={source}>
      <View style={styles.card}>
        <View style={styles.split}>
          <Server color={c.primary} size={24} />
          <Chip label={source === 'pro' ? 'CoinGecko Pro' : 'Public'} />
        </View>
        <T kind="strong">{base || 'CoinGecko · GeckoTerminal'}</T>
        <T kind="muted">
          Public data includes pool trades and aggregate holder concentration. Use a Pro proxy for top-holder details,
          trade PnL and market references.
        </T>
      </View>
      <View style={{ gap: 8 }}>
        <T kind="strong">Trusted proxy origin</T>
        <Field
          value={value}
          onChangeText={setValue}
          testID="proxy-input"
          placeholder="https://your-worker.workers.dev"
          keyboardType="url"
          accessibilityLabel="Proxy origin"
          maxLength={260}
        />
        <T kind="small">
          Enter only a trusted server URL. Never enter an API key or wallet secret. Your server can see the mints you
          look up.
        </T>
      </View>
      <ErrorBox text={error} />
      <Action icon={Check} label="Check & save" busy={busy} disabled={!value.trim()} onPress={() => apply(value)} />
      <Action
        icon={Usb}
        label="Use local USB proxy"
        testID="usb-proxy"
        variant="secondary"
        disabled={busy}
        onPress={() => apply(USB)}
      />
      <Action label="Use direct public data" variant="ghost" disabled={busy} onPress={() => apply('')} />
    </Sheet>
  )
}
