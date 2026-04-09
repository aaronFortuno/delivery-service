# Delivery Service — Tasques pendents

## BUGS per resoldre
- [ ] **Color del 2n jugador**: el jugador 2 es veu a si mateix de color verd. Causa: el cyclist mesh es crea al primer frame amb VEHICLES[0] (verd) ABANS que arribi el game:state amb el colorIndex. Cal recrear el mesh quan el color canvia.
- [ ] **Zoom inicial**: massa llunyà, cal que el personatge es vegi gran i clar quan comença el joc
- [ ] **Cancel·lar càrrega de mapa**: si l'Overpass triga massa (>30s), no hi ha manera de tornar enrere. Cal botó "Cancel·lar" i feedback del que s'està carregant
- [ ] **Feedback de càrrega detallat**: mostrar què s'està fent (descarregant OSM, processant carrers, generant col·lisions, carregant ortofoto, etc.) com fem amb les elevacions

## GAMEPLAY — Core (prioritat alta)
- [ ] **Sistema de missions/checkpoints**: el servidor genera N punts de lliurament (POIs del mapa). Cada jugador ha de visitar-los en ordre. Quan s'apropa a un checkpoint, es marca com a completat
- [ ] **Minimapa**: vista fixa nord-amunt a la cantonada, mostra posició del jugador, checkpoints pendents, i altres jugadors. Essencial per orientar-se
- [ ] **HUD de missió**: nom del checkpoint actual ("Lliurament 2/5: Farmàcia Torres"), distància, fletxa de direcció
- [ ] **Selecció de vehicle**: pantalla prèvia al joc on cada jugador tria bici/ebike/scooter/monopatí amb stats visibles
- [ ] **Compte enrere**: 3-2-1 abans de començar la partida

## ADMIN — Panell del host (prioritat alta)
- [ ] **Editar noms dels jugadors**: l'admin pot canviar noms inadequats
- [ ] **Expulsar jugadors**: botó per fer fora un jugador de la sala
- [ ] **Configurar partida**: nombre de checkpoints, temps límit, velocitat del joc
- [ ] **Toggle visibilitat labels**: mostrar/ocultar noms de carrers i POIs (dificultat)
- [ ] **Acabar partida manualment**: botó per finalitzar el joc en qualsevol moment

## END-GAME — Resultats (prioritat mitjana)
- [ ] **Enregistrament de rutes**: el servidor guarda la ruta de cada jugador (ja ho fa parcialment)
- [ ] **Pantalla de resultats**: mapa amb totes les rutes pintades amb colors, estadístiques (temps, distància, velocitat mitjana)
- [ ] **Ruta òptima**: calcular amb A* la ruta més curta i comparar-la amb les dels jugadors
- [ ] **Classificació**: ranking per temps de completar la missió

## VISUAL — Millores (prioritat mitjana)
- [ ] **Zona de joc circular**: màscara o clip de la zona jugable a un cercle, amb fade als límits
- [ ] **Cel**: skybox o gradient en lloc del gris fosc actual
- [ ] **Ombrejat d'elevació**: shading més clar al terreny per fer evidents els desnivells
- [ ] **Ortofoto/terreny millor alineació**: millorar mapping de textura satèl·lit

## INFRAESTRUCTURA (prioritat baixa)
- [ ] **Deploy GitHub Pages** (client)
- [ ] **Deploy Render** (server)
- [ ] **Radi adaptatiu per densitat** — ja implementat al servidor, validar que funciona bé

## IMPLEMENTAT ✓
- [x] Monorepo TypeScript (shared/server/client)
- [x] Dades OSM reals (carrers, edificis, POIs amb noms)
- [x] Three.js renderer 3D amb edificis extrudits
- [x] Moviment WASD amb col·lisió (wall-sliding)
- [x] Gir invertit en marxa enrere
- [x] Càmera 3D amb tilt ajustable + orbita lateral + delay en girs
- [x] Ciclista stick-man amb animació de pedaleig
- [x] Multiplayer (Socket.io: crear sala, unir-se amb codi, veure altres jugadors)
- [x] Colors assignats pel servidor (consistents entre clients)
- [x] Map picker Leaflet amb cerca d'adreces (Nominatim)
- [x] Elevació real (OpenTopoData) amb progrés de càrrega
- [x] Desnivells afecten velocitat (pujada frena, baixada accelera, gravetat)
- [x] Ortofoto satèl·lit (ESRI tiles) com a fons del terreny
- [x] Radi dinàmic per densitat (rural = 2.5km, urbà = 400m)
- [x] HUD: velocímetre, temps, distància, altitud, pendent
- [x] Labels 3D: noms de carrers al terra, POIs com a rètols de façana
- [x] Tot transitable excepte edificis (velocitat variable per superfície)
- [x] Spawn automàtic al carrer més proper
