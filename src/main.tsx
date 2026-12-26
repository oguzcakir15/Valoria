import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import './realm.css';
import {Soundscape} from './Soundscape';
import './sound.css';
createRoot(document.getElementById('root')!).render(<Soundscape><App/></Soundscape>);
