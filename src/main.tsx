import {createRoot} from 'react-dom/client';
import App from './App';
// Keep the base market rules before the shared responsive overrides, even
// when the player enters a room and the exchange code loads later.
import './results.css';
import './hunt.css';
import './contracts.css';
import './auction.css';
import './market.css';
import './styles.css';
import './realm.css';
import {Soundscape} from './Soundscape';
import './sound.css';
import './court.css';
import './arrival.css';
createRoot(document.getElementById('root')!).render(<Soundscape><App/></Soundscape>);
