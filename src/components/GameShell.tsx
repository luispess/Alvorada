import {FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import {
  Backpack,
  BookOpen,
  Coins,
  HelpCircle,
  LogOut,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Paintbrush,
  RotateCw,
  Shirt,
  ShoppingBag,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {getHouseById, HOUSE_OPTIONS, HouseId} from '../lib/validation';
import {soundEngine} from '../game/audio';
import {
  CATALOG_ITEMS,
  HAIR_SWATCHES,
  QUESTS,
  ROBE_SWATCHES,
  ROOM_ORDER,
  ROOMS,
  SKIN_SWATCHES,
  WAND_SWATCHES,
} from '../game/data';
import {
  AvatarLook,
  ChatBubbleEntry,
  GameSaveData,
  NpcConfig,
  PlacedItem,
  ProjectedLabel,
  RoomId,
  RoomPortal,
  RoomProp,
} from '../game/types';
import {saveGameToNeon} from '../services/apiClient';
import {writeLocalGameSave} from '../services/gameSaveService';
import {Hogwarts3DCanvas} from './Hogwarts3DCanvas';

type OpenPanel = null | 'mapa' | 'catalogo' | 'inventario' | 'armario' | 'diario' | 'ajuda';

interface GameShellProps {
  playerId: string;
  playerName: string;
  isNeonSession: boolean;
  initialSave: GameSaveData;
  onReplaySplash: () => void;
  onSignOut: () => Promise<void>;
}

const HOUSE_CUP_MAX = 300;

export function GameShell({
  playerId,
  playerName,
  isNeonSession,
  initialSave,
  onReplaySplash,
  onSignOut,
}: GameShellProps) {
  const [save, setSave] = useState<GameSaveData>(initialSave);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [catalogTab, setCatalogTab] = useState<'moveis' | 'magia' | 'decoracao'>('moveis');
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  const [chatText, setChatText] = useState('');
  const [bubbles, setBubbles] = useState<ChatBubbleEntry[]>([]);
  const [activeNpc, setActiveNpc] = useState<{npc: NpcConfig; lineIdx: number} | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [roomBannerVisible, setRoomBannerVisible] = useState(true);

  const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const bubbleContainerRef = useRef<HTMLDivElement | null>(null);
  const latestLabelsRef = useRef<Map<string, ProjectedLabel>>(new Map());
  const saveTimerRef = useRef<number>(0);

  const currentRoom = ROOMS[save.currentRoom];
  const houseMeta = getHouseById(save.house);

  // Debounced Neon PostgreSQL + localStorage persistence
  const flushSave = useCallback(
    (next: GameSaveData) => {
      writeLocalGameSave(playerId, next);
      if (isNeonSession) {
        void saveGameToNeon(next).catch((err) => {
          console.error('Erro ao salvar no Neon:', err);
        });
      }
    },
    [isNeonSession, playerId],
  );

  const persistSave = useCallback(
    (next: GameSaveData) => {
      setSave(next);
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        flushSave(next);
      }, 650);
    },
    [flushSave],
  );

  useEffect(() => {
    return () => window.clearTimeout(saveTimerRef.current);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const addBubble = useCallback((senderId: string, senderName: string, text: string, isPlayer: boolean) => {
    const entry: ChatBubbleEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId,
      senderName,
      text,
      createdAt: Date.now(),
      isPlayer,
    };
    setBubbles((prev) => [...prev.filter((b) => b.senderId !== senderId), entry]);
    window.setTimeout(() => {
      setBubbles((prev) => prev.filter((b) => b.id !== entry.id));
    }, 5200);
  }, []);

  // Room title fade banner
  useEffect(() => {
    setRoomBannerVisible(true);
    const t = window.setTimeout(() => setRoomBannerVisible(false), 3200);
    return () => window.clearTimeout(t);
  }, [save.currentRoom]);

  // Complete a quest and reward Galeões + House Cup points
  const completeQuest = useCallback(
    (questId: string, customMsg?: string) => {
      const quest = QUESTS.find((q) => q.id === questId);
      if (!quest) return;
      setSave((prev) => {
        if (prev.completedQuests.includes(questId)) return prev;
        const next: GameSaveData = {
          ...prev,
          coins: prev.coins + quest.rewardCoins,
          cupPoints: Math.min(HOUSE_CUP_MAX, prev.cupPoints + quest.rewardCup),
          completedQuests: [...prev.completedQuests, questId],
        };
        flushSave(next);
        soundEngine.playSpell();
        showToast(
          customMsg ??
            `${quest.title} concluída! +${quest.rewardCoins} Galeões · +${quest.rewardCup} pontos`,
        );
        return next;
      });
    },
    [flushSave, showToast],
  );

  // Teleport between 3D rooms
  const goToRoom = useCallback(
    (target: RoomId) => {
      soundEngine.playPortal();
      setEditMode(false);
      setSelectedInstanceId(null);
      setActiveNpc(null);
      setOpenPanel(null);
      setBubbles([]);
      persistSave({...save, currentRoom: target});
    },
    [persistSave, save],
  );

  const handlePortalClick = useCallback(
    (portal: RoomPortal) => {
      goToRoom(portal.targetRoom);
    },
    [goToRoom],
  );

  const handleNpcClick = useCallback(
    (npc: NpcConfig) => {
      soundEngine.playChat();
      setActiveNpc({npc, lineIdx: 0});
      addBubble(`npc_${npc.id}`, npc.name, npc.lines[0] ?? 'Olá!', false);
      if (npc.questId === 'aula_feiticos') {
        completeQuest('aula_feiticos');
      } else if (npc.questId === 'visita_beco') {
        completeQuest('visita_beco');
      } else if (npc.questId === 'dicionario_beco') {
        completeQuest('dicionario_beco');
      }
    },
    [addBubble, completeQuest],
  );

  const handlePropClick = useCallback(
    (prop: RoomProp) => {
      if (prop.action === 'brew') {
        completeQuest('aula_pocoes', 'Poção perfeita! +10 Galeões · +20 pontos na Taça');
        addBubble('player', playerName, 'Poção preparada no caldeirão!', true);
        if (save.completedQuests.includes('aula_pocoes')) {
          soundEngine.playSpell();
          showToast('O caldeirão borbulha em verde brilhante!');
        }
      } else if (prop.action === 'study') {
        completeQuest('dicionario_beco');
        addBubble('player', playerName, 'Encontrei o Dicionário do Beco!', true);
      } else if (prop.action === 'wish') {
        completeQuest('desejo_fonte');
        addBubble('player', playerName, 'Fiz um desejo na Fonte do Pátio!', true);
        if (save.completedQuests.includes('desejo_fonte')) {
          soundEngine.playCoin();
          showToast('A água brilha sob o luar.');
        }
      } else if (prop.action === 'snitch') {
        completeQuest('pomo_dourado', 'Você capturou o Pomo de Ouro! +12 Galeões · +25 pontos');
        addBubble('player', playerName, 'Peguei o Pomo de Ouro!', true);
        if (save.completedQuests.includes('pomo_dourado')) {
          soundEngine.playCoin();
          showToast('O Pomo de Ouro bate as asas e foge de novo!');
        }
      } else if (prop.action === 'shop_wands' || prop.action === 'shop_robes') {
        setOpenPanel('armario');
      } else if (prop.action === 'shop_sweets') {
        setOpenPanel('catalogo');
      }
    },
    [addBubble, completeQuest, playerName, save.completedQuests, showToast],
  );

  const handleChatSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = chatText.trim();
    if (!cleaned) return;
    soundEngine.playChat();
    addBubble('player', playerName, cleaned, true);
    setChatText('');

    // Charming local NPC reply when speaking in a room
    const npcs = currentRoom.npcs;
    if (npcs.length > 0 && Math.random() < 0.72) {
      const npc = npcs[Math.floor(Math.random() * npcs.length)];
      const line = npc.lines[Math.floor(Math.random() * npc.lines.length)];
      window.setTimeout(() => {
        addBubble(`npc_${npc.id}`, npc.name, line, false);
      }, 950);
    }
  };

  // Buy catalog furniture
  const handleBuyItem = (itemId: string) => {
    const item = CATALOG_ITEMS.find((c) => c.id === itemId);
    if (!item) return;
    if (save.coins < item.price) {
      showToast('Galeões insuficientes. Conclua missões no Diário para ganhar mais!');
      return;
    }
    if (save.inventory.length >= 60) {
      showToast('Seu inventário está cheio.');
      return;
    }
    soundEngine.playCoin();
    const next: GameSaveData = {
      ...save,
      coins: save.coins - item.price,
      inventory: [...save.inventory, itemId],
    };
    persistSave(next);
    showToast(`${item.name} adicionado ao seu Inventário!`);
  };

  // Place item from inventory into Sala Comunal
  const handlePlaceItem = (invIdx: number) => {
    const itemId = save.inventory[invIdx];
    const cat = CATALOG_ITEMS.find((c) => c.id === itemId);
    if (!cat) return;
    if (save.placedItems.length >= 40) {
      showToast('A Sala Comunal já está com o limite de móveis.');
      return;
    }
    const instanceId = `item_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const nextInventory = save.inventory.filter((_, idx) => idx !== invIdx);
    const nextPlaced: PlacedItem[] = [
      ...save.placedItems,
      {instanceId, itemId, x: 0.5, z: 0.5, rot: 0},
    ];
    soundEngine.playStep();
    persistSave({
      ...save,
      currentRoom: 'sala_comunal',
      inventory: nextInventory,
      placedItems: nextPlaced,
    });
    setOpenPanel(null);
    setEditMode(true);
    setSelectedInstanceId(instanceId);
    showToast('Clique em qualquer ponto do chão para posicionar o móvel.');
  };

  const handleMovePlacedItem = useCallback(
    (instanceId: string, x: number, z: number) => {
      setSave((prev) => {
        const next: GameSaveData = {
          ...prev,
          placedItems: prev.placedItems.map((it) =>
            it.instanceId === instanceId ? {...it, x, z} : it,
          ),
        };
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          flushSave(next);
        }, 500);
        return next;
      });
    },
    [flushSave],
  );

  const handleRotateSelected = () => {
    if (!selectedInstanceId) return;
    soundEngine.playStep();
    persistSave({
      ...save,
      placedItems: save.placedItems.map((it) =>
        it.instanceId === selectedInstanceId ? {...it, rot: (it.rot + 1) % 4} : it,
      ),
    });
  };

  const handleRemoveSelected = () => {
    if (!selectedInstanceId) return;
    const item = save.placedItems.find((it) => it.instanceId === selectedInstanceId);
    if (!item) return;
    soundEngine.playStep();
    persistSave({
      ...save,
      inventory: [...save.inventory, item.itemId].slice(0, 60),
      placedItems: save.placedItems.filter((it) => it.instanceId !== selectedInstanceId),
    });
    setSelectedInstanceId(null);
    showToast('Móvel guardado no Inventário.');
  };

  const updateAvatar = (patch: Partial<AvatarLook>) => {
    persistSave({...save, avatar: {...save.avatar, ...patch}});
  };

  const changeHouse = (nextHouse: HouseId) => {
    soundEngine.playSpell();
    persistSave({...save, house: nextHouse});
    showToast(`Bem-vindo(a) à ${getHouseById(nextHouse).label}!`);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundEngine.setEnabled(next);
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      const orientation = screen.orientation as
        | {lock?: (mode: string) => Promise<void>; unlock?: () => void}
        | undefined;
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
        try {
          await orientation?.lock?.('landscape');
        } catch {
          // Orientation lock is unsupported on desktop browsers
        }
      } else {
        try {
          orientation?.unlock?.();
        } catch {
          // Ignore unlock failure
        }
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  // Direct DOM projection update (zero React re-renders per frame!)
  const handleLabelsUpdate = useCallback((labels: ProjectedLabel[]) => {
    const map = latestLabelsRef.current;
    map.clear();
    for (const lbl of labels) {
      map.set(lbl.id, lbl);
      const el = labelElsRef.current.get(lbl.id);
      if (el) {
        el.style.transform = `translate3d(${lbl.x.toFixed(1)}px, ${lbl.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = lbl.visible ? '1' : '0';
      }
    }
    const bubbleWrap = bubbleContainerRef.current;
    if (bubbleWrap) {
      const nodes = bubbleWrap.querySelectorAll<HTMLDivElement>('[data-sender-id]');
      nodes.forEach((node) => {
        const sid = node.getAttribute('data-sender-id') ?? '';
        const anchor = map.get(sid);
        if (anchor && anchor.visible) {
          node.style.transform = `translate3d(${anchor.x.toFixed(1)}px, ${(anchor.y - 26).toFixed(1)}px, 0) translate(-50%, -100%)`;
          node.style.opacity = '1';
        } else {
          node.style.opacity = '0';
        }
      });
    }
  }, []);

  const nextQuest = QUESTS.find((q) => !save.completedQuests.includes(q.id));

  const setLabelRef = (id: string) => (el: HTMLDivElement | null) => {
    if (el) labelElsRef.current.set(id, el);
    else labelElsRef.current.delete(id);
  };

  const dockButtonClass = (active: boolean) =>
    `h-9 px-3 sm:px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
      active
        ? 'bg-[#D4A853] text-[#0B1220] border-[#F0D182]'
        : 'bg-[#1D4E9E] text-[#F4F7FC] border-[#4F83D9]/60 hover:bg-[#2760BC]'
    }`;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#0E132C] select-none">
      {/* Full-Viewport 3D Three.js World */}
      <Hogwarts3DCanvas
        roomId={save.currentRoom}
        house={save.house}
        playerName={playerName}
        avatarLook={save.avatar}
        placedItems={save.placedItems}
        editMode={editMode}
        selectedInstanceId={selectedInstanceId}
        onSelectInstance={setSelectedInstanceId}
        onMovePlacedItem={handleMovePlacedItem}
        onPortalClick={handlePortalClick}
        onNpcClick={handleNpcClick}
        onPropClick={handlePropClick}
        onLabelsUpdate={handleLabelsUpdate}
      />

      {/* Projected 3D Interactive Labels Overlay (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {/* Player name tag */}
        <div
          ref={setLabelRef('player')}
          className="absolute left-0 top-0 px-2 py-0.5 rounded bg-[#0B1220]/85 border border-[#D4A853]/55 text-[11px] font-semibold text-[#F6E2A8] whitespace-nowrap"
        >
          {playerName}
        </div>

        {/* NPC tags */}
        {currentRoom.npcs.map((npc) => (
          <div
            key={npc.id}
            ref={setLabelRef(`npc_${npc.id}`)}
            className="pointer-events-auto absolute left-0 top-0 cursor-pointer"
            onClick={() => handleNpcClick(npc)}
          >
            <div className="px-2 py-0.5 rounded bg-[#0B1220]/85 border border-[#94A3B8]/30 text-[11px] font-medium text-[#F3F0E8] hover:border-[#D4A853] whitespace-nowrap">
              {npc.name}
            </div>
          </div>
        ))}

        {/* Portal / Floo clickable badges */}
        {currentRoom.portals.map((portal) => (
          <div
            key={portal.id}
            ref={setLabelRef(`portal_${portal.id}`)}
            className="pointer-events-auto absolute left-0 top-0 cursor-pointer"
            onClick={() => handlePortalClick(portal)}
          >
            <div
              className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap transition-transform hover:scale-105 ${
                portal.isFloo
                  ? 'bg-[#123829]/95 border-[#4FE08A] text-[#C8FFE0]'
                  : 'bg-[#141D35]/95 border-[#D4A853]/85 text-[#FCE8B2]'
              }`}
            >
              {portal.label}
            </div>
          </div>
        ))}

        {/* Actionable props */}
        {currentRoom.props
          .filter((p) => Boolean(p.label && p.action))
          .map((prop) => (
            <div
              key={prop.id}
              ref={setLabelRef(`prop_${prop.id}`)}
              className="pointer-events-auto absolute left-0 top-0 cursor-pointer"
              onClick={() => handlePropClick(prop)}
            >
              <div className="px-2 py-0.5 rounded-md bg-[#18233C]/92 border border-[#E6BE67]/75 text-[11px] font-semibold text-[#FCEBB6] hover:bg-[#243459] whitespace-nowrap">
                {prop.label}
              </div>
            </div>
          ))}

        {/* Floating Chat Bubbles */}
        <div ref={bubbleContainerRef}>
          {bubbles.map((b) => (
            <div
              key={b.id}
              data-sender-id={b.senderId}
              className="absolute left-0 top-0 max-w-[210px] rounded-lg px-2.5 py-1.5 text-[11px] leading-snug bg-[#F7F4EC] text-[#141926] border border-[#D4A853] shadow-lg"
            >
              <span className="font-bold mr-1">{b.senderName}:</span>
              {b.text}
            </div>
          ))}
        </div>
      </div>

      {/* Top HUD Bar (solid/rgba surface — zero backdrop-filter over WebGL) */}
      <header className="absolute top-0 inset-x-0 z-20 h-12 px-3 sm:px-4 bg-[#0D1733]/92 border-b border-[#3D5EA0]/45 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-md border border-[#D4A853]/70 flex items-center justify-center text-xs font-bold shrink-0"
            style={{backgroundColor: save.avatar.robeColor, color: '#F3F0E8'}}
            aria-hidden="true"
          >
            {playerName.slice(0, 1).toUpperCase()}
          </div>
          <span className="font-semibold text-sm text-[#F3F0E8] truncate max-w-[110px] sm:max-w-[180px]">
            {playerName}
          </span>
          <span
            className="px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
            style={{backgroundColor: houseMeta.badgeBg, color: houseMeta.badgeText}}
          >
            {houseMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOpenPanel('diario')}
            className="h-8 px-2.5 rounded-md bg-[#CFA13A] border border-[#F5DA82] text-[#1A1305] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer tabular-nums"
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            Taça {save.cupPoints}/{HOUSE_CUP_MAX}
          </button>
          <div className="h-8 px-2.5 rounded-md bg-[#18264A] border border-[#CFA13A]/65 text-[#F6DA84] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
            {save.coins}
          </div>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Silenciar áudio' : 'Ativar áudio'}
            className="w-8 h-8 rounded-md bg-[#1D4E9E] border border-[#5486DB]/55 text-[#F3F0E8] inline-flex items-center justify-center hover:bg-[#2760BC] cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Alternar tela cheia"
            className="w-8 h-8 rounded-md bg-[#1D4E9E] border border-[#5486DB]/55 text-[#F3F0E8] hidden sm:inline-flex items-center justify-center hover:bg-[#2760BC] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label="Sair do jogo"
            className="w-8 h-8 rounded-md bg-[#1D2847] border border-[#94A3B8]/35 text-[#D8DFEB] inline-flex items-center justify-center hover:border-[#D4A853] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Top-Left Quest Indicator */}
      {nextQuest && (
        <button
          type="button"
          onClick={() => setOpenPanel('diario')}
          className="absolute top-14 left-3 z-20 px-2.5 py-1 rounded-md bg-[#0E1833]/90 border border-[#3E5FA3]/55 text-[11px] font-medium text-[#E5ECF8] inline-flex items-center gap-1.5 hover:border-[#D4A853] cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#D4A853]" aria-hidden="true" />
          <span>{nextQuest.shortTitle}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{save.completedQuests.length}/{QUESTS.length}</span>
        </button>
      )}

      {/* Room Title Overlay */}
      <div
        className={`pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-10 text-center transition-opacity duration-500 ${
          roomBannerVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#F7DC94] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
          {currentRoom.title}
        </h1>
        <p className="text-xs sm:text-sm font-medium text-[#E6ECF6] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {currentRoom.subtitle}
        </p>
      </div>

      {/* Transient Reward / Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none absolute top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#12264A]/95 border border-[#D4A853] text-xs font-semibold text-[#F8E9BE] whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Room Editor Toolbar (only in Sala Comunal when Arrumar is active) */}
      {editMode && save.currentRoom === 'sala_comunal' && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0E1833]/95 border border-[#54D88A]">
          <span className="text-xs font-semibold text-[#A7F7C8] whitespace-nowrap">
            {selectedInstanceId ? 'Clique no chão para mover' : 'Selecione um móvel'}
          </span>
          {selectedInstanceId && (
            <>
              <button
                type="button"
                onClick={handleRotateSelected}
                className="h-7 px-2.5 rounded bg-[#1D4E9E] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" /> Girar
              </button>
              <button
                type="button"
                onClick={handleRemoveSelected}
                className="h-7 px-2.5 rounded bg-[#7A2A2E] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Guardar
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setEditMode(false);
              setSelectedInstanceId(null);
            }}
            className="h-7 px-2.5 rounded bg-[#D4A853] text-[#0B1220] text-xs font-bold cursor-pointer"
          >
            Concluir
          </button>
        </div>
      )}

      {/* NPC Dialogue Card */}
      {activeNpc && !openPanel && (
        <div className="absolute bottom-16 right-4 z-20 w-72 sm:w-80 rounded-xl bg-[#0F1B3B]/95 border border-[#D4A853]/70 p-3.5 text-[#F3F0E8]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F6DA84]">
                {activeNpc.npc.name}
              </h2>
              <p className="text-[11px] text-[#9EB0CE]">{activeNpc.npc.role}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNpc(null)}
              aria-label="Fechar conversa"
              className="text-[#9EB0CE] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#E3E9F4]">
            {activeNpc.npc.lines[activeNpc.lineIdx % activeNpc.npc.lines.length]}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {activeNpc.npc.lines.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setActiveNpc((prev) =>
                    prev ? {npc: prev.npc, lineIdx: prev.lineIdx + 1} : null,
                  )
                }
                className="px-2.5 py-1 rounded bg-[#1D3566] text-[11px] font-medium hover:bg-[#29498A] cursor-pointer"
              >
                Próxima fala
              </button>
            )}
            {(activeNpc.npc.action === 'shop_wands' || activeNpc.npc.action === 'shop_robes') && (
              <button
                type="button"
                onClick={() => {
                  setActiveNpc(null);
                  setOpenPanel('armario');
                }}
                className="px-2.5 py-1 rounded bg-[#D4A853] text-[#0B1220] text-[11px] font-bold cursor-pointer"
              >
                Abrir Armário
              </button>
            )}
            {activeNpc.npc.action === 'shop_sweets' && (
              <button
                type="button"
                onClick={() => {
                  setActiveNpc(null);
                  setOpenPanel('catalogo');
                }}
                className="px-2.5 py-1 rounded bg-[#D4A853] text-[#0B1220] text-[11px] font-bold cursor-pointer"
              >
                Abrir Catálogo
              </button>
            )}
            {activeNpc.npc.action === 'open_journal' && (
              <button
                type="button"
                onClick={() => {
                  setActiveNpc(null);
                  setOpenPanel('diario');
                }}
                className="px-2.5 py-1 rounded bg-[#D4A853] text-[#0B1220] text-[11px] font-bold cursor-pointer"
              >
                Abrir Diário
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Chat & Action Dock */}
      <footer className="absolute bottom-0 inset-x-0 z-20 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[#0D1733]/94 border-t border-[#3D5EA0]/45 flex flex-nowrap items-center justify-between gap-2">
        <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5 flex-1 min-w-[140px] max-w-xs sm:max-w-sm">
          <input
            type="text"
            maxLength={100}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Diga algo aos colegas..."
            className="flex-1 h-9 px-3 rounded-lg bg-[#091124] border border-[#3B5CA1]/60 text-xs text-[#F3F0E8] placeholder:text-[#7C90B5] focus:border-[#D4A853] focus:outline-none"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-[#1D4E9E] border border-[#4F83D9]/65 text-xs font-semibold text-white hover:bg-[#2760BC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dizer
          </button>
        </form>

        <nav className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
          <button type="button" onClick={() => setOpenPanel(openPanel === 'mapa' ? null : 'mapa')} className={dockButtonClass(openPanel === 'mapa')}>
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" /> Mapa
          </button>
          <button type="button" onClick={() => setOpenPanel(openPanel === 'catalogo' ? null : 'catalogo')} className={dockButtonClass(openPanel === 'catalogo')}>
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" /> Catálogo
          </button>
          <button type="button" onClick={() => setOpenPanel(openPanel === 'inventario' ? null : 'inventario')} className={dockButtonClass(openPanel === 'inventario')}>
            <Backpack className="w-3.5 h-3.5" aria-hidden="true" /> Inventário
          </button>
          {save.currentRoom === 'sala_comunal' && (
            <button
              type="button"
              onClick={() => {
                setOpenPanel(null);
                setEditMode((prev) => !prev);
                setSelectedInstanceId(null);
              }}
              className={dockButtonClass(editMode)}
            >
              <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" /> Arrumar
            </button>
          )}
          <button type="button" onClick={() => setOpenPanel(openPanel === 'armario' ? null : 'armario')} className={dockButtonClass(openPanel === 'armario')}>
            <Shirt className="w-3.5 h-3.5" aria-hidden="true" /> Armário
          </button>
          <button type="button" onClick={() => setOpenPanel(openPanel === 'diario' ? null : 'diario')} className={dockButtonClass(openPanel === 'diario')}>
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> Diário
          </button>
          <button type="button" onClick={() => setOpenPanel(openPanel === 'ajuda' ? null : 'ajuda')} className={dockButtonClass(openPanel === 'ajuda')}>
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" /> Ajuda
          </button>
        </nav>
      </footer>

      {/* Modal Drawers */}
      {openPanel && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#060A16]/75 p-4"
          onClick={() => setOpenPanel(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] overflow-y-auto rounded-xl bg-[#101C3B] border border-[#D4A853]/55 p-5 text-[#F3F0E8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#3D5EA0]/45 pb-3 mb-4">
              <h2 className="font-display text-xl font-semibold text-[#F6DA84]">
                {openPanel === 'mapa' && 'Mapa do Castelo'}
                {openPanel === 'catalogo' && 'Catálogo Mágico'}
                {openPanel === 'inventario' && 'Inventário'}
                {openPanel === 'armario' && 'Armário & Casa'}
                {openPanel === 'diario' && 'Diário da Taça'}
                {openPanel === 'ajuda' && 'Ajuda & Controles'}
              </h2>
              <button
                type="button"
                onClick={() => setOpenPanel(null)}
                aria-label="Fechar painel"
                className="w-8 h-8 rounded-md bg-[#1B2C58] inline-flex items-center justify-center hover:bg-[#27407F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {openPanel === 'mapa' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ROOM_ORDER.map((rid) => {
                  const r = ROOMS[rid];
                  const active = save.currentRoom === rid;
                  return (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => goToRoom(rid)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1F3A70] border-[#D4A853]'
                          : 'bg-[#0C152E] border-[#3D5EA0]/40 hover:border-[#D4A853]/70'
                      }`}
                    >
                      <p className="font-semibold text-sm text-[#F3F0E8]">{r.title}</p>
                      <p className="text-[11px] text-[#9EB0CE] mt-0.5 leading-snug">{r.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {openPanel === 'catalogo' && (
              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex gap-1.5">
                    {(['moveis', 'magia', 'decoracao'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCatalogTab(cat)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                          catalogTab === cat
                            ? 'bg-[#D4A853] text-[#0B1220]'
                            : 'bg-[#172852] text-[#C8D3E8]'
                        }`}
                      >
                        {cat === 'moveis' ? 'Móveis' : cat === 'magia' ? 'Magia' : 'Decoração'}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-bold text-[#F6DA84] inline-flex items-center gap-1 tabular-nums">
                    <Coins className="w-3.5 h-3.5" /> {save.coins} Galeões
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CATALOG_ITEMS.filter((i) => i.category === catalogTab).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg bg-[#0C152E] border border-[#3D5EA0]/40 p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-sm">{item.name}</p>
                        <p className="text-[11px] text-[#9EB0CE]">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyItem(item.id)}
                        className="px-3 py-1.5 rounded-md bg-[#D4A853] text-[#0B1220] text-xs font-bold whitespace-nowrap shrink-0 hover:bg-[#E5C170] cursor-pointer tabular-nums"
                      >
                        {item.price} G
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {openPanel === 'inventario' && (
              <div>
                {save.inventory.length === 0 ? (
                  <p className="text-sm text-[#A9B8D4]">
                    Seu inventário está vazio. Visite o Catálogo para adquirir móveis e itens mágicos!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {save.inventory.map((id, idx) => {
                      const cat = CATALOG_ITEMS.find((c) => c.id === id);
                      if (!cat) return null;
                      return (
                        <div
                          key={`${id}_${idx}`}
                          className="rounded-lg bg-[#0C152E] border border-[#3D5EA0]/40 p-3 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-sm">{cat.name}</p>
                            <p className="text-[11px] text-[#9EB0CE]">Para sua Sala Comunal</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePlaceItem(idx)}
                            className="px-3 py-1.5 rounded-md bg-[#1D4E9E] text-white text-xs font-semibold hover:bg-[#2760BC] whitespace-nowrap cursor-pointer"
                          >
                            Colocar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {openPanel === 'armario' && (
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#C8D3E8] mb-2">Sua Casa</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {HOUSE_OPTIONS.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => changeHouse(h.id)}
                        className={`py-2 px-2 rounded-md border text-xs font-semibold cursor-pointer ${
                          save.house === h.id ? 'border-[#F6DA84] text-white' : 'border-[#3D5EA0]/40 bg-[#0C152E] text-[#B8C4DB]'
                        }`}
                        style={save.house === h.id ? {backgroundColor: h.primaryHex} : undefined}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Tom de pele</p>
                    <div className="flex gap-2">
                      {SKIN_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateAvatar({skin: c})}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${save.avatar.skin === c ? 'border-[#F6DA84]' : 'border-transparent'}`}
                          style={{backgroundColor: c}}
                          aria-label={`Pele ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Cor do cabelo</p>
                    <div className="flex gap-2">
                      {HAIR_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateAvatar({hairColor: c})}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${save.avatar.hairColor === c ? 'border-[#F6DA84]' : 'border-transparent'}`}
                          style={{backgroundColor: c}}
                          aria-label={`Cabelo ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Cor da capa</p>
                    <div className="flex gap-2">
                      {ROBE_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateAvatar({robeColor: c})}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${save.avatar.robeColor === c ? 'border-[#F6DA84]' : 'border-transparent'}`}
                          style={{backgroundColor: c}}
                          aria-label={`Capa ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Varinha</p>
                    <div className="flex gap-2">
                      {WAND_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateAvatar({wandColor: c})}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${save.avatar.wandColor === c ? 'border-[#F6DA84]' : 'border-transparent'}`}
                          style={{backgroundColor: c}}
                          aria-label={`Varinha ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Estilo de cabelo</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['short', 'long', 'bun', 'curly'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateAvatar({hairStyle: st})}
                          className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                            save.avatar.hairStyle === st ? 'bg-[#D4A853] text-[#0B1220]' : 'bg-[#172852] text-[#C8D3E8]'
                          }`}
                        >
                          {st === 'short' ? 'Curto' : st === 'long' ? 'Longo' : st === 'bun' ? 'Coque' : 'Cacheado'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#C8D3E8] mb-1.5">Acessórios</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['none', 'wizard', 'beanie'] as const).map((hat) => (
                        <button
                          key={hat}
                          type="button"
                          onClick={() => updateAvatar({hat})}
                          className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                            save.avatar.hat === hat ? 'bg-[#D4A853] text-[#0B1220]' : 'bg-[#172852] text-[#C8D3E8]'
                          }`}
                        >
                          {hat === 'none' ? 'Sem chapéu' : hat === 'wizard' ? 'Chapéu bruxo' : 'Gorro'}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => updateAvatar({glasses: !save.avatar.glasses})}
                        className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                          save.avatar.glasses ? 'bg-[#D4A853] text-[#0B1220]' : 'bg-[#172852] text-[#C8D3E8]'
                        }`}
                      >
                        Óculos
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAvatar({scarf: !save.avatar.scarf})}
                        className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                          save.avatar.scarf ? 'bg-[#D4A853] text-[#0B1220]' : 'bg-[#172852] text-[#C8D3E8]'
                        }`}
                      >
                        Cachecol
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {openPanel === 'diario' && (
              <div className="space-y-3">
                <div className="rounded-lg bg-[#0C152E] border border-[#D4A853]/45 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                    <span>Progresso da Taça ({houseMeta.label})</span>
                    <span className="text-[#F6DA84] tabular-nums">{save.cupPoints} / {HOUSE_CUP_MAX}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#1C2C54] overflow-hidden">
                    <div
                      className="h-full bg-[#D4A853]"
                      style={{width: `${Math.min(100, (save.cupPoints / HOUSE_CUP_MAX) * 100)}%`}}
                    />
                  </div>
                </div>

                {QUESTS.map((q) => {
                  const done = save.completedQuests.includes(q.id);
                  return (
                    <div
                      key={q.id}
                      className={`rounded-lg border p-3 flex items-center justify-between gap-3 ${
                        done ? 'bg-[#122B24] border-[#52C488]/45' : 'bg-[#0C152E] border-[#3D5EA0]/40'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-sm">
                          {q.title} {done ? '· Concluída' : ''}
                        </p>
                        <p className="text-[11px] text-[#A9B8D4] mt-0.5">{q.description}</p>
                        <p className="text-[11px] text-[#F6DA84] mt-1 tabular-nums">
                          Recompensa: {q.rewardCoins} G · {q.rewardCup} pontos
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToRoom(q.room)}
                        className="px-3 py-1.5 rounded-md bg-[#1D4E9E] text-white text-xs font-semibold whitespace-nowrap hover:bg-[#2760BC] cursor-pointer"
                      >
                        Ir ao local
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {openPanel === 'ajuda' && (
              <div className="space-y-3 text-sm text-[#D8DFEB] leading-relaxed">
                <p><strong>Andar:</strong> clique/toque em qualquer ponto do chão 3D ou use as teclas WASD / Setas.</p>
                <p><strong>Câmera:</strong> arraste para inclinar levemente a visão isométrica e use o scroll/pinça para aproximar.</p>
                <p><strong>Interagir:</strong> clique nos professores, alunos, caldeirão, fonte, Pomo de Ouro ou portais coloridos.</p>
                <p><strong>Decorar:</strong> entre na <strong>Sala Comunal</strong>, compre móveis no Catálogo e clique em <strong>Arrumar</strong>.</p>
                <div className="pt-3 border-t border-[#3D5EA0]/40 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onReplaySplash}
                    className="px-4 py-2 rounded-lg bg-[#1D4E9E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Rever abertura
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="px-4 py-2 rounded-lg bg-[#7A2A2E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Sair da conta
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
