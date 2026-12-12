import { ScrollView, Button, Text, View } from 'react-native'
import { useWallet } from './src/wallet/useWallet'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'

export default function App(){
  const wallet=useWallet()
  return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#0B0E10'}}>
    <StatusBar style="light" />
    <ScrollView contentContainerStyle={{padding:24,gap:20}}>
      <Text style={{color:'#c0f870',fontSize:26,fontWeight:'bold'}}>GeckoScan Seeker</Text>
      <View testID="tab-wallet" accessible><Text style={{color:'white'}}>Wallet · {wallet.network}</Text></View>
      {wallet.session ? <>
        <Text style={{color:'white'}}>{wallet.session.address}</Text>
        <Button testID="wallet-proof" title="Sign & verify" disabled={wallet.busy} onPress={()=>wallet.perform({type:'proof'})} />
        {wallet.proof && <Text style={{color:'#c0f870'}}>Signature verified</Text>}
        <Button title="Disconnect" disabled={wallet.busy} onPress={wallet.disconnect} />
      </> : <Button testID="wallet-connect" title="Connect wallet" disabled={wallet.busy} onPress={()=>wallet.perform({type:'connect'})} />}
      <Text style={{color:'#ffaaaa'}}>{wallet.error}</Text>
    </ScrollView>
  </SafeAreaView></SafeAreaProvider>
}
