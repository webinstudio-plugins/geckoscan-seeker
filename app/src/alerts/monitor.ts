import AsyncStorage from '@react-native-async-storage/async-storage'
import * as TaskManager from 'expo-task-manager'
import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications'
import * as Haptics from 'expo-haptics'
import { AppState } from 'react-native'
import { readQuotes } from '../data'
import { buildRule, evaluate, type NewRule, type Rule } from './rules'
import { price } from '../format'
import { attribution } from '../../../shared/model'
import { isMint } from '../../../shared/tokens'

const STORE = 'geckoscan.watch.1'
const TASK = 'geckoscan-watch'
const CHANNEL = 'watch'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export async function permission() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Watchlist thresholds',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 100, 70, 130],
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  })
  const prior = await Notifications.getPermissionsAsync()
  const result = prior.granted || !prior.canAskAgain ? prior : await Notifications.requestPermissionsAsync()
  if (!result.granted) throw new Error('Enable notifications in Android settings to receive watch alerts.')
}

export async function currentRules(): Promise<Rule[]> {
  const raw = await AsyncStorage.getItem(STORE)
  if (!raw) return []
  const rules: Rule[] = JSON.parse(raw)
  return rules.filter((rule) => isMint(rule.mint) && Number.isFinite(rule.target) && rule.target > 0)
}

let tail: Promise<unknown> = Promise.resolve()
function serialize<T>(action: () => Promise<T>) {
  const next = tail.then(action, action)
  tail = next.catch(() => undefined)
  return next
}

export async function syncTasks(rules: Rule[]) {
  const enabled = rules.some((r) => r.enabled)
  const registered = await TaskManager.isTaskRegisteredAsync(TASK)
  if (enabled && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 })
  if (!enabled && registered) await BackgroundTask.unregisterTaskAsync(TASK)
}

async function update(mutator: (rules: Rule[]) => Rule[]) {
  return serialize(async () => {
    const rules = mutator(await currentRules())
    await AsyncStorage.setItem(STORE, JSON.stringify(rules))
    await syncTasks(rules)
    return rules
  })
}

export async function watch(input: NewRule) {
  const rule = buildRule(input)
  await permission()
  return update((rules) => {
    if (rules.some((r) => r.id === rule.id)) throw new Error('That rule is already on your watchlist.')
    if (rules.length >= 24) throw new Error('Remove a watch before adding more than 24 rules.')
    return [rule, ...rules]
  })
}
export function removeWatch(id: string) {
  return update((rules) => rules.filter((r) => r.id !== id))
}
export async function toggleWatch(rule: Rule) {
  if (!rule.enabled) await permission()
  return update((rules) =>
    rules.map((r) => (r.id === rule.id ? { ...r, enabled: !rule.enabled, inside: false, checkedAt: 0 } : r)),
  )
}

export function checkRules() {
  return serialize(async () => {
    const rules = await currentRules()
    const active = rules.filter((r) => r.enabled)
    if (!active.length) return rules
    const snapshot = await readQuotes(active.map((r) => r.mint))
    const next = evaluate(rules, snapshot)
    if (next.stale) throw new Error('Latest prices are stale. Alerts will resume on a fresh quote.')
    if (next.fired.length) {
      if (!(await Notifications.getPermissionsAsync()).granted)
        throw new Error('Watch notifications are blocked in Android settings.')
      for (const event of next.fired) {
        const title =
          event.symbol + ' ' + event.metric + ' ' + (event.direction === 'above' ? '≥ ' : '≤ ') + price(event.target)
        await Notifications.scheduleNotificationAsync({
          identifier: event.id,
          content: {
            title,
            body: 'Now ' + price(event.last) + ' · Tap to inspect\n' + attribution,
            data: { mint: event.mint },
            sound: 'default',
          },
          trigger: { channelId: CHANNEL },
        })
      }
      if (AppState.currentState === 'active')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
    }
    await AsyncStorage.setItem(STORE, JSON.stringify(next.rules))
    return next.rules
  })
}

TaskManager.defineTask(TASK, async () => {
  try {
    await checkRules()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export function onNotificationTap(open: (mint: string) => void) {
  let handled = ''
  function accept(response: Notifications.NotificationResponse | null) {
    if (!response) return
    const req = response.notification.request
    const id = req.identifier + response.notification.date
    const mint = req.content.data?.mint
    if (handled === id || !isMint(mint)) return
    handled = id
    Notifications.clearLastNotificationResponse()
    open(mint)
  }
  const sub = Notifications.addNotificationResponseReceivedListener(accept)
  accept(Notifications.getLastNotificationResponse())
  return () => sub.remove()
}
