import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PsxRenderer } from './render/PsxRenderer';
import { createPsxMaterial, psxUniforms } from './render/psxMaterial';
import { Input, MOUSE_SENSITIVITY } from './player/input';
import { PLAYER, PlayerController } from './player/controller';
import { BATTERY_RECHARGE, Flashlight } from './player/flashlight';
import { RunManager } from './core/run';
import { ambientAt, POWER, PROGRAMME, RIDE, RUN_DURATION, runPhase, SHADOW } from './core/tension';
import { playerName, withName } from './gen/player';
import { stationsOfLevel } from './gen/graph';
import { TICKET_FLAG, darkStations, motorFlag } from './gen/power';
import { createPowerLights, type PowerLights } from './world/powerLights';
import { clamp, lerp } from './core/math';
import { Random, subSeed } from './core/prng';
import { buildStation, type BuiltStation } from './world/stationBuilder';
import { loadKit } from './world/kit';
import { createDust } from './render/atmosphere';
import { lampFor } from './world/kitSpec';
import { Fluorescents } from './systems/fluorescents';
import { NoiseBus } from './systems/noise';
import {
  ENDING_SECONDS,
  cameraHeight,
  creditCards,
  endingCuesBetween,
  endingFrame,
  endingStats,
} from './systems/ending';
import { stairY } from './world/exitSpec';
import { buildExitStairs, type ExitStairs } from './world/exitStairs';
import { createCredits } from './ui/credits';
import { InteractionSystem } from './systems/interaction';
import {
  createStationInteractions,
  type CardBack,
  type StationInteractions,
} from './systems/stationInteractions';
import { createPropInteractions, type PropInteractions } from './systems/propInteractions';
import { KEY_LABEL } from './systems/access';
import {
  countItem,
  grantKey,
  hasKey,
  INVENTORY_SLOTS,
  itemInfo,
  removeItems,
} from './systems/inventory';
import { addRefToJournal, addToJournal, journalPages } from './systems/journal';
import { knownPages, newPapers } from './systems/progress';
import {
  discoverStation,
  lineEdgesBetween,
  mapView,
  travelExpress,
  travelLink,
} from './systems/map';
import { STYLES, type StyleId } from './gen/styles';
import { MACHINE_HUM } from './audio/machines';
import { Announcer, nextTrainAt } from './systems/announcer';
import {
  composeAnnouncement,
  composeCarAnnouncement,
  spokenName,
  type Announcement,
  type CarAnnounceKind,
  type PlayerFact,
} from './gen/announcements';
import { createCarShow, type CarShow } from './systems/carShow';
import { createCarHaunts, type CarHaunts } from './systems/carHaunts';
import { createCritterSim, planCritters, type CritterSim } from './systems/critters';
import { createCritterMeshes, type CritterMeshes } from './world/critterMesh';
import { screenAt, TvSim, type TvShow } from './systems/tvs';
import { createTvScreens, type TvScreens } from './world/tvScreens';
import { createExhibitView, type ExhibitView } from './world/exhibitArt';
import { RadioSim } from './systems/radios';
import { broadcastLines } from './gen/radio';
import { Programmes, forgetRunHints } from './systems/programmes';
import {
  PROGRAMMES,
  programmeLines,
  programmeStation,
  type ProgrammeLevel,
} from './gen/programmes';
import { planLockerKey } from './gen/lockerKey';
import { PaPlayer } from './audio/pa';
import { createStationSigns, type StationSigns } from './world/signs';
import { createWorldAnomalies, type WorldAnomalies } from './world/worldAnomalies';
import { createLandmarkViews, type LandmarkViews } from './world/landmarkMeshes';
import { planWorldAnomalies } from './gen/worldAnomalies';
import { JournalPanel, type ReaderKey } from './ui/journalPanel';
import { planBoard } from './gen/boards';
import { ExamineView } from './ui/examine';
import { controlRoomOf, planControlRooms } from './gen/controlRooms';
import { cabArrival } from './gen/cab';
import { lightFlag, mastersOf } from './systems/control';
import { createCarFind, type CarFind } from './systems/carFinds';
import { planWagon } from './gen/wagon';
import { getLore, type LoreEntry } from './gen/lore';
import { InventoryPanel, type InventorySnapshot } from './ui/inventoryPanel';
import { MinigamePanel } from './ui/minigamePanel';
import { ShadowStalker, type ShadowFrame } from './systems/shadow';
import { canReach, hidePose, standingNear } from './systems/hiding';
import type { HideSpot } from './world/hideSpots';
import { createShadowFigure } from './world/shadowFigure';
import { hasProgress, newSave, writeSave } from './core/save';
import { setBindings, type Action } from './core/bindings';
import { loadSettings, writeSettings } from './systems/settings';
import {
  getLang,
  isAvailable,
  resolve,
  setLang,
  t,
  tList,
  type ListKey,
  type MsgRef,
  type TextKey,
} from './i18n';
import { Menu } from './ui/menu';
import { WatchFace } from './ui/watchFace';
import { watchTime } from './systems/watch';
import { controlsHint, createGameMenus } from './ui/gameMenus';
import type { KeyId, StationId } from './gen/types';
import { Hud } from './ui/hud';
import { installPixelFont } from './ui/pixelFont';
import { SHORTCUTS, TrainPlanner, type TrainArrival } from './gen/trains';
import { createStationTrains, type StationTrains } from './systems/stationTrains';
import {
  closingAt,
  closingCuesBetween,
  WAKE_CUES,
  WAKE_FLASHLIGHT_AT,
  WAKE_SECONDS,
  WAKE_SKIPPABLE_FROM,
  WAKE_SOUND_AT,
  wakePose,
  wakeVariant,
  yawFacing,
} from './systems/cinematics';
import { DoorDrift } from './systems/doorDrift';
import { Flares } from './systems/flares';
import { rideFor, rideSway } from './systems/ride';
import { Trip } from './systems/trip';
import { buildTrainCar, type BuiltCar, type SignContent } from './world/trainCar';
import { surfaceTagAt } from './world/surface';
import type { OutsideStop } from './world/outside/outside';
import { legDistance } from './world/outside/plan';
import { platformSpawn } from './world/trainMesh';
import { ROLLING_STOCK, stockFor, type StockId } from './world/rollingStock';
import { SUMMONS_ROOMS, composeSummons } from './gen/announcements';
import { lockedRoom } from './gen/caches';
import { Summons, inRoom, type CalledRoom } from './systems/summons';
import type { Route } from './systems/shadow';
import type { StationGeometry } from './world/stationGeometry';
import { findPath, nearestNode } from './world/navGraph';
import type { Interactable } from './systems/interaction';
import { planDepotPuzzle, solveSequence } from './gen/puzzles';
import { DebugOverlay, levelLines, nextAtLevel } from './ui/debugOverlay';
import { NetworkView } from './ui/networkView';
import { StationView } from './ui/stationView';
import { AudioEngine } from './audio/engine';
import { AcousticSpace } from './audio/acoustics';
import { closenessOf } from './audio/mix';
import { AudioDirector } from './audio/director';
import { playSound, renderStats, SOUND_NAMES, type SoundName } from './audio/synth';

/** Con un texto abierto: qué hace cada tecla en el lector. */
const READER_KEYS: ReadonlyArray<readonly [Action, ReaderKey]> = [
  ['forward', 'up'],
  ['back', 'down'],
  ['left', 'left'],
  ['right', 'right'],
  ['interact', 'interact'],
];

