// Página de teste da corrida (só na branch de desenvolvimento): corrida livre sem conta, nada é salvo.
import * as Sound from './audio.js';
import { openKart } from './kart.js';
const P = { Gato: ['cat', '#e6b37a'], Cachorro: ['dog', '#cf9650'], Raposa: ['fox', '#db7940'], Coelho: ['rabbit', '#e4ddd0'], Hamster: ['hamster', '#c99b69'], Calopsita: ['bird', '#eee3b8'], Morcego: ['bat', '#51505b'] };
for (const [name, [kind, fur]] of Object.entries(P)) {
  const b = document.createElement('button'); b.textContent = name;
  b.onclick = () => { try { Sound.unlock?.(); } catch { } openKart({ pet: { name, kind, fur, look: { light: kind === 'bird' ? '#f6e6a0' : '#f8d69d', stripe: kind === 'fox' ? '#a44d32' : '#b57c52' }, acc: 'capacete', age: 2 }, online: false, petLook: () => ({}), sound: Sound.sfx, engine: Sound.engine }); };
  document.getElementById('sp').append(b);
}
