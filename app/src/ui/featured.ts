import { featured, stocks } from '../../../shared/tokens'

const paths = [
  '70974/large/seeker-logo.jpg?1764922774',
  '21629/large/solana.jpg?1696520989',
  '28600/large/bonk.jpg?1696527587',
  '34188/large/jup.png?1704266489',
  '33566/large/dogwifhat.jpg?1702499428',
  '6319/large/USDC.png?1769615602',
  '55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704',
  '55638/large/Ticker_TSLA__Company_Name_Tesla_Inc.__size_200x200_2x.png?1746863299',
  '55586/large/Ticker_AAPL__Company_Name_Apple_Inc.__size_200x200_2x.png?1746807196',
  '66695/large/Ticker_SPX__Company_Name_SP500__size_200x200_2x.png?1750266819',
  '66696/large/QQQx.png?1750266952',
  '66699/large/Ticker_GLD__Company_Name_Gold__size_200x200_2x.png?1750267259',
]
// CoinGecko onchain token image URLs keyed by the canonical mint, never by a user-provided symbol.
const images = new Map<string, string>(
  [...featured, ...stocks].map((t, i) => [t.mint, 'https://coin-images.coingecko.com/coins/images/' + paths[i]]),
)
export const logo = (mint: string) => images.get(mint)