async function boot(): Promise<void> {
  const [, kit] = await Promise.all([RAPIER.init(), loadKit()]);

  const app = document.getElementById('app')!;
  const hint = document.getElementById('hint')!;

  // Parámetros de URL: ?seed=1234 (partida nueva con esa semilla, sin cargar el guardado)
  // y ?station=s2_3 (empezar en esa estación, para depurar).
  const params = new URLSearchParams(location.search);
  // La depuración (F1) y los parámetros de URL hacen trampas (y `?seed=` pisaría la partida guardada):
  // solo en desarrollo. La versión publicada no los tiene, ni siquiera con un parámetro.
  const debugAllowed = import.meta.env.DEV;
  const urlSeed = debugAllowed ? params.get('seed') : null;
  const urlStation = debugAllowed ? params.get('station') : null;
  // ?ending=ja (o es, en, en-gb), con ,18 para empezar en el segundo 18: la muestra del final
  const urlEnding = debugAllowed ? params.get('ending') : null;
  const direct = urlSeed !== null || urlStation !== null || urlEnding !== null;
  const runs = new RunManager(urlSeed !== null ? Number(urlSeed) >>> 0 : undefined);
  const net = runs.network;

  const psx = new PsxRenderer(app);
  const input = new Input(psx.renderer.domElement);
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 1, 20); // niebla hacia negro, no gris (GDD)
  const ambientLight = new THREE.AmbientLight(0x303830, 0.6);
  scene.add(ambientLight);

  const fluorescents = new Fluorescents(scene, subSeed(net.worldSeed, 'fluorescents'));
  const player = new PlayerController(RAPIER, world, input, psx.aspect, new THREE.Vector3(0, 0, 0));
  scene.add(player.camera);
  psx.onResize = (a) => player.setAspect(a);

  let flashlight = new Flashlight(player.camera, subSeed(runs.run.runSeed, 'flashlight'));
  const debug = new DebugOverlay();
  const networkView = new NetworkView();
  const stationView = new StationView();
  const hud = new Hud();
  const watch = new WatchFace();
  const journalPanel = new JournalPanel();
  const examine = new ExamineView();
  const inventoryPanel = new InventoryPanel(itemInfo);
  const minigamePanel = new MinigamePanel();
  const audioEngine = new AudioEngine();
  audioEngine.unlock(); // el navegador solo deja sonar tras un gesto: el primer clic o tecla
  const audio = new AudioDirector(audioEngine, new Random(subSeed(net.worldSeed, 'audio')));
  const interaction = new InteractionSystem(RAPIER, world);
  const pa = new PaPlayer(audioEngine, new Random(subSeed(net.worldSeed, 'pa')));
  const announcer = new Announcer();
  announcer.reset(runs.run.runSeed);
  // --- Ajustes y menús ---
  const settings = loadSettings();
  if (urlEnding !== null) {
    const [lang] = urlEnding.split(',');
    if (lang && isAvailable(lang)) settings.language = lang; // solo esta carga: no se guarda
  }
  // El interfaz escribe con la fuente de píxeles, al tamaño del píxel con el que se pinta el juego
  const rescaleUi = installPixelFont(() => psx.settings.internalHeight);
  /** Lleva los ajustes a todo lo que los usa. */
  const applySettings = (): void => {
    const { video, controls, access } = settings;
    setLang(settings.language);
    document.documentElement.lang = getLang();
    document.title = t('game.name');
    const resized = psx.settings.internalHeight !== video.internalHeight;
    Object.assign(psx.settings, video, { minBrightness: access.minBrightness });
    if (resized) psx.resize();
    rescaleUi();
    Object.assign(audioEngine.settings, settings.audio);
    audioEngine.applySettings();
    setBindings(controls.bindings);
    input.mouseSensitivity = MOUSE_SENSITIVITY * controls.mouseSensitivity;
    input.invertY = controls.invertY;
    player.headBob = access.headBob;
    hint.textContent = controlsHint(controls.bindings, debugAllowed);
  };
  applySettings();

  const menuRng = new Random(subSeed(net.worldSeed, 'menu'));
  const menu = new Menu((s) => {
    const voice = audioEngine.voice(menuRng, s === 'move' ? 0.5 : 1);
    if (voice) playSound('flashlight', voice);
  });
  /** `true` desde que se ha jugado en esta carga. */
  let started = false;
  /** Recarga pedida desde un menú: no hay que avisar de que se pierde la run. */
  let leaving = false;
  /** Recarga la página sin parámetros de depuración. */
  const restart = (): void => {
    leaving = true;
    location.replace(location.pathname);
  };
  /** Marca de «acabo de crear la partida», para no volver a enseñar el título tras recargar. */
  const FRESH = 'ultima-parada:fresh';
  const menus = createGameMenus({
    menu,
    settings,
    changed: () => {
      applySettings();
      writeSettings(settings);
    },
    hasProgress: () => hasProgress(runs.save),
    worldSeed: net.worldSeed,
    play: () => input.lock(),
    newGame: (text) => {
      const typed = text.trim();
      // Sin semilla y sin nada que borrar sirve el mundo que ya está cargado
      if (!typed && !hasProgress(runs.save)) return input.lock();
      const seed = !typed
        ? Date.now() >>> 0
        : /^\d+$/.test(typed)
          ? Number(typed) >>> 0
          : subSeed(0, typed);
      writeSave(newSave(seed));
      sessionStorage.setItem(FRESH, '1');
      restart();
    },
    quitToTitle: restart,
  });
  // Ctrl (agacharse) + W cierra la pestaña: que el navegador pregunte antes de perder la run
  window.addEventListener('beforeunload', (e) => {
    if (started && !leaving && !ended) e.preventDefault();
  });
  document.addEventListener('pointerlockerror', () => menu.setNotice(t('menu.pointerLockError')));

  /** Hasta cuándo (ms de reloj de pared) sigue en pantalla el subtítulo del último anuncio. */
  let paUntil = 0;
  let ended = false;
  /** Lo que hace ruido, para quien escuche (fase 2). */
  const noise = new NoiseBus();
  /** Segundos desde que se abrió la salida, hasta que empiezan los créditos. */
  let ending: number | null = null;
  /** La escalera del final, mientras dura (`world/exitStairs.ts`). */
  let exitScene: ExitStairs | null = null;
  /** Estática que pone la cinemática del final. */
  let endingFx = 0;
  const credits = createCredits();
  /** Depuración: el final se queda quieto en un instante, para mirarlo con calma. */
  let endingHeld = false;

  // --- Estación actual: solo hay una cargada. Al viajar se descarga la anterior. ---
  let current: BuiltStation | null = null;
  let interactions: StationInteractions | null = null;
  let props: PropInteractions | null = null;
  let trains: StationTrains | null = null;
  let signs: StationSigns | null = null;
  let landmarks: LandmarkViews | null = null;
  let worldAnomalies: WorldAnomalies | null = null;
  let critters: CritterSim | null = null;
  let critterMeshes: CritterMeshes | null = null;
  // --- La Sombra: aparece, acecha y, si te coge, caes y acaba la run ---
  const stalker = new ShadowStalker(new Random(subSeed(runs.run.runSeed, 'shadow')));
  /** Lo que se ha dejado en la sala a la que llama la megafonía. */
  let offering: { remove(): void } | null = null;
  noise.listen((n) => stalker.hear(n.kind));
  /** El escondite en el que se ha metido el jugador (o el último). */
  let hideout: { kind: HideSpot['kind']; front: { x: number; y: number; z: number } } | null = null;
  /** Lo que queda por sonar del presagio: cada cosa, con su espera. */
  let omens: { left: number; sound: SoundName; at: { x: number; y: number; z: number } }[] = [];
  let omenCount = 0;
  const shadowFigure = createShadowFigure(kit);
  scene.add(shadowFigure.object);
  /** Las bengalas encendidas en la estación cargada. */
  const flares = new Flares(scene, subSeed(net.worldSeed, 'flare'));
  /** Las puertas que se cierran solas; una por estación. */
  let doorDrift: DoorDrift | null = null;
  /** Cuánta estática hay ahora mismo en pantalla (suavizada). */
  let shadowFx = 0;
  /** Estallido de estática al encontrársela de cerca; se apaga enseguida. */
  let jolt = 0;
  /** Cayendo: segundos desde que te cogió y altura de los ojos en ese momento. */
  let dying: { t: number; eye: number; floor: number } | null = null;
  // --- Principio y final de la run (systems/cinematics) ---
  /** Despertando en el banco: segundos desde que empezó; `null` = ya de pie. */
  let wake: { t: number } | null = null;
  /** Segundos de reloj que quedaban en el fotograma anterior (para los sonidos del cierre). */
  let lastRemaining = RUN_DURATION;
  const DEATH_SECONDS = 3.4;
  /** Fracción de tubos que hay apagados por los apagones de zona. */
  let lastBlackout = 0;
  // --- Electricidad, billete y necesidades (ideas del usuario) ---
  /** Las estaciones con el motor parado en esta run. */
  let darkRun: { seed: number; stations: ReadonlySet<StationId> } | null = null;
  const isDark = (id: StationId): boolean => {
    if (darkRun?.seed !== runs.run.runSeed)
      darkRun = { seed: runs.run.runSeed, stations: darkStations(net, runs.run.runSeed) };
    return darkRun.stations.has(id);
  };
  /** ¿Hay corriente donde está el jugador? (en el vagón, sí) */
  const hasPower = (): boolean =>
    !current ||
    !isDark(current.station.id) ||
    runs.run.solved.includes(motorFlag(current.station.id));
  let powerLights: PowerLights | null = null;
  /** Las teles de la estación: qué enseñan, sus pantallas y la estática de la más cercana. */
  let tvSim: TvSim | null = null;
  let tvScreens: TvScreens | null = null;
  let exhibitView: ExhibitView | null = null;
  let tvLoop: { set: number; stop(fade?: number): void } | null = null;
  let radioSim: RadioSim | null = null;
  let radioLoop: { stop(fade?: number): void } | null = null;
  /** Las ganas que dan lo bebido y lo comido; duran la run. */
  const needs = { bladder: false, bowel: false };
  /** Avisos que salen un poco después, para no pisar al de llegada. */
  let notices: { left: number; text: string }[] = [];
  /** Por dónde va cada programa largo en esta run. */
  const programmes = new Programmes();
  /** La megafonía llamando por tu nombre (ver `systems/summons.ts`). */
  const summons = new Summons(new Random(subSeed(runs.run.runSeed, 'summons')));
  /** Última combinación run·fase con la que se dibujaron los carteles. */
  let signsKey = '';

  // --- Trenes: horarios de la run, faros compartidos y, durante un viaje, el vagón ---
  // Las llaves del llavero abren trenes directos entre niveles
  const planner = new TrainPlanner(
    net,
    () => SHORTCUTS.map((s) => s.key).filter((k) => hasKey(runs.save, k)),
    () => mastersOf(runs.save),
  );
  // Los faros: un solo foco para todos los trenes, para no recompilar shaders
  const headlight = new THREE.SpotLight(0xfff0d0, 0, 30, 0.75, 0.7, 1.4);
  scene.add(headlight, headlight.target);
  // Las lámparas del túnel que barren el interior del vagón (siempre en la escena, como los faros)
  const passLight = new THREE.PointLight(0xffdfa0, 0, 4.5, 1.2);
  scene.add(passLight);
  const dust = createDust();
  scene.add(dust.points);
  let trip: Trip | null = null;
  let car: BuiltCar | null = null;
  let carStyle: StyleId = 'us'; // el timbre de las puertas del modelo en el que se viaja
  /** El modelo del tren en el que se viaja (o del que se acaba de bajar). */
  let carStock: StockId = 'us';
  let swayClock = 0;
  /** Lo que pasa dentro del vagón. */
  let carShow: CarShow | null = null;
  let carHaunts: CarHaunts | null = null;
  const announceRng = new Random(subSeed(net.worldSeed, 'car:pa'));

  /**
   * Carga una estación y coloca al jugador. `arrival`: `start` = despierta en el banco,
   * `landing` = llega por un enlace vertical (si lo tiene), `hall` = en el vestíbulo,
   * `{ platform }` = baja de un tren en ese andén.
   */
  function loadStation(
    id: string,
    arrival: 'start' | 'landing' | 'hall' | { platform: string; stock?: StockId } = 'hall',
  ): void {
    const station = net.stations.find((s) => s.id === id);
    if (!station) throw new Error(`estación desconocida: ${id}`);
    unloadStation();
    stalker.reset(new Random(subSeed(runs.run.runSeed, `shadow:${id}`)));
    const level = station.level as ProgrammeLevel;
    const hosts = programmeStation(net, level) === id;
    current = buildStation(RAPIER, world, station, kit, {
      isStart: id === net.startStation,
      hasControl: controlRoomOf(net, id) !== undefined,
      programme: hosts ? PROGRAMMES[level].medium : undefined,
    });
    scene.add(current.root);
    const built = current;
    audioEngine.setSpace(
      new AcousticSpace(built.geometry.acoustics, (door) => built.physics.isClosed(door)),
    );
    signs = createStationSigns(current.root, current.geometry, net, station);
    landmarks = createLandmarkViews(
      current.root,
      current.geometry.landmarks,
      net,
      station,
      current.bakeObject,
    );
    // Bichos: los mismos en la misma run; en la siguiente pueden estar en otro sitio
    const plan = planCritters(current.geometry, runs.run.runSeed, station.level);
    critters = createCritterSim(plan, current.geometry);
    critterMeshes = createCritterMeshes(critters.critters);
    current.root.add(critterMeshes.object);
    signsKey = '';
    doorDrift = new DoorDrift(new Random(subSeed(runs.run.runSeed, `doors:${id}`)));
    interactions = createStationInteractions(current, {
      runs,
      hud,
      descend: (to) => {
        if (current) markTravelled({ from: current.station.id, to });
        loadStation(to, 'landing');
        hud.toast(`Nivel -${runs.level}`, 4);
      },
      read: readLore,
      reading: () => journalPanel.isOpen,
      clack: (at) => {
        // Dos fichas que caen
        audio.onProp('breaker', at);
        audio.onProp('knock', at);
      },
      isOpen: (prop) => props?.isOpen(prop) ?? false,
      solve: (game, solved) => {
        input.consumePointer();
        minigamePanel.open(game, solved);
        audio.onPuzzleOpen();
      },
      opened: (kind, at) => {
        audio.onOpen(kind, at);
        noise.emit('door', at);
      },
      // El tren de mantenimiento sale cuando se le pide
      drive: (to) => boardTrain(cabArrival(net, to, runs.run.elapsed)),
      thrown: (kind) => {
        // La palanca maestra suena a algo grande que se mueve, lejos
        const at = player.camera.position;
        audio.onOpen(kind === 'master' ? 'gate' : 'turnstiles', { x: at.x, y: at.y, z: at.z });
      },
      player: () => ({ x: player.position.x, y: feetY(), z: player.position.z }),
      phase: () => runPhase(runs.run.elapsed),
      powered: hasPower,
      motorStarted: (at) => {
        audio.onProp('lever', at);
        audio.onProp('breaker', { x: at.x, y: at.y + 1.5, z: at.z });
        fluorescents.restoreMains();
        switchScreens(true);
        if (powerLights) powerLights.object.visible = false;
        hud.toast(t('toast.motorStarts'), 4);
      },
      schedule: () => {
        const now = runs.run.elapsed;
        const next = station.platforms
          .flatMap((p) => planner.arrivals(runs.run.runSeed, p).filter((a) => a.time >= now))
          .sort((a, b) => a.time - b.time)[0];
        if (!next) return t('schedule.none');
        return t(next.last ? 'schedule.last' : 'schedule.next', {
          line: next.line.toUpperCase(),
          stationTo: stationName(next.legs[0]!.to),
          seconds: Math.max(1, Math.round(next.time - now)),
        });
      },
      finish: () => beginEnding(),
    });
    trains = createStationTrains(
      current,
      {
        runs,
        planner,
        headlight,
        board: boardTrain,
        stock: (a) => stockFor(net, a),
        lastTrain: (at) => {
          audio.onProp('train-horn', at);
          hud.toast(t('toast.lastTrain'), 5);
        },
        player: () => ({ x: player.position.x, y: feetY(), z: player.position.z }),
      },
      typeof arrival === 'object' ? arrival.platform : undefined,
      typeof arrival === 'object' ? arrival.stock : undefined,
    );
    const physics = current.physics;
    props = createPropInteractions(current, {
      hud,
      sound: (name, at) => audio.onProp(name, at),
      loop: (kind, at) => audio.propLoop(kind, at),
      sit: (eyes, yaw) => player.sit(eyes, yaw),
      read: readStationPaper,
      seated: () => player.sitting,
      drink: () => {
        player.consume('drink');
        needs.bladder = true;
        hud.toast(t('toast.energized'), 3.5);
      },
      eat: () => {
        player.consume('food');
        needs.bowel = true;
        hud.toast(t('toast.sated'), 3.5);
      },
      powered: hasPower,
      hasTicket: () => runs.run.solved.includes(TICKET_FLAG),
      takeTicket,
      needs,
      seed: subSeed(runs.run.runSeed, `props:${id}`),
      lockOf: (prop) => interactions?.lockOf(prop),
      openMap: () => {
        inventoryPanel.close();
        journalPanel.openMap(diaryPages(), diaryMap);
      },
      player: () => ({ x: player.position.x, y: feetY(), z: player.position.z }),
      elapsed: () => runs.run.elapsed,
      stationName: stationName(station.id),
    });
    interaction.set(
      [
        ...interactions.items,
        ...trains.items,
        ...props.items,
        ...hideItems(current),
        ...loadTvs(current, id),
        ...loadRadio(current, id),
        ...loadExhibit(current),
      ],
      (c) => physics.isDoor(c),
    );
    runs.level = station.level; // la profundidad sube la tensión de partida (GDD)
    fluorescents.setFixtures(
      current.geometry.fixtures,
      STYLES[station.style].light,
      kit.get(`${lampFor(station.style)}_glow`)?.[0]?.geometry,
    );
    // Anomalías de mundo: se sortean al entrar (con la fase de ese momento) y no cambian mientras se está dentro
    // Volver a una estación por la que ya se ha pasado en esta run: lo que faltaba, ya está
    const visited = `visited:${id}`;
    const revisit = runs.run.solved.includes(visited);
    if (!revisit) runs.run.solved.push(visited);
    worldAnomalies = createWorldAnomalies({
      revisit,
      R: RAPIER,
      world,
      parent: current.root,
      anomalies: planWorldAnomalies(
        runs.run.runSeed,
        station.id,
        runPhase(runs.run.elapsed),
        current.geometry.spots,
      ),
    });
    for (const z of worldAnomalies.blackouts)
      fluorescents.pinDead(
        (x, zz, y) =>
          x >= z.minX && x <= z.maxX && zz >= z.minZ && zz <= z.maxZ && Math.abs(y - z.y - 3) < 4,
      );
    if (!hasPower()) cutStationPower(current);
    // Para que se busque: en su estación suena aunque no se esté cerca del aparato
    if (hosts && programmePending(level))
      notices.push({ left: 7, text: t(`programme.heard.${PROGRAMMES[level].medium}`) });

    lastBlackout = 0;
    const g = current.geometry;
    let at = arrival === 'landing' && g.landing ? g.landing : g.spawn;
    // En el banco se mira hacia la sala
    let yaw = arrival === 'start' && g.wakeBench ? yawFacing(g.wakeBench.nx, g.wakeBench.nz) : 0;
    if (typeof arrival === 'object') {
      const stop = g.trainStops.find((s) => s.platform === arrival.platform);
      if (stop) {
        const sp = platformSpawn(stop);
        at = sp.position;
        yaw = sp.yaw;
      }
    }
    player.teleport(new THREE.Vector3(at.x, at.y, at.z), yaw);
    world.step(); // el collider del jugador adopta su nueva posición antes del siguiente update()
    stationView.select(net, id);
    if (discoverStation(runs.save, id)) writeSave(runs.save); // el mapa persiste entre runs
  }

  /** Los escondites de la estación (menos la taquilla del candado, que tiene su puzle). */
  function hideItems(built: BuiltStation): Interactable[] {
    const { hideSpots, standing, cache } = built.geometry;
    return hideSpots
      .filter(
        (s) => !cache || Math.hypot(s.x - cache.x, s.z - cache.z) > 0.5 || s.kind !== 'locker',
      )
      .map((spot, k) => {
        const pose = hidePose(spot);
        const front = standingNear(pose.front, standing, pose.eyes);
        return {
          id: `hide:${k}`,
          position: new THREE.Vector3(pose.aim.x, pose.aim.y, pose.aim.z),
          prompt: () => t(`prompt.hide.${spot.kind}`),
          state: () => 'ready' as const,
          enabled: () =>
            !player.sitting &&
            canReach(spot, { x: player.position.x, y: feetY(), z: player.position.z }),
          ambient: true,
          yields: true,
          tolerance: 1,
          use: () => {
            hideout = { kind: spot.kind, front };
            player.hide(new THREE.Vector3(pose.eyes.x, pose.eyes.y, pose.eyes.z), pose.yaw);
            audio.onProp(spot.kind === 'locker' ? 'metal-door' : 'coat-rustle', pose.aim);
            hud.toast(t(flashlight.on ? 'toast.hiddenLit' : 'toast.hidden'), 4);
          },
        };
      });
  }

  /** Algo suena donde va a salir y la linterna titubea (`SHADOW.omen`). */
  function omen(): void {
    const at = stalker.omenAt;
    if (!at) return;
    const spot = { x: at.x, y: (at.y ?? 0) + 0.2, z: at.z };
    const steps: [number, SoundName][][] = [
      [
        [0, 'footstep-concrete'],
        [0.55, 'footstep-concrete'],
        [1.1, 'footstep-concrete'],
        [3.5, 'footstep-concrete'],
      ],
      [
        [0, 'knock'],
        [0.4, 'knock'],
        [3.2, 'knock'],
      ],
      [
        [0, 'creak'],
        [2.8, 'coat-rustle'],
      ],
    ];
    omens = steps[omenCount++ % steps.length]!.map(([left, sound]) => ({ left, sound, at: spot }));
    if (settings.access.shadowStatic > 0) flashlight.stutter(0.35);
    // La primera vez se apunta en el diario qué se puede hacer
    const fresh = addRefToJournal(
      runs.save,
      'hint:omen',
      { key: 'journal.omen' },
      runs.run.runNumber,
      'hint',
    );
    if (fresh) {
      writeSave(runs.save);
      notices.push({ left: 3, text: t('toast.omen') });
    }
  }

  /** Lo que se sabe ya, delante de todo lo leído. */
  const diaryPages = () => [...knownPages(runs.save), ...journalPages(runs.save)];

  /** El diario abierto por el mapa (la tecla del diario o un plano de pared). */
  const diaryMap = () => ({
    view: mapView(net, runs.save),
    seed: net.worldSeed,
    here: current ? current.station.id : null,
  });

  /** Apunta una conexión recorrida en el mapa del diario (y guarda si es nueva). */
  function markTravelled(edge: { from: string; to: string; line?: string }): void {
    if (travelLink(runs.save, edge)) writeSave(runs.save);
  }

  /** Enciende las teles de la estación y devuelve lo que se puede hacer con ellas. */
  function loadTvs(built: BuiltStation, id: string): Interactable[] {
    const sets = built.geometry.tvs;
    if (sets.length === 0) return [];
    const sim = new TvSim(
      sets,
      built.station.level,
      new Random(subSeed(runs.run.runSeed, `tvs:${id}`)),
      playerName(net.worldSeed),
    );
    tvSim = sim;
    tvScreens = createTvScreens(sets);
    built.root.add(tvScreens.object);
    return sets
      .flatMap((set) => set.units)
      .map((unit, i) => {
        const at = screenAt(unit);
        return {
          id: `tv:${i}`,
          position: new THREE.Vector3(at.x, at.y, at.z),
          prompt: () => t('prompt.tvOff'),
          state: () => 'ready' as const,
          enabled: () => sim.units[i]!.show.kind !== 'off',
          ambient: true,
          tolerance: 0.3,
          use: () => {
            sim.switchOff(i);
            audio.onProp('tv-switch', at);
          },
        };
      });
  }

  /** Las teles cambian de imagen, y la estática se oye desde el montón más cercano. */
  function tvFrame(dt: number): void {
    if (!tvSim || !tvScreens || !current) return;
    const eye = player.camera.position;
    player.camera.getWorldDirection(look);
    const events = tvSim.update(dt, {
      x: eye.x,
      y: eye.y,
      z: eye.z,
      lookX: look.x,
      lookZ: look.z,
      power: hasPower(),
    });
    for (const e of events) {
      if (Math.hypot(e.at.x - eye.x, e.at.z - eye.z) > 22) continue;
      audio.onProp(
        e.kind === 'flash' ? 'tv-flash' : e.kind === 'on' ? 'tv-switch' : 'tv-chorus',
        e.at,
      );
      if (e.kind === 'chorus') jolt = Math.max(jolt, 0.35);
    }
    tvScreens.update(dt, tvSim.units);

    let near: { set: number; at: { x: number; y: number; z: number } } | null = null;
    let best = 14;
    for (const u of tvSim.units) {
      if (u.show.kind === 'off' || Math.abs(u.at.y - eye.y) > 3) continue;
      const d = Math.hypot(u.at.x - eye.x, u.at.z - eye.z);
      if (d < best) {
        best = d;
        near = u;
      }
    }
    if (tvLoop && tvLoop.set !== near?.set) {
      tvLoop.stop();
      tvLoop = null;
    }
    if (near && !tvLoop) {
      const handle = audio.propLoop('tv', near.at);
      if (handle) tvLoop = { set: near.set, stop: (fade) => handle.stop(fade) };
    }
  }

  /** La radio de la estación, si la hay: se apaga y se enciende. */
  /** El cartel, la foto o el cuadro de la pared: se examina de cerca y queda en el diario. */
  function loadExhibit(built: BuiltStation): Interactable[] {
    const site = built.geometry.exhibit;
    if (!site) return [];
    const view = createExhibitView(site, playerName(net.worldSeed));
    exhibitView = view;
    built.root.add(view.object);
    const { entry } = site;
    const what = {
      poster: 'prompt.examinePoster',
      photo: 'prompt.examinePhoto',
      painting: 'prompt.examinePainting',
    } as const;
    return [
      {
        id: 'exhibit',
        position: view.object.position.clone(),
        prompt: () => t(what[entry.shape]),
        state: () => 'ready' as const,
        tolerance: 0.35,
        use: () => readLore(entry, { art: view.art(), back: entry.back }),
      },
    ];
  }

  function loadRadio(built: BuiltStation, id: string): Interactable[] {
    const site = built.geometry.radio;
    if (!site) return [];
    const sim = new RadioSim(
      built.station.level,
      new Random(subSeed(runs.run.runSeed, `radio:${id}`)),
    );
    radioSim = sim;
    const at = site.speaker;
    return [
      {
        id: 'radio',
        position: new THREE.Vector3(at.x, at.y, at.z),
        prompt: () => t(sim.on ? 'prompt.radioOff' : 'prompt.radioOn'),
        state: () => 'ready' as const,
        ambient: true,
        tolerance: 0.3,
        use: () => {
          sim.toggle();
          if (!sim.on) pa.stopRadio();
          audio.onProp('radio-tune', at);
        },
      },
    ];
  }

  /** Estática mientras está encendida y, con el jugador cerca, sus emisiones subtituladas. */
  function radioFrame(dt: number): void {
    const site = current?.geometry.radio;
    if (!radioSim || !site || !current) return;
    const at = site.speaker;
    const eye = player.camera.position;
    const distance = Math.abs(at.y - eye.y) > 3 ? Infinity : Math.hypot(at.x - eye.x, at.z - eye.z);
    const out = radioSim.update(dt, distance);
    const level = current.station.level as ProgrammeLevel;
    // Mientras quede su programa por oír, no suelta las emisiones cortas
    const airing = PROGRAMMES[level].medium === 'radio' && programmePending(level);
    if (out === 'on') audio.onProp('radio-tune', at);
    else if (out && !airing) {
      const lang = getLang();
      const lines = broadcastLines(out, spokenName(lang, playerName(net.worldSeed)), lang);
      const text = lines.join(' ');
      const a: Announcement = {
        kind: 'service',
        style: current.station.style,
        lang,
        parts: lines.map((line) => ({ lang, text: line })),
        key: out.id,
        local: text,
        translation: '',
        lie: false,
      };
      void pa.play(a, runPhase(runs.run.elapsed), at, true).then((seconds) => {
        if (seconds && radioSim?.on) hud.announce(text, '', seconds + 1, t('hud.radio'));
      });
    }
    const audible = radioSim.on && distance < 16;
    if (audible && !radioLoop) radioLoop = audio.propLoop('radio', at);
    else if (!audible && radioLoop) {
      radioLoop.stop();
      radioLoop = null;
    }
  }

  // --- Programas largos (`gen/programmes.ts`): se oyen quedándose cerca y dejan algo útil ---
  /** ¿Queda por oír en esta run el programa de ese nivel? Los que no cambian, una vez y ya. */
  function programmePending(level: ProgrammeLevel): boolean {
    if (programmes.heard(level)) return false;
    return (
      PROGRAMMES[level].repeats || !runs.save.journal.some((e) => e.id === `lore:programa-${level}`)
    );
  }

  /** El aparato que puede dar el programa de aquí: dónde suena y, si es la tele, qué montón. */
  function programmeDevice(
    level: ProgrammeLevel,
    range: number,
  ): { at: { x: number; y: number; z: number }; set: number } | null {
    if (!current) return null;
    const eye = player.camera.position;
    const near = (p: { x: number; y: number; z: number }): number =>
      Math.abs(p.y - eye.y) > 3 ? Infinity : Math.hypot(p.x - eye.x, p.z - eye.z);
    if (PROGRAMMES[level].medium === 'radio') {
      const site = current.geometry.radio;
      return site && radioSim?.on && near(site.speaker) <= range
        ? { at: site.speaker, set: 0 }
        : null;
    }
    let found: { at: { x: number; y: number; z: number }; set: number } | null = null;
    let best = range;
    for (const u of tvSim?.units ?? []) {
      // Apagada no sirve; sin corriente, las de arriba tampoco
      if (u.show.kind === 'off' || near(u.at) > best) continue;
      best = near(u.at);
      found = { at: u.at, set: u.set };
    }
    return found;
  }

  /** Lo que se averigua al oír entero un programa: se anota en el diario (y en el mapa). */
  function programmeReward(level: ProgrammeLevel): void {
    let ref: MsgRef = { key: `programme.${level}.note` };
    if (level === 1) {
      const key = planLockerKey(net, runs.run.runSeed);
      if (!key) return;
      ref = {
        key: 'programme.1.note',
        params: {
          number: key.number,
          stationKey: stationName(key.at.station),
          stationLocker: stationName(key.station),
        },
      };
    } else if (level === 3) {
      const dark = stationsOfLevel(net, 3)
        .filter((s) => isDark(s.id) && !runs.run.solved.includes(motorFlag(s.id)))
        .slice(0, 3);
      const count = (['none', 'one', 'two', 'three'] as const)[dark.length]!;
      const params = Object.fromEntries(
        dark.map((s, i) => [`station${'ABC'[i]}`, s.name] as const),
      );
      ref = { key: `programme.3.note.${count}`, params };
    } else {
      for (const s of stationsOfLevel(net, level)) discoverStation(runs.save, s.id);
      const room = planControlRooms(net).find((r) => r.level === 5);
      if (level === 5 && room)
        ref = { key: 'programme.5.note', params: { stationControl: stationName(room.station) } };
    }
    // La de una run anterior ya no vale: se sustituye
    const id = `programme:${level}`;
    runs.save.journal = runs.save.journal.filter((e) => e.id !== `lore:${id}`);
    addRefToJournal(runs.save, id, ref, runs.run.runNumber, 'hint');
  }

  /** Se ha oído entero: la grabación y lo que se saca de ella, al diario. */
  function programmeHeard(level: ProgrammeLevel): void {
    const tape = getLore(`programa-${level}`)!;
    addToJournal(
      runs.save,
      { id: tape.id, title: tape.title, text: withName(tape.text, playerName(net.worldSeed)) },
      runs.run.runNumber,
    );
    programmeReward(level);
    writeSave(runs.save);
    hud.toast(t('programme.noted', { title: t(`programme.${level}.title` as TextKey) }), 6);
    audio.onProp('paper', player.camera.position);
  }

  /** Una línea tras otra mientras se siga cerca; la tele enseña lo que toca. */
  function programmeFrame(dt: number): void {
    const level = (current?.station.level ?? 1) as ProgrammeLevel;
    const pending = current !== null && !ended && !dying && programmePending(level);
    const device = pending
      ? programmeDevice(level, programmes.active ? PROGRAMME.keep : PROGRAMME.start)
      : null;
    const lang = getLang();
    const lines = programmeLines(level, spokenName(lang, playerName(net.worldSeed)), lang);
    const step = programmes.update(dt, pending ? level : null, device !== null, lines.length);
    if (step?.kind === 'cut') {
      pa.stopRadio();
      hud.silence();
    } else if (step?.kind === 'done') programmeHeard(level);
    else if (step?.kind === 'line' && device && current) {
      const text = lines[step.index]!;
      const a: Announcement = {
        kind: 'service',
        style: current.station.style,
        lang,
        parts: [{ lang, text }],
        key: `programme.${level}`,
        local: text,
        translation: '',
        lie: false,
      };
      const medium = t(PROGRAMMES[level].medium === 'tv' ? 'hud.tv' : 'hud.radio');
      const label = `${medium} · ${t(`programme.${level}.name` as TextKey)}`;
      const next = lines[step.index + 1];
      if (next) pa.preload(lang, next);
      void pa.play(a, runPhase(runs.run.elapsed), device.at, true).then((seconds) => {
        if (!seconds || programmes.current(level) !== step.index) return;
        programmes.hold(seconds);
        hud.announce(text, '', seconds + 0.6, label);
      });
    }

    // En la tele, la imagen de la línea en curso (antes de la primera, su rótulo de entrada)
    const cues = PROGRAMMES[level].cues;
    if (!tvSim) return;
    if (!cues || !device || !programmes.active) return tvSim.air(null);
    const cue = cues[programmes.current(level) ?? 0]!;
    const show: TvShow =
      typeof cue === 'number'
        ? {
            kind: 'text',
            lines: tList(`programme.${level}.cards` as ListKey)[cue]!.split('|'),
          }
        : cue === 'static'
          ? { kind: 'static' }
          : { kind: 'picture', name: cue };
    tvSim.air({ set: device.set, show });
  }

  /** Descarga la estación actual (si hay) con sus objetos y trenes. */
  function unloadStation(): void {
    switchScreens(true); // las mallas se liberan con su material de siempre
    player.boost = null; // lo comido y lo bebido solo dura en la estación en la que se toma
    notices = [];
    programmes.interrupt();
    if (powerLights) {
      powerLights.object.removeFromParent();
      powerLights.dispose();
      powerLights = null;
    }
    minigamePanel.close();
    // La megafonía y la radio se quedan donde estaban, con su subtítulo
    pa.stop();
    hud.silence();
    paUntil = 0;
    tvLoop?.stop(0.05);
    tvLoop = null;
    tvScreens?.dispose();
    tvScreens = null;
    exhibitView?.dispose();
    exhibitView = null;
    tvSim = null;
    radioLoop?.stop(0.05);
    radioLoop = null;
    radioSim = null;
    stalker.reset();
    offering = null;
    hideout = null;
    omens = [];
    shadowFigure.reset();
    flares.clear();
    if (!current) return;
    props?.dispose();
    props = null;
    interactions?.dispose();
    trains?.dispose();
    signs?.dispose();
    signs = null;
    landmarks?.dispose();
    landmarks = null;
    critterMeshes?.dispose();
    critterMeshes = null;
    critters = null;
    worldAnomalies?.dispose();
    worldAnomalies = null;
    audioEngine.setSpace(null);
    scene.remove(current.root);
    current.dispose(world);
    current = null;
    interactions = null;
    trains = null;
  }

  const stationName = (id: string): string => net.stations.find((s) => s.id === id)?.name ?? '?';
  /** Lo que enseña el panel de destino en el tramo actual: la parada real, otra falsa o nada legible. */
  const signFor = (trip: Trip): SignContent => {
    const leg = trip.currentLeg;
    const shown = leg.sign === 'fake' ? leg.fake : leg.to;
    const head = trip.arrival.express
      ? t('train.express', { level: trip.arrival.express })
      : (leg.line ?? trip.arrival.line).toUpperCase();
    return {
      mode: leg.sign,
      text: `${head}\n${stationName(shown).toUpperCase()}`,
    };
  };

  /** Lo que alguien se dejó en el vagón en el que se viaja, si hay algo. */
  let carFind: CarFind | null = null;

  /** Pilotos y pantallas del mobiliario: se apagan sin corriente. */
  const LIT_PARTS = ['kit:glow', 'kit:screen'];
  const unlit = createPsxMaterial({ color: 0x171c1f });
  let dimmed: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = [];
  function switchScreens(on: boolean): void {
    if (on) {
      for (const d of dimmed) d.mesh.material = d.material;
      dimmed = [];
      return;
    }
    for (const child of current?.root.children ?? []) {
      if (!(child instanceof THREE.Mesh) || !LIT_PARTS.includes(child.name)) continue;
      dimmed.push({ mesh: child, material: child.material });
      child.material = unlit;
    }
  }

  /** La estación se queda sin corriente: casi a oscuras y con las balizas de emergencia. */
  function cutStationPower(built: BuiltStation): void {
    const g = built.geometry;
    fluorescents.cutMains(POWER.lit);
    switchScreens(false);
    powerLights = createPowerLights(g, [
      ...g.trainStops.map((s) => platformSpawn(s).position),
      ...(g.landing ? [g.landing] : []),
      g.spawn,
    ]);
    built.root.add(powerLights.object);
    const fresh = addRefToJournal(
      runs.save,
      'hint:power',
      { key: 'journal.power' },
      runs.run.runNumber,
      'hint',
    );
    if (fresh) writeSave(runs.save);
    notices.push({ left: 2.5, text: t('toast.powerBeacons') });
  }

  /** El billete de la run: en él se lee por primera vez cómo se llama quien juega. */
  function takeTicket(): void {
    runs.run.solved.push(TICKET_FLAG);
    const name = playerName(net.worldSeed);
    const ref = { key: 'journal.ticket', params: { name } };
    readLore(
      {
        id: 'ticket:name',
        kind: 'object',
        level: 1,
        style: 'thing',
        group: 'things',
        title: resolve(ref, '.title'),
        text: resolve(ref, '.text'),
        shape: 'ticket',
      },
      {
        front: [...tList('examine.ticketNamedFront', { name: name.toUpperCase() })],
        back: [...tList('examine.ticketBack')],
      },
      ref,
    );
  }

  /** Leer una nota u objeto, esté donde esté. */
  function readLore(found: LoreEntry, card?: CardBack, ref?: MsgRef): void {
    const name = playerName(net.worldSeed);
    const lore = { ...found, text: withName(found.text, name) };
    const fresh = addToJournal(runs.save, lore, runs.run.runNumber, 'note', ref);
    if (fresh) writeSave(runs.save); // las notas leídas persisten entre runs
    // Los objetos se cogen en la mano y se giran; las notas se leen
    const doc = { title: lore.title, body: lore.text, style: lore.style };
    if (!lore.shape) return journalPanel.read(doc, fresh);
    examine.open({ shape: lore.shape, ...card }, psx.aspect);
    journalPanel.examine(doc, fresh);
  }

  /** Un tablón, o el periódico o el registro de un mostrador de la estación en la que se está. */
  function readStationPaper(kind: 'board' | 'papers' | 'clipping' | 'ledger', board: number): void {
    if (!current) return;
    const { id, level } = current.station;
    if (kind !== 'board') {
      const series = { papers: 'periodico', clipping: 'recorte', ledger: 'registro' }[kind];
      const paper = getLore(`${series}-${level}`);
      if (paper) readLore(paper);
      return;
    }
    const ordinal = stationsOfLevel(net, level).findIndex((s) => s.id === id);
    const name = playerName(net.worldSeed);
    let fresh = false;
    const docs = planBoard(net.worldSeed, level, ordinal, board).map((note) => {
      const found = getLore(note)!;
      const lore = { id: note, title: found.title, text: withName(found.text, name) };
      fresh = addToJournal(runs.save, lore, runs.run.runNumber, 'note') || fresh;
      return { title: lore.title, body: lore.text, style: found.style };
    });
    if (fresh) writeSave(runs.save);
    journalPanel.readSeries(docs, fresh);
  }

  /** El jugador sube al tren: se descarga la estación, se para el reloj y empieza el viaje. */
  function boardTrain(arrival: TrainArrival, carIndex = 0): void {
    unloadStation();
    runs.pause('train'); // el viaje (20–60 s por tramo) no cuenta para el tiempo de la run
    // Cada tramo se mueve a su manera: unos finos y otros a trompicones
    const ride = `ride:${arrival.platform}:${arrival.index}`;
    const rides = [...arrival.legs.keys()].map((leg) =>
      rideFor(subSeed(runs.run.runSeed, `${ride}:${leg}`)),
    );
    trip = new Trip(arrival, (leg) => rides[leg]!);
    const boardedAt = net.stations.find((st) => st.id === arrival.station);
    carStock = stockFor(net, arrival);
    carStyle = ROLLING_STOCK[carStock].chime;
    car = buildTrainCar(RAPIER, world, {
      long: arrival.long,
      cars: arrival.cars,
      index: Math.min(carIndex, arrival.cars - 1),
      seed: arrival.index + 1,
      style: boardedAt?.style,
      stock: carStock,
      level: boardedAt?.level,
      origin: stopView(arrival.station),
      passLight,
      onPass: (at) => audio.onProp('pass-by', at),
    });
    scene.add(car.root);
    car.setSign(signFor(trip));
    car.setDoorsOpen(false);
    fluorescents.setFixtures(car.geometry.fixtures, arrival.redLight ? 0xff3020 : undefined);
    const find = planWagon(runs.run.runSeed, arrival, boardedAt?.level ?? 1);
    carFind =
      find &&
      createCarFind(find, car.geometry, {
        run: runs.run,
        save: runs.save,
        hud,
        read: readLore,
      });
    if (carFind) car.root.add(carFind.object);
    const doors: Interactable[] = car.geometry.doors.map((d, k) => ({
      id: `exit:${k}`,
      position: new THREE.Vector3(d.point.x, d.point.y, d.point.z),
      enabled: () => trip?.doorsOpen === true,
      prompt: () => t('prompt.leaveTrain'),
      state: () => 'ready',
      use: () => {
        if (trip?.stopStation) leaveTrain(trip.stopStation);
      },
    }));
    const seats: Interactable[] = car.geometry.seats.map((s, k) => {
      const at = new THREE.Vector3(s.point.x, s.point.y, s.point.z);
      return {
        id: `seat:${k}`,
        position: at,
        enabled: () => !player.sitting && !(carFind?.seat === k && carFind.occupied()),
        prompt: () => 'Sentarse',
        state: () => 'ready' as const,
        ambient: true,
        use: () => {
          audio.onProp('sit-down', at);
          player.sit(new THREE.Vector3(s.eyes.x, s.eyes.y, s.eyes.z), s.yaw);
        },
      };
    });
    // Rastros de pasajeros que no están: aparecen cuando lo dice `carShow`
    const tripSeed = subSeed(runs.run.runSeed, `car:${arrival.station}:${arrival.index}`);
    carHaunts = createCarHaunts(car.geometry, tripSeed, {
      name: playerName(net.worldSeed),
      toast: (text) => hud.toast(text, 4),
      sound: (name, at) => audio.onProp(name, at),
      sees: seesInCar,
      eyes: () => {
        const at = player.camera.getWorldPosition(new THREE.Vector3());
        return { at, forward: player.camera.getWorldDirection(new THREE.Vector3()) };
      },
    });
    car.root.add(carHaunts.object);
    interaction.set([...doors, ...seats, ...(carFind ? [carFind.item] : []), ...carHaunts.items]);
    carShow = createCarShow(
      {
        lights: {
          killFraction: (f) => {
            fluorescents.killFraction(f);
            car?.setFarLight(0.1);
          },
          restoreAll: () => {
            fluorescents.restoreAll();
            car?.setFarLight(1);
          },
        },
        relight: () => (lastBlackout = -1),
        announce: announceCar,
        knock: (at) => audio.onProp('knock', at),
        haunt: (kind) => carHaunts?.trigger(kind),
      },
      car.geometry,
      tripSeed,
    );
    startCarLeg();
    const sp = car.geometry.spawn;
    player.teleport(new THREE.Vector3(sp.x, sp.y, sp.z), car.geometry.spawnYaw);
    world.step();
    hud.toast(
      arrival.last
        ? t('toast.trainLast')
        : arrival.express
          ? t('toast.trainExpress', { level: arrival.express })
          : t('toast.trainStarts'),
      3,
    );
  }

  /** Lo que se ve por las ventanas de una estación: su nombre y su estilo. */
  function stopView(id: string): OutsideStop {
    const station = net.stations.find((st) => st.id === id);
    return { name: station?.name ?? '?', style: station?.style ?? 'us' };
  }

  /** Los sucesos del tramo que empieza y la estación a la que lleva. */
  function startCarLeg(): void {
    if (!trip) return;
    // La que se ve al llegar es la de verdad, diga lo que diga el panel
    const { to, seconds: total } = trip.currentLeg;
    car?.arriveAt(stopView(to), legDistance(total, trip.ride));
    const seconds = total - trip.ride.brake;
    carShow?.startLeg(trip.leg, seconds, runPhase(runs.run.elapsed));
  }

  /** Megafonía de dentro del tren: suena del techo, en el idioma de la línea. */
  function announceCar(kind: CarAnnounceKind): void {
    if (!trip || pa.busy) return;
    const leg = trip.currentLeg;
    // La parada que anuncia es la que enseña el panel: si el panel está roto, no la dice
    if (kind === 'next' && leg.sign === 'broken') return;
    const station = net.stations.find((st) => st.id === trip?.arrival.station);
    const phase = runPhase(runs.run.elapsed);
    const a = composeCarAnnouncement(
      {
        style: station?.style ?? 'us',
        phase,
        next: stationName(leg.sign === 'fake' ? leg.fake : leg.to),
        kind,
      },
      announceRng,
    );
    void speak(a, phase, fluorescents.nearest(player.camera.position)?.position ?? null);
  }

  /** Avanza el viaje `dt` segundos y reacciona a los sucesos (parada, arranque, fin de línea). */
  function advanceTrip(dt: number): void {
    if (!trip || !car) return;
    const ev = trip.update(dt);
    if (ev === 'stopped') {
      // El tramo recorrido de la línea queda dibujado en el mapa (también si no se baja aquí)
      const legs = trip.arrival.legs;
      const from = trip.leg === 0 ? trip.arrival.station : (legs[trip.leg - 1]?.to ?? '');
      if (trip.arrival.express) {
        if (travelExpress(runs.save, from, trip.currentLeg.to)) writeSave(runs.save);
      } else {
        const line = trip.currentLeg.line ?? trip.arrival.line;
        for (const edge of lineEdgesBetween(net, line, from, trip.currentLeg.to))
          markTravelled(edge);
      }
      car.setDoorsOpen(true);
      hud.toast(t('toast.trainStops'), 4);
    } else if (ev === 'departed') {
      car.setDoorsOpen(false);
      car.setSign(signFor(trip));
      const other = trip.arrival.express ? undefined : trip.currentLeg.line;
      hud.toast(
        other ? t('toast.trainSwitched', { line: other.toUpperCase() }) : t('toast.doorsClose'),
        other ? 5 : 3,
      );
      startCarLeg();
    } else if (ev === 'terminus') {
      hud.toast(t('toast.terminus'), 3);
      leaveTrain(trip.currentLeg.to);
    }
  }

  /** Quita el vagón y el viaje. */
  /** ¿Entra `at` en lo que ve el jugador dentro del vagón? (un cono algo más ancho que el ojo) */
  function seesInCar(at: { x: number; y: number; z: number }): boolean {
    const to = new THREE.Vector3(at.x, at.y, at.z).sub(
      player.camera.getWorldPosition(new THREE.Vector3()),
    );
    return to.normalize().dot(player.camera.getWorldDirection(new THREE.Vector3())) > 0.6;
  }

  function disposeCar(): void {
    carShow?.clear();
    carShow = null;
    carHaunts?.dispose();
    carHaunts = null;
    carFind?.dispose();
    carFind = null;
    if (car) {
      scene.remove(car.root);
      car.dispose(world);
    }
    car = null;
    trip = null;
  }

  /** El jugador baja en `station`: aparece en su andén y el reloj vuelve a correr. */
  function leaveTrain(station: string): void {
    const line = trip?.currentLeg.line ?? trip?.arrival.line;
    disposeCar();
    loadStation(station, { platform: `${station}/${line}`, stock: carStock });
    runs.resume('train');
  }

  /** ¿Se ve desde los ojos del jugador una figura de pie en (x, z)? */
  const eyes = new THREE.Vector3();
  const look = new THREE.Vector3();
  function seesPoint(at: { x: number; y?: number; z: number }): boolean {
    player.camera.getWorldPosition(eyes);
    const d = new THREE.Vector3(at.x, (at.y ?? 0) + 1.4, at.z).sub(eyes);
    const length = d.length();
    if (length < 0.5) return true;
    d.divideScalar(length);
    const ray = new RAPIER.Ray(eyes, d);
    return !world.castRay(ray, length - 0.3, true, undefined, undefined, player.collider);
  }

  /** El tubo o la bombilla más cercanos, para su zumbido. */
  const nearestLamp = (at: THREE.Vector3) => {
    const lamp = fluorescents.nearest(at);
    const tube = !current || lampFor(current.station.style) === 'lamp_tube';
    return lamp ? { ...lamp, tube } : null;
  };

  /** El aparato enchufado más cercano de la planta en la que se está. */
  const nearestMachine = (at: THREE.Vector3) => {
    if (!hasPower()) return null; // sin corriente no zumba nada
    let found: { piece: string; position: { x: number; y: number; z: number } } | null = null;
    let best = 12;
    for (const p of current?.geometry.pieces ?? []) {
      if (!(p.piece in MACHINE_HUM) || Math.abs(p.y - at.y) > 3) continue;
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d < best) {
        best = d;
        found = { piece: p.piece, position: { x: p.x, y: p.y + 1, z: p.z } };
      }
    }
    return found;
  };

  /** Material que pisa el jugador, para que los pasos suenen a lo que hay. */
  const groundTag = (): string | null => {
    const p = player.position;
    if (current) return surfaceTagAt(current.geometry, p.x, feetY(), p.z);
    // En el vagón, la chapa de los umbrales junto a las puertas
    const plate = car?.geometry.trim.some(
      (b) => b.mat === 'plate' && Math.abs(p.x - b.x) < b.sx / 2 && Math.abs(p.z - b.z) < b.sz / 2,
    );
    return plate ? 'plate' : null;
  };

  /** Altura del suelo que pisa el jugador (para saber en qué planta está). */
  const feetY = (): number => player.position.y - PLAYER.height / 2;

  function shadowFrame(dt: number, busy: boolean): ShadowFrame {
    player.camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    const phase = runPhase(runs.run.elapsed);
    return {
      dt,
      player: { x: player.camera.position.x, y: feetY(), z: player.camera.position.z },
      forward: { x: look.x / flat, z: look.z / flat },
      tension: runs.tension,
      active: phase >= (runs.level >= SHADOW.deepLevel ? SHADOW.deepMinPhase : SHADOW.minPhase),
      busy,
      waiting:
        current?.geometry.areaAt(player.camera.position.x, player.camera.position.z, feetY()) ===
          'platform' && !trains?.boarding(),
      // Lo que se llega a distinguir de ella: menos que la niebla
      sight: clamp(ambientAt(runs.run.elapsed, runs.level).fogDistance * 0.7, 5, 14),
      canSee: seesPoint,
      hidden: player.hidden && !flashlight.on && hideout ? { front: hideout.front } : null,
      noisy: programmes.active,
    };
  }

  /** Desde «Deterioro», alguna puerta abierta se cierra cuando no la miras. */
  function driftDoors(dt: number): void {
    if (!interactions || !doorDrift) return;
    player.camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    const closing = doorDrift.update(
      dt,
      runPhase(runs.run.elapsed),
      {
        x: player.position.x,
        y: feetY(),
        z: player.position.z,
        fx: look.x / flat,
        fz: look.z / flat,
      },
      interactions.doors.map((d) => ({
        id: d.id,
        x: d.center.x,
        y: d.center.y ?? 0,
        z: d.center.z,
        open: d.isOpen(),
        blocked: d.blocked(),
      })),
    );
    interactions.doors.find((d) => d.id === closing)?.toggle();
  }

  /** Te ha cogido: caes. El reloj se para mientras tanto y al terminar acaba la run. */
  /** Te haya cogido por donde sea, lo último que ves es a ella: se planta delante. */
  function faceVictim(): void {
    player.camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    for (const d of [1.3, 1.05, 0.8]) {
      const at = {
        x: player.camera.position.x + (look.x / flat) * d,
        y: feetY(),
        z: player.camera.position.z + (look.z / flat) * d,
      };
      if (!seesPoint(at)) continue; // hay una pared: más cerca
      stalker.figure = at;
      return;
    }
  }

  /** Un tren en marcha en la vía: la run acaba igual que si te coge la Sombra. */
  function runOver(): void {
    runs.save.stats.caught++;
    dying = { t: 0, eye: player.camera.position.y, floor: feetY() };
    audio.onShadow('fall');
    journalPanel.close();
    inventoryPanel.close();
    minigamePanel.close();
    runs.pause('death');
  }

  function die(): void {
    runs.save.stats.caught++;
    // Si estaba escondido, te saca: la cámara vuelve a donde estás de pie
    player.leave();
    dying = { t: 0, eye: player.camera.position.y, floor: feetY() };
    faceVictim();
    audio.onShadow('grab');
    journalPanel.close();
    inventoryPanel.close();
    minigamePanel.close();
    runs.pause('death');
  }

  /** Se abre la salida: empieza la cinemática del final (`systems/ending.ts`). */
  function beginEnding(from = 0): void {
    ended = true;
    ending = from;
    pa.stop();
    hud.silence();
    runs.pause('end'); // el juego ha terminado: el reloj ya no importa
    hud.setTarget(null);
  }

  /**
   * Terminada la subida: se cuenta la partida y se borra. La partida nueva se guarda ya, no al
   * volver al título: quien cierre la pestaña durante los créditos tampoco conserva nada.
   */
  function startCredits(): void {
    endingFx = 0;
    document.exitPointerLock();
    const stats = endingStats(runs.save, runs.run.runNumber, runs.run.elapsed, net.stations.length);
    writeSave(newSave(Date.now() >>> 0));
    credits.play(creditCards(stats), restart);
  }

  loadStation(urlStation ?? net.startStation, urlStation ? 'hall' : 'start');
  // Con parámetros de depuración se entra ya de pie
  if (!direct) wake = { t: 0 };
  if (urlEnding !== null) {
    // Muestra del final (solo desarrollo): sin ratón capturado, con el primer clic para que suene
    Object.defineProperty(input, 'locked', { get: () => true });
    const from = Number(urlEnding.split(',')[1] ?? 0) || 0;
    hint.classList.remove('hidden');
    hint.textContent = `[debug] ${getLang()} · clic o tecla para empezar el final`;
    const go = (): void => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
      hint.classList.add('hidden');
      beginEnding(from);
    };
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
  }

  runs.onRunEnd = () => {
    // Fin de run: de vuelta al banco; el inventario normal y la batería se reinician.
    dying = null;
    needs.bladder = needs.bowel = false;
    programmes.reset();
    if (forgetRunHints(runs.save)) writeSave(runs.save);
    summons.reset(new Random(subSeed(runs.run.runSeed, 'summons')));
    disposeCar();
    audio.reset();
    announcer.reset(runs.run.runSeed);
    loadStation(net.startStation, 'start');
    // Lo que se trae de la run anterior, para que se vaya a mirar
    const fresh = newPapers(runs.save, runs.run.runNumber - 1);
    if (fresh > 0)
      notices.push({
        left: 9,
        text: fresh === 1 ? t('board.newOne') : t('board.newMany', { count: fresh }),
      });
    player.camera.remove(flashlight.light, flashlight.light.target);
    flashlight = new Flashlight(player.camera, subSeed(runs.run.runSeed, 'flashlight'));
    journalPanel.close();
    inventoryPanel.close();
    wake = { t: 0 };
    lastRemaining = RUN_DURATION;
    hud.toast(wakeVariant(runs.run.runNumber).line, 10);
  };

  document.addEventListener('pointerlockchange', () => {
    if (input.locked) {
      started = true;
      hint.classList.add('hidden');
      menu.close();
    } else {
      journalPanel.close();
      inventoryPanel.close();
      minigamePanel.close();
      if (!ended) menus.pause();
    }
  });

  // Con parámetros de depuración se entra directo, sin título
  if (sessionStorage.getItem(FRESH)) {
    sessionStorage.removeItem(FRESH);
    hint.classList.add('hidden');
    menus.ready();
  } else if (!direct) {
    hint.classList.add('hidden');
    menus.title();
  }

  /** Una pila del inventario recarga la linterna (GDD: consumible, unos 6 min de luz). */
  function useBattery(): void {
    if (flashlight.battery > 0.95) return hud.toast(t('toast.flashlightFull'));
    if (!removeItems(runs.run, 'battery', 1)) return hud.toast(t('toast.noBatteries'));
    flashlight.recharge(BATTERY_RECHARGE);
    audio.onInteract('loot:battery:use', false);
    hud.toast(t('toast.batteryUsed', { left: countItem(runs.run, 'battery') }));
  }

  /** Enciende una bengala y la deja en el suelo, un paso por delante. */
  function useFlare(): void {
    if (!current) return hud.toast(t('toast.flareNotHere'));
    if (!removeItems(runs.run, 'flare', 1)) return hud.toast(t('toast.noFlares'));
    player.camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    const feet = feetY();
    const from = { x: player.position.x, y: feet + 0.9, z: player.position.z };
    const dir = { x: look.x / flat, y: 0, z: look.z / flat };
    // Hasta un metro por delante, sin atravesar lo que haya
    const wall = world.castRay(
      new RAPIER.Ray(from, dir),
      1.25,
      true,
      undefined,
      undefined,
      player.collider,
    );
    const reach = Math.max(0, (wall ? wall.timeOfImpact : 1.25) - 0.25);
    const x = from.x + dir.x * reach;
    const z = from.z + dir.z * reach;
    // Cae hasta lo primero que haya debajo (al foso, si se tira desde el borde)
    const floor = world.castRay(
      new RAPIER.Ray({ x, y: from.y, z }, { x: 0, y: -1, z: 0 }),
      4,
      true,
      undefined,
      undefined,
      player.collider,
    );
    const at = { x, y: floor ? from.y - floor.timeOfImpact : feet, z };
    flares.drop(at, audio.propLoop('flare', at));
    audio.onProp('spark', at);
    hud.toast(t('toast.flareLit', { left: countItem(runs.run, 'flare') }));
  }

  /** Llavero (persistente) e inventario (de la run), en una línea bajo el HUD. */
  const KEYS = Object.keys(KEY_LABEL) as KeyId[];
  const statusText = (): string => {
    const keys = KEYS.filter((k) => hasKey(runs.save, k)).map((k) => KEY_LABEL[k]);
    const fuses = countItem(runs.run, 'fuse');
    const batteries = countItem(runs.run, 'battery');
    const lights = countItem(runs.run, 'flare');
    return [
      t('status.keyring', { keys: keys.length ? keys.join(', ') : '—' }),
      [
        t('status.inventory', { count: runs.run.inventory.length, total: INVENTORY_SLOTS }),
        ...(fuses ? [t('status.fuses', { count: fuses })] : []),
        ...(batteries ? [t('status.batteries', { count: batteries })] : []),
        ...(lights ? [t('status.flares', { count: lights })] : []),
      ].join(' · '),
      [
        t('status.flashlight', { percent: Math.round(flashlight.battery * 100) }),
        ...(player.boost === 'drink'
          ? [t('status.energized')]
          : player.boost === 'food'
            ? [t('status.sated')]
            : []),
      ].join(' · '),
    ].join('\n');
  };

  /** Lo que, al cambiar, vuelve a enseñar la línea de estado: el porcentaje, solo a saltos. */
  const statusKey = (): string => {
    const charge = [0.5, 0.25, 0.1].filter((k) => flashlight.battery <= k).length;
    const keys = KEYS.filter((k) => hasKey(runs.save, k)).join();
    return `${runs.run.runNumber}|${keys}|${runs.run.inventory.join()}|${player.boost}|${charge}`;
  };

  const inventorySnapshot = (): InventorySnapshot => ({
    slots: runs.run.inventory,
    capacity: INVENTORY_SLOTS,
    keys: KEYS.filter((k) => hasKey(runs.save, k)).map((k) => KEY_LABEL[k]),
    flashlight: flashlight.battery,
  });

  /** Lo que la megafonía puede echarle en cara al jugador en este momento. */
  function playerFacts(): PlayerFact[] {
    const facts: PlayerFact[] = [];
    for (const item of ['battery', 'flare', 'fuse'] as const)
      if (countItem(runs.run, item) > 0) facts.push(item);
    for (const key of KEYS) if (hasKey(runs.save, key)) facts.push(key);
    if (flashlight.battery < 0.25) facts.push('dim');
    if (player.boost === 'drink') facts.push('drink');
    if (runs.run.runNumber >= 4) facts.push('veteran');
    return facts;
  }

  /** Megafonía de la estación actual: la compone, la reproduce desde el tubo más cercano y la subtitula. */
  async function announce(phase: number): Promise<void> {
    if (!current) return;
    const a = composeAnnouncement(
      {
        net,
        station: current.station,
        phase,
        nextTrain: nextTrainAt(planner, runs.run.runSeed, current.station, runs.run.elapsed),
        keyLabels: KEY_LABEL,
        recent: announcer.recent,
        player: {
          facts: playerFacts(),
          lastNote: journalPages(runs.save).at(-1)?.title ?? null,
        },
      },
      announcer.nextRng(),
    );
    announcer.remember(a.key);
    // Los altavoces están en las zonas de paso: desde un cuarto con la puerta cerrada llega apagada
    await speak(
      a,
      phase,
      fluorescents.nearest(player.camera.position, (p) => audioEngine.isPublic(p))?.position ??
        null,
    );
  }

  /** La megafonía llama al jugador por su nombre a una sala de la estación. */
  async function callByName(): Promise<void> {
    if (!current) return;
    const { station, geometry } = current;
    // Ni salas con llave ni la de la persiana: tiene que poderse acudir
    const shut = lockedRoom(station)?.module;
    const rooms = geometry.roomAreas.filter(
      (r) => r.module !== shut && !station.modules[r.module]?.rooms?.length,
    );
    const room = summons.pick(rooms, SUMMONS_ROOMS, {
      x: player.position.x,
      y: feetY(),
      z: player.position.z,
    });
    if (!room) return;
    summons.call(station.id, room);
    offering = leaveInRoom(room);
    const phase = runPhase(runs.run.elapsed);
    const a = composeSummons(
      { style: station.style, phase, name: playerName(net.worldSeed), roomType: room.type },
      announcer.nextRng(),
    );
    await speak(
      a,
      phase,
      fluorescents.nearest(player.camera.position, (p) => audioEngine.isPublic(p))?.position ??
        null,
    );
  }

  /**
   * A quien acude le han dejado algo: en el fondo de la sala, para tener que entrar del todo. Que
   * merezca la pena el riesgo de lo que viene después.
   */
  function leaveInRoom(room: CalledRoom): { remove(): void } | null {
    if (!current || !interactions) return null;
    const here = { x: player.position.x, z: player.position.z };
    const spot = current.geometry.standing
      .filter((s) => inRoom(room, { x: s.x, y: s.y ?? 0, z: s.z }, 0.3))
      .sort(
        (a, b) => Math.hypot(b.x - here.x, b.z - here.z) - Math.hypot(a.x - here.x, a.z - here.z),
      )[0];
    if (!spot) return null;
    const id = `summons:${Math.floor(runs.run.elapsed)}`;
    const left = interactions.leave(
      id,
      new THREE.Vector3(spot.x, spot.y ?? 0, spot.z),
      subSeed(runs.run.runSeed, id),
    );
    interaction.add(left.item);
    return left;
  }

  /** Has acudido (o te vas) de la sala a la que te llamaban. */
  function answerSummons(dt: number): void {
    if (!current) return;
    const { station, geometry } = current;
    const at = { x: player.position.x, y: feetY(), z: player.position.z };
    const room = summons.called;
    const event = summons.update(dt, station.id, at);
    // No se ha acudido a tiempo: ya no hay nada esperando
    if (room && !summons.called && event !== 'entered') offering?.remove();
    if (event === 'entered' && room) {
      if (stalker.figure) return summons.awaitExit(station.id, room);
      stalker.hunt(shadowFrame(dt, false), geometry.standing, routeThrough(geometry));
    } else if (event === 'left') {
      const left = geometry.standing.filter((s) =>
        geometry.roomAreas.some((r) => inRoom(r, { x: s.x, y: s.y ?? 0, z: s.z }, 0.2)),
      );
      // La sala de la que se sale: el punto libre más cercano a la puerta que se acaba de cruzar
      const here = left.sort(
        (a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z),
      )[0];
      if (here) stalker.ambush(shadowFrame(dt, false), here);
    }
  }

  /** Por dónde va ella andando de un punto a otro de la estación. */
  const routeThrough =
    (geometry: StationGeometry): Route =>
    (from, to) => {
      const node = (p: { x: number; y?: number; z: number }): number =>
        nearestNode(geometry.nav, { x: p.x, y: p.y ?? 0, z: p.z });
      const path = findPath(geometry.nav, node(from), node(to));
      return path ? path.map((n) => geometry.nav.nodes[n]!) : null;
    };

  /** Reproduce un anuncio desde `speaker` y lo subtitula. */
  async function speak(
    a: Announcement,
    phase: number,
    speaker: THREE.Vector3 | null,
  ): Promise<void> {
    paUntil = performance.now() + 60_000; // hasta saber cuánto dura, no se solapan
    const seconds = await pa.play(a, phase, speaker);
    if (!seconds) return; // se ha cambiado de sitio antes de que sonara
    hud.announce(a.local, a.translation, seconds + 1.5);
    paUntil = performance.now() + (seconds + 2) * 1000;
  }

  let last = performance.now();

  const frame = (now: number): void => {
    // Nunca negativo: la marca de `requestAnimationFrame` puede ser anterior a `last` tras una carga
    // larga, y con `dt` < 0 la estática (entre otras cosas) crecía en lugar de apagarse
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    menu.update();

    // El reloj se para mientras se viaja en tren: ese tiempo no cuenta (ver RunManager.pause). Al
    // acabarse, `onRunEnd` devuelve al banco dentro de esta misma llamada
    if (input.locked && !ended && !dying) runs.tick(dt);
    if (input.locked && !ended && !dying && !wake) {
      // Los minipuzles, el diario y el inventario no paran el reloj (GDD): lo que se tarda en
      // ellos es tiempo que corre. Pero no se camina ni se mira alrededor con ellos abiertos.
      const overlay = journalPanel.isOpen || inventoryPanel.isOpen || minigamePanel.isOpen;
      const pointer = overlay ? input.consumePointer() : { dx: 0, dy: 0 };
      if (examine.active)
        examine.update(
          dt,
          pointer.dx,
          pointer.dy,
          (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0),
          (input.isDown('back') ? 1 : 0) - (input.isDown('forward') ? 1 : 0),
        );
      if (minigamePanel.isOpen) {
        const event = minigamePanel.update(dt, {
          ...pointer,
          left: input.wasPressed('left'),
          right: input.wasPressed('right'),
          up: input.wasPressed('forward'),
          down: input.wasPressed('back'),
          press: input.wasPressed('interact'),
          close:
            input.wasPressed('inventory') ||
            input.wasPressed('crouch') ||
            input.wasPressed('journal'),
        });
        if (event) audio.onPuzzle(event);
      } else {
        // Con F1 abierto, M es «silenciar» (depuración) y no abre el diario.
        if (input.wasPressed('journal') && !debug.visible) {
          inventoryPanel.close();
          journalPanel.toggleDiary(diaryPages(), diaryMap);
        }
        if (input.wasPressed('inventory')) {
          journalPanel.close();
          inventoryPanel.toggle(inventorySnapshot());
        }
        if (journalPanel.isOpen) {
          for (const [action, key] of READER_KEYS)
            if (input.wasPressed(action) && journalPanel.press(key) === 'turn')
              audio.onProp('paper', player.camera.position);
        } else if (inventoryPanel.isOpen) {
          if (input.wasPressed('left')) inventoryPanel.move(-1, INVENTORY_SLOTS);
          if (input.wasPressed('right')) inventoryPanel.move(1, INVENTORY_SLOTS);
          if (input.wasPressed('interact')) {
            const item = runs.run.inventory[inventoryPanel.selected];
            if (item === 'battery') useBattery();
            else if (item === 'flare') {
              inventoryPanel.close();
              useFlare();
            } else if (item) hud.toast(itemInfo(item).description);
          }
          inventoryPanel.update(inventorySnapshot());
        } else {
          // Un pasillo que se repite devuelve al jugador unos metros atrás, sin tocar hacia dónde mira
          const shift = worldAnomalies?.update({ ...player.position, y: feetY() });
          if (shift) {
            player.shiftBy(shift.dx, shift.dz);
            audio.onLoop(worldAnomalies?.loopCounts().reduce((a, b) => a + b, 0) ?? 1);
          }
          player.update(dt);
          noise.steps(dt, player, player.position);
          if (input.wasPressed('interact')) {
            const t = interaction.target;
            const locked = t?.state() === 'locked';
            if (player.hidden) player.stand();
            else if (interaction.use() && t) audio.onInteract(t.id, locked);
          }
        }
      }
      if (input.wasPressed('battery')) useBattery();
      if (input.wasPressed('flare') && !minigamePanel.isOpen) useFlare();
      if (input.wasPressed('flashlight')) {
        const was = flashlight.on;
        flashlight.toggle();
        if (flashlight.on !== was) audio.onFlashlight(flashlight.on);
      }
      interaction.update(dt, player.camera, player.collider);
      props?.update(dt);
      for (const n of notices) if ((n.left -= dt) <= 0) hud.toast(n.text, 5);
      notices = notices.filter((n) => n.left > 0);
      if (trip) {
        advanceTrip(dt);
        carShow?.update(dt); // (null si el viaje acaba de terminar)
        carHaunts?.update(dt);
      } else if (current) {
        if (critters) {
          const at = player.position;
          for (const s of critters.update(dt, { x: at.x, y: feetY(), z: at.z }))
            audio.onProp(s.sound, s.at);
          critterMeshes?.update(dt, critters.critters);
        }
        driftDoors(dt);
        answerSummons(dt);
        programmeFrame(dt);
        tvFrame(dt);
        radioFrame(dt);
        exhibitView?.update();
        const busy = journalPanel.isOpen || inventoryPanel.isOpen || minigamePanel.isOpen;
        const event = stalker.update(shadowFrame(dt, busy), current.geometry.standing);
        for (const o of omens) if ((o.left -= dt) <= 0) audio.onProp(o.sound, o.at);
        omens = omens.filter((o) => o.left > 0);
        if (event === 'omen') omen();
        else if (event === 'sighted' && stalker.figure) {
          // Encontrártela: cuanto más cerca, más golpe y un estallido de estática
          const closeness = closenessOf(
            Math.hypot(
              stalker.figure.x - player.camera.position.x,
              stalker.figure.z - player.camera.position.z,
            ),
          );
          audio.onShadow('sighted', closeness);
          jolt = 0.8 * closeness;
        } else if (event === 'caught') die();
      }
    } else {
      interaction.release(); // sin control del jugador no se apunta a nada
    }
    if (input.locked && input.padPause) document.exitPointerLock(); // abre el menú de pausa
    // El objeto se suelta al cerrar el panel, se cierre como se cierre
    if (examine.active && !journalPanel.isExamining) examine.close();
    psx.overlay = examine.active ? examine : null;
    hud.setHiding(player.hidden && hideout ? hideout.kind : null);
    const target =
      minigamePanel.isOpen || journalPanel.isExamining || player.hidden ? null : interaction.target;
    hud.setTarget(target ? { text: target.prompt(), locked: target.state() === 'locked' } : null);
    hud.setStatus(statusText(), statusKey());
    hud.update(dt);

    const tension = runs.tension;
    // El cierre: en los últimos segundos del reloj la estación se apaga (en el tren el reloj no corre)
    const remaining = RUN_DURATION - runs.run.elapsed;
    const closing = current && !ended ? closingAt(remaining) : null;
    const base = ambientAt(runs.run.elapsed, runs.level);
    const ambient = closing
      ? {
          ...base,
          light: base.light * closing.ambient,
          fogDistance: base.fogDistance * (1 - 0.35 * closing.progress),
        }
      : base;
    if (closing && input.locked && !dying) {
      for (const cue of closingCuesBetween(lastRemaining, remaining))
        audio.onCue(cue.sound, cue.volume);
      const spot = fluorescents.shut(closing.lightsOut, player.camera.position);
      if (spot) audio.onProp('spark', spot);
    }
    lastRemaining = remaining;

    // Megafonía: solo en una estación, con el jugador al mando y sin otro anuncio en marcha
    const paPhase = runPhase(runs.run.elapsed);
    const paQuiet =
      !current ||
      !input.locked ||
      ended ||
      wake !== null ||
      closing !== null ||
      programmes.active || // no se habla encima de un programa
      pa.busy ||
      now < paUntil;
    // Sin llamadas en la Calma: todavía no hay nadie que acuda
    const calling = runPhase(runs.run.elapsed) >= 1;
    if (current && input.locked && !ended && wake === null && summons.due(dt, !paQuiet, calling))
      void callByName();
    else if (announcer.tick(dt, paPhase, paQuiet)) void announce(paPhase);

    // Carteles: se redibujan al cambiar de run o de fase (se degradan a medida que avanza la run)
    const key = `${runs.run.runNumber}:${runPhase(runs.run.elapsed)}`;
    if (signs && key !== signsKey) {
      signsKey = key;
      signs.refresh(runs.run.runSeed, runPhase(runs.run.elapsed));
    }
    // Sin corriente queda muy poca luz: los carteles tampoco se iluminan
    const mains = hasPower() ? 1 : POWER.ambient;
    signs?.setLight(hasPower() ? ambient.light : ambient.light * 0.08); // van enchufados
    landmarks?.setLight(hasPower() ? ambient.light : ambient.light * 0.08);
    worldAnomalies?.setLight(ambient.light * mains);

    // Desde la fase «Deterioro», apagones de zona (se arreglan rearmando el cuadro eléctrico)
    const phase = runPhase(runs.run.elapsed);
    const powered =
      current !== null &&
      (runs.run.solved.includes(`power:${current.station.id}`) ||
        runs.run.solved.includes(lightFlag(current.station.level)));
    const blackout = powered ? 0 : phase >= 3 ? 0.5 : phase === 2 ? 0.3 : 0;
    if (blackout !== lastBlackout) {
      lastBlackout = blackout;
      fluorescents.restoreAll();
      if (blackout > 0) fluorescents.killFraction(blackout);
    }

    world.timestep = dt || 1 / 60;
    world.step();
    player.postPhysics();
    // En pausa el horario no avanza (lo marca el reloj de la run), así que el tren del que se acaba
    // de bajar tampoco debe irse solo ni las barreras del paso a nivel seguir moviéndose
    trains?.update(input.locked && !ended ? dt : 0);
    landmarks?.update(
      input.locked ? dt : 0,
      { x: player.position.x, y: feetY(), z: player.position.z },
      (name, at, volume) => audio.onProp(name, at, volume),
    );
    if (input.locked && !ended && !dying && trains?.hits({ ...player.position, y: feetY() }))
      runOver();
    // En pausa el viaje no avanza, así que lo de fuera tampoco
    // Vaivén de la cámara mientras el tren va en marcha (GDD, «Cámara»): según lo brusco del tramo
    swayClock += dt;
    const bob = settings.access.headBob;
    const speed = trip ? trip.motion : 0;
    const sway = trip ? rideSway(swayClock, trip.ride.roughness) : { roll: 0, bob: 0 };
    // En pausa el viaje no avanza, así que lo de fuera tampoco
    car?.update(input.locked && !ended ? dt : 0, speed, sway.roll * speed);
    if (trip) {
      player.camera.rotation.z = bob ? sway.roll * speed : 0;
      if (bob) player.camera.position.y += sway.bob * speed;
    }
    // A toda marcha el campo de visión se abre un poco
    const fov = PLAYER.fov + (bob ? RIDE.speedFov * speed * speed : 0);
    if (Math.abs(player.camera.fov - fov) > 0.01) {
      player.camera.fov = fov;
      player.camera.updateProjectionMatrix();
    }

    // La Sombra: la figura, el dolor de cabeza y, si te ha cogido, la caída
    const seconds = now / 1000;
    // Con el final en marcha la figura la lleva la cinemática, no el acecho
    const where = ended ? null : stalker.figure;
    shadowFigure.object.visible = where !== null;
    if (where) {
      const dx = player.camera.position.x - where.x;
      const dz = player.camera.position.z - where.z;
      shadowFigure.object.position.set(where.x, where.y ?? 0, where.z);
      const cues = shadowFigure.update({
        dt,
        stress: stalker.stress,
        distance: Math.hypot(dx, dz),
        bearing: Math.atan2(dx, dz),
        seen: stalker.seen,
        walking: stalker.hunting,
        catching: dying?.t ?? null,
      });
      // Solo se la oye mientras la miras (o mientras te coge)
      if (input.locked && !ended && (stalker.seen || dying))
        for (const cue of cues)
          audio.shadowCue(cue, { x: where.x, y: (where.y ?? 0) + 1.9, z: where.z });
    }
    const felt = trip || !current ? 0 : stalker.presence(player.camera.position);
    shadowFx += (felt - shadowFx) * Math.min(1, dt * 6);
    // Accesibilidad: cuánto se distorsiona la imagen y se mueve la cabeza
    const comfort = settings.access.shadowStatic;
    if (stalker.stress > 0.2 && !dying)
      player.camera.rotation.z += Math.sin(seconds * 11) * 0.02 * stalker.stress * comfort;

    let fade = 0;
    if (dying) {
      const before = dying.t;
      if (input.locked) dying.t += dt;
      // Las piernas fallan: cae cada vez más deprisa y de lado hasta dar en el suelo
      const fall = clamp(dying.t / 0.9, 0, 1) ** 2;
      player.camera.position.y = lerp(dying.eye, dying.floor + 0.22, fall);
      player.camera.rotation.z = fall * 0.9;
      // Caído, los ojos se quedan en ella, que se dobla encima
      player.camera.rotation.x = lerp(player.camera.rotation.x, 0.82, fall);
      if (before < 0.9 && dying.t >= 0.9) audio.onShadow('fall');
      fade = clamp((dying.t - 1.6) / 1.4, 0, 1);
      // La estática no la tapa hasta que ya la tienes encima
      shadowFx = 0.55 + 0.45 * clamp((dying.t - 1) / 0.8, 0, 1) - fade * 0.3;
      if (dying.t >= DEATH_SECONDS) {
        runs.endRun(); // de vuelta al banco (ver runs.onRunEnd)
        shadowFx = 0;
        fade = 1;
      }
    }
    if (closing) {
      // El tren que no se ve hace temblar el suelo
      const shake = dying ? 0 : closing.shake;
      player.camera.position.x += Math.sin(seconds * 31) * 0.012 * shake;
      player.camera.position.y += Math.sin(seconds * 23) * 0.018 * shake;
      player.camera.rotation.z += Math.sin(seconds * 17) * 0.012 * shake;
      fade = Math.max(fade, closing.fade);
    }

    let lids = 0;
    // Despertar: la cámara la lleva la escena hasta quedar de pie (parada mientras no se juega)
    const bench = current?.geometry.wakeBench;
    if (wake && !bench) wake = null;
    const waking = wake !== null && (input.locked || wake.t > 0);
    if (wake && bench && waking) {
      if (input.locked) {
        input.consumePointer(); // con los ojos cerrados no se mira alrededor
        const before = wake.t;
        wake.t += dt;
        const sound = wakeVariant(runs.run.runNumber).sound;
        if (sound && before < WAKE_SOUND_AT && wake.t >= WAKE_SOUND_AT) audio.onCue(sound, 0.5);
        for (const cue of WAKE_CUES)
          if (before < cue.at && wake.t >= cue.at) audio.onCue(cue.sound, 0.6);
        if (before < WAKE_FLASHLIGHT_AT && wake.t >= WAKE_FLASHLIGHT_AT) audio.onFlashlight(true);
        if (runs.run.runNumber >= WAKE_SKIPPABLE_FROM && input.wasPressed('interact'))
          wake.t = WAKE_SECONDS;
      }
      // Con los ojos ya abiertos, quien lo ha visto antes puede levantarse sin esperar
      if (runs.run.runNumber >= WAKE_SKIPPABLE_FROM && wake.t > 2.9 && wake.t < WAKE_SECONDS)
        hud.setTarget({ text: t('prompt.getUp'), locked: false });
      const pose = wakePose(wake.t, bench, wakeVariant(runs.run.runNumber).mirror);
      player.camera.position.set(pose.x, pose.y, pose.z);
      player.camera.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
      fade = 0; // lo que se ve lo mandan los párpados
      lids = pose.lids;
      if (wake.t >= WAKE_SECONDS) {
        wake = null;
        // La primera vez no hay final de run que lo diga: que se mire el banco
        if (runs.run.runNumber <= 1) hud.toast(wakeVariant(1).line, 10);
      }
    }
    if (ending !== null) {
      const before = ending;
      if (!endingHeld) ending += dt;
      for (const cue of endingCuesBetween(before, ending)) audio.onCue(cue.sound, cue.volume);
      const frame = endingFrame(ending);
      fade = frame.fade;
      endingFx = frame.fx;
      if (frame.scene === 'stairs') {
        // El cambio de escena ocurre con la pantalla en negro
        if (!exitScene) {
          exitScene = buildExitStairs();
          scene.add(exitScene.root);
          input.consumePointer();
        }
        exitScene.setTubes(frame.tubes);
        exitScene.setExit(frame.exit);
        const c = frame.camera;
        if (c) {
          player.camera.position.copy(exitScene.world(c.u, cameraHeight(c.u, c.eye)));
          player.camera.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
        }
        const shadow = frame.shadow;
        shadowFigure.object.visible = shadow !== null;
        if (shadow && c) {
          const at = exitScene.world(shadow.u, stairY(shadow.u));
          shadowFigure.object.position.copy(at);
          // Sus gestos no suenan aquí: todo lo que se oye sale de `ENDING_CUES`, atado a la imagen
          shadowFigure.update({
            dt,
            stress: shadow.catching === null ? 0.7 : 1,
            distance: c.u - shadow.u,
            bearing: Math.atan2(player.camera.position.x - at.x, player.camera.position.z - at.z),
            seen: true,
            walking: shadow.walking,
            catching: shadow.catching,
          });
        }
      }
      if (ending >= ENDING_SECONDS) {
        ending = null;
        startCredits();
      }
    } else if (ended) fade = 1; // detrás del resumen, negro
    hud.setHidden(waking || ended);
    // El reloj de pulsera se mira manteniendo la tecla; a oscuras cuesta más verlo
    const looking = input.locked && !ended && !dying && !waking && input.isDown('watch');
    watch.show(
      looking ? watchTime(runs.run.elapsed) : null,
      0.35 + ambient.light * 0.5 + (flashlight.on ? 0.4 : 0),
    );
    jolt = Math.max(0, jolt - dt * 1.6);
    psx.setDistortion(Math.max(shadowFx, jolt, endingFx) * comfort, fade, seconds, lids);
    audio.shadow(dt, input.locked && !ended ? shadowFx : 0);

    // La pila solo se gasta jugando: en pausa (puntero suelto) y antes de encenderla al despertar
    // no, igual que el reloj y las bengalas
    const burning = input.locked && !ended && !(wake && waking && wake.t < WAKE_FLASHLIGHT_AT);
    // Ni en el vagón: el viaje tampoco cuenta para el reloj
    if (flashlight.update(burning ? dt : 0, tension, runPhase(runs.run.elapsed), !trip) && burning)
      audio.onCue('spark', 0.2);
    // Sin linterna hasta levantarse; en el cierre, falla a tirones hasta morir
    if (wake && waking && wake.t < WAKE_FLASHLIGHT_AT) flashlight.light.intensity = 0;
    if (closing && closing.flashlight < 1) {
      const cut = Math.sin(seconds * 37) * Math.sin(seconds * 13) > closing.flashlight * 0.8;
      flashlight.light.intensity *= cut ? 0.1 : closing.flashlight;
    }
    fluorescents.update(dt, ambient, player.camera.position);
    flares.update(input.locked && !ended ? dt : 0); // en pausa no se consume
    // En la escalera del final se ve lo justo para que dé miedo lo que queda arriba y lo de abajo
    (scene.fog as THREE.Fog).far = exitScene ? 22 : ambient.fogDistance;
    ambientLight.intensity = exitScene ? 0.2 : 0.45 * ambient.light * mains;
    // En el vagón las motas se verían al otro lado del cristal, como si nevara en el túnel
    dust.update(seconds, player.camera, flashlight.light.intensity > 0 && !trip);

    const pp = player.camera.position;
    audio.update({
      dt,
      camera: player.camera,
      // La salida se oye aunque el juego ya haya terminado
      locked: input.locked && (!ended || ending !== null),
      level: runs.level,
      style: trip ? carStyle : (current?.station.style ?? 'us'),
      tension,
      elapsed: runs.run.elapsed,
      phase: runPhase(runs.run.elapsed),
      area: exitScene ? 'stair' : current ? current.geometry.areaAt(pp.x, pp.z, feetY()) : null,
      player: {
        speed: ended ? 0 : player.speed,
        running: player.running,
        crouching: player.crouching,
        ground: groundTag(),
      },
      trains: trains ? trains.audio() : [],
      trip: trip
        ? { phase: trip.phase, leg: trip.leg, motion: trip.motion, ride: trip.ride }
        : null,
      lamp: nearestLamp(pp),
      machine: nearestMachine(pp),
      anomalies:
        current && worldAnomalies
          ? {
              key: `${runs.run.runNumber}:${current.station.id}`,
              sources: worldAnomalies.sources,
              blackout: worldAnomalies.inBlackout(pp.x, pp.z, feetY()),
            }
          : null,
    });

    handleDebugKeys();
    debug.update(dt, {
      worldSeed: runs.save.worldSeed,
      runSeed: runs.run.runSeed,
      runNumber: runs.run.runNumber,
      elapsed: runs.run.elapsed,
      level: runs.level,
      tension,
      ambient,
      battery: flashlight.battery,
      stamina: player.stamina,
      speed: player.speed,
      internal: `${psx.internalSize.x}×${psx.internalSize.y}`,
      station: current
        ? `${current.station.id} ${current.station.name} · ${STYLES[current.station.style].label}`
        : trip
          ? `en tren ${trip.arrival.line}`
          : '-',
      clockPaused: runs.paused,
      extra: [
        ...(trip
          ? [
              `viaje: tramo ${trip.leg + 1}/${trip.arrival.legs.length} → ${trip.currentLeg.to} (${trip.phase}), panel ${trip.currentLeg.sign}`,
            ]
          : [debugContents(), ...(trains?.debugLines() ?? [])]),
        '',
        ...levelLines(net.stations, current?.station.id ?? null),
      ],
    });

    psx.render(scene, player.camera);
    input.endFrame();
    requestAnimationFrame(frame);
  };

  /** Qué hay en la estación cargada, para saber dónde mirar al probar. */
  function debugContents(): string {
    if (!current) return '';
    const g = current.geometry;
    const tvs = g.tvs.reduce((n, set) => n + set.units.length, 0);
    const bodies = g.pieces.filter((p) => /^(body_|skeleton)/.test(p.piece)).length;
    const hung = { poster: 'cartel', photo: 'foto', painting: 'cuadro' };
    const found = [
      tvs ? `teles: ${tvs}` : '',
      g.radio ? 'radio' : '',
      g.exhibit ? hung[g.exhibit.entry.shape] : '',
      bodies ? `cuerpos: ${bodies}` : '',
      hasPower() ? '' : 'SIN LUZ',
    ].filter(Boolean);
    return `aquí: ${found.join(', ') || 'nada especial'}`;
  }

  /** Atajo de depuración: aparecer en `id` estando donde se esté (también dentro del tren). */
  function debugJump(id: string | null): void {
    if (!id) return;
    if (ended || dying) return hud.toast('[debug] la run ha terminado: empieza otra');
    journalPanel.close();
    inventoryPanel.close();
    minigamePanel.close();
    if (trip) {
      disposeCar();
      runs.resume('train');
    }
    loadStation(id, id === net.startStation ? 'start' : 'hall');
    const station = current!.station;
    hud.toast(`[debug] nivel -${station.level}: ${station.name}`);
  }

  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
  });
  function handleDebugKeys(): void {
    if (keys.has('F1') && debugAllowed) debug.toggle();
    if (debug.visible) {
      if (keys.has('BracketLeft')) runs.scrub(-30);
      if (keys.has('BracketRight')) runs.scrub(30);
      if (keys.has('Digit0') || keys.has('Numpad0')) debugJump(net.startStation);
      for (let n = 1; n <= 5; n++)
        if (keys.has(`Digit${n}`) || keys.has(`Numpad${n}`))
          debugJump(nextAtLevel(net.stations, n, current?.station.id ?? null));
      if (keys.has('KeyJ')) psx.settings.jitter = !psx.settings.jitter;
      if (keys.has('KeyK')) psx.settings.affine = !psx.settings.affine;
      if (keys.has('KeyN')) psx.settings.mipmaps = !psx.settings.mipmaps;
      if (keys.has('KeyL')) psx.settings.dithering = !psx.settings.dithering;
      if (keys.has('KeyG')) networkView.toggle(net);
      if (keys.has('KeyV')) stationView.toggle(net);
      if (keys.has('Comma')) stationView.step(net, -1);
      if (keys.has('Period')) stationView.step(net, 1);
      if (keys.has('KeyT') && !trip) loadStation(stationView.selectedId(net)); // viaje instantáneo
      if (keys.has('KeyU')) {
        for (const k of KEYS) grantKey(runs.save, k); // atajo de depuración: todas las llaves
        writeSave(runs.save);
        hud.toast('[debug] llavero completo');
      }
      if (keys.has('KeyM')) {
        audioEngine.settings.muted = !audioEngine.settings.muted;
        audioEngine.applySettings();
        hud.toast(
          audioEngine.settings.muted ? '[debug] audio silenciado' : '[debug] audio activado',
        );
      }
      if (keys.has('KeyH') && current && !trip) {
        const ok = stalker.summon(shadowFrame(0, false), current.geometry.standing);
        hud.toast(ok ? '[debug] la Sombra' : '[debug] no hay dónde ponerla');
      }
      if (keys.has('KeyO')) void announce(Math.max(1, runPhase(runs.run.elapsed)));
      if (keys.has('KeyY')) void callByName(); // la megafonía te llama por tu nombre
      if (keys.has('KeyP')) {
        const name = audio.auditionNext();
        hud.toast(
          name ? `[debug] sonido: ${name}` : '[debug] audio no disponible: haz clic primero',
        );
      }
      if (keys.has('KeyB')) psx.settings.minBrightness = psx.settings.minBrightness > 0 ? 0 : 0.06;
    }
    keys.clear();
  }

  // Ganchos para pruebas manuales y automáticas (solo en desarrollo)
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__game = {
      runs,
      player,
      psx,
      loadStation,
      net,
      scene,
      current: () => current,
      doors: () => interactions?.doors ?? [],
      signs: () => signs,
      worldAnomalies: () => worldAnomalies,
      trip: () => trip,
      critters: () => critters,
      carShow: () => carShow,
      planner,
      boardTrain,
      leaveTrain,
      /** Avanza el viaje en vagón `seconds` s (para pruebas, sin esperar el tiempo real). */
      fastForwardTrip: (seconds: number) => {
        for (let t = 0; t < seconds && trip; t += 0.05) {
          advanceTrip(0.05);
          car?.update(0.05, trip ? trip.motion : 0, 0);
        }
      },
      car: () => car,
      /** El final, desde el segundo `t` de la cinemática. */
      beginEnding,
      /** Congela el final en el segundo `t` (o lo suelta con `null`). */
      holdEnding: (t: number | null) => {
        endingHeld = t !== null;
        if (t !== null) {
          if (!ended) beginEnding(t);
          ending = t;
        }
      },
      /** Despertar desde el segundo `t` (sin el ratón capturado se queda quieto ahí). */
      wake: (t = 0) => {
        wake = { t };
      },
      input,
      audio,
      audioEngine,
      /** Renderiza un sonido fuera de línea y mide su nivel (no hace falta oírlo). */
      audioStats: (name: SoundName) => renderStats(name),
      soundNames: SOUND_NAMES,
      hud,
      announce,
      journalPanel,
      inventoryPanel,
      minigamePanel,
      stalker,
      callByName,
      summons,
      tvs: () => tvSim,
      radio: () => radioSim,
      programmes,
      programmeStation: (level: ProgrammeLevel) => programmeStation(net, level),
      summonShadow: () =>
        current ? stalker.summon(shadowFrame(0, false), current.geometry.standing) : false,
      psxUniforms,
      useBattery,
      useFlare,
      flashlight: () => flashlight,
      flares,
      interaction,
      puzzles: { planDepotPuzzle, solveSequence },
    };
  }

  requestAnimationFrame(frame);
}

boot().catch((error: unknown) => {
  // Sin WebGL 2 o sin WebAssembly no hay juego: que se diga en vez de quedarse en «Cargando…»
  console.error(error);
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = t('boot.failed');
});
