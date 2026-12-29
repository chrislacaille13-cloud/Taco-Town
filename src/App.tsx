/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { CasinoModal } from './components/CasinoModal';
import { CityPlotCard } from './components/CityPlotCard';
import { DailyRewardModal, DaySummaryModal, GameOverModal, PauseModal } from './components/GameModals';
import { DrawerTab, HudOverlay } from './components/HudOverlay';
import { ManagementDrawers } from './components/ManagementDrawers';
import { TitleScreen } from './components/TitleScreen';
import { TutorialOverlay } from './components/TutorialOverlay';
import { MILESTONES } from './game/catalog';
import { WorldRenderer } from './game/renderer';
import { GameEngine } from './game/simulation';
import { GameStateSnapshot } from './game/types';

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab>('none');
  const [cameraMoved, setCameraMoved] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [casinoOpen, setCasinoOpen] = useState(false);

  if (!engineRef.current) engineRef.current = new GameEngine();
  if (!rendererRef.current) rendererRef.current = new WorldRenderer();

  const [snap, setSnap] = useState<GameStateSnapshot>(() => engineRef.current!.getSnapshot());

  useEffect(() => {
    const engine = engineRef.current!;
    const renderer = rendererRef.current!;
    engine.setSnapshotListener((next) => setSnap(next));

    let rafId = 0;
    let lastTime = performance.now();

    const getViewportSize = () => ({
      w: rootRef.current?.clientWidth || window.innerWidth,
      h: rootRef.current?.clientHeight || window.innerHeight,
    });

    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { w, h } = getViewportSize();
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
    };

    const tick = (now: number) => {
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;

      engine.step(rawDt);

      const canvas = canvasRef.current;
      if (canvas && engine.phase !== 'TITLE') {
        resizeCanvas();
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const { w, h } = getViewportSize();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderer.render(ctx, engine, w, h);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const onSaveTrigger = () => engine.saveGame();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('blur', onSaveTrigger);
    document.addEventListener('visibilitychange', onSaveTrigger);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('blur', onSaveTrigger);
      document.removeEventListener('visibilitychange', onSaveTrigger);
    };
  }, []);

  const gestureRef = useRef<{
    active: boolean;
    dragging: boolean;
    pinching: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    pinchDist: number | null;
  }>({
    active: false,
    dragging: false,
    pinching: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    pinchDist: null,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gestureRef.current.pinching) return;
    const engine = engineRef.current!;
    const canvas = canvasRef.current;
    gestureRef.current.active = true;
    gestureRef.current.dragging = false;
    gestureRef.current.startX = e.clientX;
    gestureRef.current.startY = e.clientY;
    gestureRef.current.lastX = e.clientX;
    gestureRef.current.lastY = e.clientY;
    if (engine.placementDraft && canvas) {
      const tile = rendererRef.current!.screenToGrid(e.clientX, e.clientY, canvas.getBoundingClientRect());
      if (tile) engine.movePlacementDraft(tile.gx, tile.gy);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current!;
    const engine = engineRef.current!;
    const tile = canvas ? renderer.screenToGrid(e.clientX, e.clientY, canvas.getBoundingClientRect()) : null;
    renderer.hoverTile = tile;
    const g = gestureRef.current;
    if (!g.active || g.pinching) return;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 10) g.dragging = true;
    if (engine.placementDraft) {
      // Smooth one-thumb ghost dragging across the build grid!
      if (tile) engine.movePlacementDraft(tile.gx, tile.gy);
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      return;
    }
    if (g.dragging) {
      const vw = rootRef.current?.clientWidth || window.innerWidth;
      const vh = rootRef.current?.clientHeight || window.innerHeight;
      if (engine.viewMode === 'city') {
        renderer.cityCamera.offsetX += e.clientX - g.lastX;
        renderer.cityCamera.offsetY += e.clientY - g.lastY;
        renderer.clampCityCamera(vw, vh);
      } else {
        renderer.camera.offsetX += e.clientX - g.lastX;
        renderer.camera.offsetY += e.clientY - g.lastY;
        renderer.clampCamera(vw, vh);
      }
      if (!cameraMoved) setCameraMoved(true);
    }
    g.lastX = e.clientX;
    g.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    const wasDragging = g.dragging;
    const wasPinching = g.pinching;
    g.active = false;
    g.dragging = false;
    if (!wasDragging && !wasPinching && canvasRef.current) {
      const engine = engineRef.current!;
      const rect = canvasRef.current.getBoundingClientRect();
      if (engine.viewMode === 'city') {
        const plot = rendererRef.current!.screenToCityPlot(e.clientX, e.clientY, rect);
        if (plot) {
          if (activeDrawer !== 'none') setActiveDrawer('none');
          engine.selectCityPlot(plot);
        } else {
          engine.selectCityPlot(null);
        }
        return;
      }
      const tile = rendererRef.current!.screenToGrid(e.clientX, e.clientY, rect);
      if (tile) {
        if (activeDrawer !== 'none') setActiveDrawer('none');
        engine.tryTileTap(tile.gx, tile.gy);
      } else {
        engine.clearSelection();
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      gestureRef.current.pinching = true;
      gestureRef.current.active = false;
      gestureRef.current.dragging = false;
      gestureRef.current.pinchDist = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const prev = gestureRef.current.pinchDist;
      if (prev && prev > 0) {
        const vw = rootRef.current?.clientWidth || window.innerWidth;
        const vh = rootRef.current?.clientHeight || window.innerHeight;
        const engine = engineRef.current!;
        if (engine.viewMode === 'city') {
          rendererRef.current!.cityCamera.zoom *= dist / prev;
          rendererRef.current!.clampCityCamera(vw, vh);
        } else {
          rendererRef.current!.camera.zoom *= dist / prev;
          rendererRef.current!.clampCamera(vw, vh);
        }
        if (!cameraMoved) setCameraMoved(true);
      }
      gestureRef.current.pinchDist = dist;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2) {
      gestureRef.current.pinchDist = null;
      gestureRef.current.pinching = false;
    }
  };

  const recenterCamera = () => {
    if (engineRef.current?.viewMode === 'city') {
      rendererRef.current?.resetCityCamera();
    } else {
      rendererRef.current?.resetCamera();
    }
    setCameraMoved(false);
  };

  const claimableGoals = MILESTONES.filter(
    (m) =>
      !snap.claimedMilestones.includes(m.id) &&
      engineRef.current!.getMilestoneProgress(m.metric) >= m.target
  ).length;

  return (
    <div ref={rootRef} className="relative h-full w-full overflow-hidden bg-[#231B14]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`absolute inset-0 block h-full w-full touch-none ${
          snap.phase === 'TITLE' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {snap.phase === 'TITLE' && (
        <TitleScreen
          hasSave={snap.hasSave}
          muted={snap.muted}
          onStartNew={() => {
            recenterCamera();
            setActiveDrawer('none');
            engineRef.current!.startNewGame();
            setDailyModalOpen(false);
          }}
          onContinue={() => {
            recenterCamera();
            setActiveDrawer('none');
            engineRef.current!.continueSavedGame();
            if (engineRef.current!.dailyClaimable) {
              setDailyModalOpen(true);
            }
          }}
          onToggleMute={() => engineRef.current!.toggleMute()}
        />
      )}

      {snap.phase !== 'TITLE' && (
        <>
          {snap.viewMode === 'city' && snap.selectedCityPlot && activeDrawer === 'none' && (
            <CityPlotCard
              snap={snap}
              plotId={snap.selectedCityPlot}
              onClose={() => engineRef.current!.selectCityPlot(null)}
              onEnter={(id) => {
                rendererRef.current?.resetCamera();
                setCameraMoved(false);
                engineRef.current!.enterProperty(id);
              }}
              onBuy={(id) => {
                const bought = engineRef.current!.buyCityPlot(id);
                if (bought) {
                  rendererRef.current?.resetCamera();
                  setCameraMoved(false);
                }
              }}
              onOpenCasino={() => {
                setActiveDrawer('none');
                engineRef.current!.selectCityPlot(null);
                setCasinoOpen(true);
              }}
            />
          )}

          <HudOverlay
            snap={snap}
            activeDrawer={activeDrawer}
            claimableGoals={claimableGoals}
            onSelectDrawer={setActiveDrawer}
            onSetFloor={(floor) => {
              rendererRef.current?.resetCamera();
              setCameraMoved(false);
              engineRef.current!.setFloor(floor);
            }}
            onToggleMap={() => {
              setCameraMoved(false);
              engineRef.current!.toggleMap();
            }}
            onJumpToPlot={(id) => {
              const vw = rootRef.current?.clientWidth || window.innerWidth;
              const vh = rootRef.current?.clientHeight || window.innerHeight;
              rendererRef.current?.centerCityOn(id, vw, vh);
              setCameraMoved(true);
              engineRef.current!.selectCityPlot(id);
            }}
            onOpenCasino={() => {
              setActiveDrawer('none');
              engineRef.current!.selectCityPlot(null);
              setCasinoOpen(true);
            }}
            onSetSpeed={(speed) => engineRef.current!.setSpeed(speed)}
            onTogglePause={() => engineRef.current!.togglePause()}
            onToggleMute={() => engineRef.current!.toggleMute()}
            onToggleLockdown={() => engineRef.current!.toggleLockdown()}
            onCancelPlacement={() => engineRef.current!.cancelPlacement()}
            onConfirmPlacement={() => engineRef.current!.confirmPlacementDraft()}
            onFlipDraft={() => engineRef.current!.flipPlacementDraft()}
            onShowTutorial={() => {
              setActiveDrawer('none');
              engineRef.current!.restartTutorial();
            }}
            onDismissLevelBanner={() => engineRef.current!.dismissLevelBanner()}
            onDismissToast={(id) => engineRef.current!.dismissToast(id)}
            onClearToasts={() => engineRef.current!.clearToasts()}
            onWaterAllPlants={() => engineRef.current!.waterAllPlants()}
            onFeedAllStaff={() => engineRef.current!.feedAllStaff()}
            onOpenDailyGift={() => setDailyModalOpen(true)}
            onStartShift={() => engineRef.current!.startNewShift()}
          />

          {snap.phase === 'PLAYING' && activeDrawer === 'none' && snap.tutorialStep >= 0 && (
            <TutorialOverlay
              step={snap.tutorialStep}
              businessName={snap.customization.customName}
              onNext={() => {
                recenterCamera();
                engineRef.current!.nextTutorialStep();
              }}
              onSkip={() => engineRef.current!.skipTutorial()}
            />
          )}

          {cameraMoved && activeDrawer === 'none' && (
            <button
              type="button"
              onClick={recenterCamera}
              aria-label="Recenter view"
              className="pointer-events-auto absolute right-3 bottom-[130px] z-20 flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 text-[#2B2118] shadow-[0_3px_0_rgba(43,33,24,0.85)] active:translate-y-0.5"
            >
              <LocateFixed className="h-5 w-5" />
            </button>
          )}

          <ManagementDrawers
            snap={snap}
            activeDrawer={activeDrawer}
            onCloseDrawer={() => setActiveDrawer('none')}
            onStartPlace={(t) => engineRef.current!.startPlacingStation(t)}
            onHireStaff={(r) => engineRef.current!.hireStaff(r)}
            onFireStaff={(id) => engineRef.current!.fireStaff(id)}
            onTrainStaff={(id) => engineRef.current!.trainStaff(id)}
            onRestStaff={(id) => engineRef.current!.restStaff(id)}
            onBuyPet={(id) => engineRef.current!.buyPet(id)}
            onBuyResearch={(id) => engineRef.current!.buyResearch(id)}
            onDispatchVan={(routeId, tier) => engineRef.current!.dispatchVan(routeId, tier)}
            onFulfillContract={() => engineRef.current!.fulfillContract()}
            onClaimMilestone={(id) => engineRef.current!.claimMilestone(id)}
            onSetRecipe={(tier) => engineRef.current!.setPreferredRecipe(tier)}
            onLaunder={(amt) => engineRef.current!.instantLaunder(amt)}
            onBoostStation={(uid) => engineRef.current!.boostStation(uid)}
            onRepairStation={(uid) => engineRef.current!.repairStation(uid)}
            onUpgradeStation={(uid) => engineRef.current!.upgradeStation(uid)}
            onFlipStation={(uid) => engineRef.current!.flipStation(uid)}
            onMoveStation={(uid) => engineRef.current!.startMovingStation(uid)}
            onSellStation={(uid) => engineRef.current!.sellStation(uid)}
            onInspectorAction={(action) => engineRef.current!.inspectorAction(action)}
            onSwitchBusiness={(id) => engineRef.current!.switchBusiness(id)}
            onBuyBusiness={(id) => engineRef.current!.buyBusiness(id)}
            onToggleMusic={() => engineRef.current!.toggleMusic()}
            onToggleReminders={() => engineRef.current!.toggleReminders()}
            onUpdateCustomization={(partial) => engineRef.current!.updateCustomization(partial)}
            onExpandFloor={(floor) => engineRef.current!.expandFloor(floor)}
            onWaterPlant={(uid) => engineRef.current!.waterPlant(uid)}
            onWaterAllPlants={() => engineRef.current!.waterAllPlants()}
            onFeedAllStaff={() => engineRef.current!.feedAllStaff()}
            onClearSelection={() => engineRef.current!.clearSelection()}
            onOpenCasino={() => {
              setActiveDrawer('none');
              engineRef.current!.selectCityPlot(null);
              setCasinoOpen(true);
            }}
            onSetFloor={(floor) => {
              rendererRef.current?.resetCamera();
              setCameraMoved(false);
              engineRef.current!.setFloor(floor);
            }}
            onSetDifficulty={(diff) => engineRef.current!.setDifficulty(diff)}
            onSelectRoom={(roomId) => engineRef.current!.selectRoom(roomId)}
            onResizeRoom={(roomId, dx, dy, dw, dh) => engineRef.current!.setRoomBounds(roomId, dx, dy, dw, dh)}
            onAddCustomRoom={() => engineRef.current!.addCustomRoom()}
            onDeleteRoom={(roomId) => engineRef.current!.deleteRoom(roomId)}
            onToggleRoomDoor={(roomId, side) => engineRef.current!.toggleRoomDoor(roomId, side)}
            onAutoFitRooms={() => engineRef.current!.autoFitRoomsToFloor()}
            onToggleOpenConcept={() => engineRef.current!.toggleOpenConcept()}
            onResetRoomLayout={() => engineRef.current!.resetRoomLayout()}
            getMilestoneProgress={(metric) => engineRef.current!.getMilestoneProgress(metric)}
          />
        </>
      )}

      {snap.phase !== 'TITLE' && casinoOpen && (
        <CasinoModal
          snap={snap}
          onClose={() => setCasinoOpen(false)}
          onSwapDirty={(amt) => engineRef.current!.swapDirtyAtCasino(amt)}
          onApplyResult={(w, p, g, e) => engineRef.current!.applyCasinoResult(w, p, g, e)}
        />
      )}

      {snap.phase === 'PLAYING' && dailyModalOpen && snap.dailyReward.claimable && snap.dailyReward.pendingOffer && (
        <DailyRewardModal
          offer={snap.dailyReward.pendingOffer}
          onClaim={() => {
            engineRef.current!.claimDailyReward();
            setDailyModalOpen(false);
          }}
          onClose={() => setDailyModalOpen(false)}
        />
      )}

      {snap.phase === 'PLAYING' && snap.daySummary && (
        <DaySummaryModal
          summary={snap.daySummary}
          onDismiss={() => engineRef.current!.dismissDaySummary()}
          onPrep={() => engineRef.current!.prepNextShift()}
        />
      )}

      {snap.phase === 'PAUSED' && (
        <PauseModal
          snap={snap}
          onResume={() => engineRef.current!.togglePause()}
          onSave={() => {
            engineRef.current!.saveGame();
            engineRef.current!.pushToast('Saved', 'Progress saved locally.', 'good');
            engineRef.current!.emitSnapshot();
          }}
          onToggleMute={() => engineRef.current!.toggleMute()}
          onToggleMusic={() => engineRef.current!.toggleMusic()}
          onToggleReminders={() => engineRef.current!.toggleReminders()}
          onSetWeather={(w) => engineRef.current!.setWeather(w)}
          onSetTimeOfDay={(time) => engineRef.current!.setTimeOfDay(time)}
          onSetDifficulty={(diff) => engineRef.current!.setDifficulty(diff)}
          onTitle={() => engineRef.current!.returnToTitle()}
          onRestart={() => {
            recenterCamera();
            setActiveDrawer('none');
            engineRef.current!.resetSaveAndRestart();
          }}
        />
      )}

      {snap.phase === 'GAME_OVER' && (
        <GameOverModal
          snap={snap}
          onRestart={() => {
            recenterCamera();
            setActiveDrawer('none');
            engineRef.current!.resetSaveAndRestart();
          }}
        />
      )}
    </div>
  );
}
