import { BingoCardEditor } from '@/features/bingo/BingoCardEditor'
import { SharedCardView } from '@/features/bingo/SharedCardView'
import { useHashRoute } from '@/features/bingo/useHashRoute'

function App() {
  const route = useHashRoute()

  // Two views, and only ever one of them mounted: the editor's hook is the
  // only thing that reads or writes the stored card, so opening someone
  // else's link cannot touch your own.
  return route.kind === 'share' ? <SharedCardView encoded={route.encoded} /> : <BingoCardEditor />
}

export default App
