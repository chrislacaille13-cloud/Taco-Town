import {
  BUSINESS_CATALOG,
  CASINO_DEF,
  CITY_COLS,
  CITY_FRONTS_CATALOG,
  CITY_ROWS,
  EXPAND_COSTS,
  EXPAND_NAMES,
  FRONT_FLOOR_THEMES,
  LAB_FLOOR_THEMES,
  LAB_PROPERTY_CATALOG,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  PET_CATALOG,
  RECIPES,
  STATION_CATALOG,
  getFrontRoomsFor,
  getLabRoomsFor,
  unlockedBounds,
} from './catalog';
import { GameEngine } from './simulation';
import { BusinessId, CityFrontId, CityPlotId, Customer, FizzTier, Inspector, ItemKind, LabPropertyId, PetEntity, PlacedStation, PropertyId, RoomDef, StaffMember, StationTypeId } from './types';

export interface CameraState {
  offsetX: number;
  offsetY: number;
  zoom: number;
}

const INK = '#2B2118';

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function itemColor(kind: ItemKind | null): string {
  if (!kind) return '#CBD5E1';
  if (kind === 'taco') return '#E59A3D';
  if (kind === 'horchata') return '#EFE3CE';
  if (kind.endsWith('_mint')) return RECIPES.mint.color;
  if (kind.endsWith('_citrus')) return RECIPES.citrus.color;
  if (kind.endsWith('_grape')) return RECIPES.grape.color;
  if (kind.endsWith('_spice')) return RECIPES.spice.color;
  return '#CBD5E1';
}

export class WorldRenderer {
  private tileSize = 56;
  private originX = 0;
  private originY = 0;

  private cityTileSize = 22;
  private cityOriginX = 0;
  private cityOriginY = 0;

  public camera: CameraState = { offsetX: 0, offsetY: 0, zoom: 1 };
  public cityCamera: CameraState = { offsetX: 0, offsetY: 0, zoom: 1 };
  public hoverTile: { gx: number; gy: number } | null = null;

  public screenToGrid(clientX: number, clientY: number, rect: DOMRect): { gx: number; gy: number } | null {
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const ts = this.tileSize * this.camera.zoom;
    const ox = this.originX + this.camera.offsetX;
    const oy = this.originY + this.camera.offsetY;
    const gx = Math.floor((sx - ox) / ts);
    const gy = Math.floor((sy - oy) / ts);
    if (gx >= 0 && gy >= 0 && gx < MAX_GRID_COLS && gy < MAX_GRID_ROWS) return { gx, gy };
    return null;
  }

  public screenToCityPlot(clientX: number, clientY: number, rect: DOMRect): CityPlotId | null {
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const ts = this.cityTileSize * this.cityCamera.zoom;
    const ox = this.cityOriginX + this.cityCamera.offsetX;
    const oy = this.cityOriginY + this.cityCamera.offsetY;
    const cx = (sx - ox) / ts;
    const cy = (sy - oy) / ts;
    if (
      cx >= CASINO_DEF.cityX - 0.3 &&
      cx <= CASINO_DEF.cityX + CASINO_DEF.cityW + 0.3 &&
      cy >= CASINO_DEF.cityY - 0.6 &&
      cy <= CASINO_DEF.cityY + CASINO_DEF.cityH + 0.4
    ) {
      return 'casino';
    }
    for (const b of Object.values(BUSINESS_CATALOG)) {
      if (cx >= b.cityX - 0.3 && cx <= b.cityX + b.cityW + 0.3 && cy >= b.cityY - 0.6 && cy <= b.cityY + b.cityH + 0.4) {
        return b.id;
      }
    }
    for (const l of Object.values(LAB_PROPERTY_CATALOG)) {
      if (cx >= l.cityX - 0.3 && cx <= l.cityX + l.cityW + 0.3 && cy >= l.cityY - 0.6 && cy <= l.cityY + l.cityH + 0.4) {
        return l.id;
      }
    }
    for (const f of Object.values(CITY_FRONTS_CATALOG)) {
      if (cx >= f.cityX - 0.3 && cx <= f.cityX + f.cityW + 0.3 && cy >= f.cityY - 0.6 && cy <= f.cityY + f.cityH + 0.4) {
        return f.id;
      }
    }
    return null;
  }

  public centerCityOn(plotId: CityPlotId, width: number, height: number) {
    const def = plotId === 'casino'
      ? CASINO_DEF
      : plotId in BUSINESS_CATALOG
        ? BUSINESS_CATALOG[plotId as BusinessId]
        : plotId in LAB_PROPERTY_CATALOG
          ? LAB_PROPERTY_CATALOG[plotId as LabPropertyId]
          : CITY_FRONTS_CATALOG[plotId as CityFrontId];
    if (!def) return;
    const padW = Math.max(240, width - 20);
    const padH = Math.max(220, height - 180);
    const fitTs = Math.max(9, Math.min(26, Math.min(padW / CITY_COLS, padH / CITY_ROWS)));
    this.cityTileSize = fitTs;
    const zoom = Math.max(1.55, Math.min(2.4, this.cityCamera.zoom));
    this.cityCamera.zoom = zoom;
    const ts = fitTs * zoom;
    const baseOx = (width - CITY_COLS * ts) / 2;
    const baseOy = (height - CITY_ROWS * ts) / 2;
    const plotCx = def.cityX + def.cityW / 2;
    const plotCy = def.cityY + def.cityH / 2;
    this.cityCamera.offsetX = width / 2 - (baseOx + plotCx * ts);
    this.cityCamera.offsetY = height / 2 - (baseOy + plotCy * ts) - 18;
    this.clampCityCamera(width, height);
  }

  public clampCityCamera(width: number, height: number) {
    this.cityCamera.zoom = Math.max(0.75, Math.min(3.1, this.cityCamera.zoom));
    const ts = this.cityTileSize * this.cityCamera.zoom;
    const mapW = CITY_COLS * ts;
    const mapH = CITY_ROWS * ts;
    const maxShiftX = Math.max(width * 0.35, mapW * 0.56);
    const maxShiftY = Math.max(height * 0.3, mapH * 0.54);
    this.cityCamera.offsetX = Math.max(-maxShiftX, Math.min(maxShiftX, this.cityCamera.offsetX));
    this.cityCamera.offsetY = Math.max(-maxShiftY, Math.min(maxShiftY, this.cityCamera.offsetY));
  }

  public resetCityCamera() {
    this.cityCamera.offsetX = 0;
    this.cityCamera.offsetY = 0;
    this.cityCamera.zoom = 1;
  }

  public clampCamera(width: number, height: number) {
    this.camera.zoom = Math.max(0.85, Math.min(2.2, this.camera.zoom));
    const maxShiftX = width * 0.45 * this.camera.zoom;
    const maxShiftY = height * 0.38 * this.camera.zoom;
    this.camera.offsetX = Math.max(-maxShiftX, Math.min(maxShiftX, this.camera.offsetX));
    this.camera.offsetY = Math.max(-maxShiftY, Math.min(maxShiftY, this.camera.offsetY));
  }

  public resetCamera() {
    this.camera.offsetX = 0;
    this.camera.offsetY = 0;
    this.camera.zoom = 1;
  }

  public render(ctx: CanvasRenderingContext2D, engine: GameEngine, width: number, height: number) {
    if (engine.viewMode === 'city') {
      this.renderCity(ctx, engine, width, height);
      return;
    }

    const curLv = engine.floor === 'front' ? engine.frontExpandLevel : engine.labExpandLevel;
    const vis = unlockedBounds(Math.min(4, curLv + 1));
    const visCols = vis.cols;
    const visRows = vis.rows;

    const padX = width < 640 ? 10 : 54;
    const padYTop = width < 640 ? 112 : 98;
    const padYBot = width < 640 ? 148 : 132;
    const availW = Math.max(240, width - padX * 2);
    const availH = Math.max(220, height - padYTop - padYBot);
    const extraRows = engine.floor === 'front' ? 2.15 : 0.85;
    this.tileSize = Math.floor(Math.min(availW / (visCols + 0.4), availH / (visRows + extraRows)));
    this.tileSize = Math.max(22, Math.min(64, this.tileSize));

    const ts = this.tileSize * this.camera.zoom;
    const boardW = visCols * ts;
    const boardH = visRows * ts;
    this.originX = Math.floor((width - boardW) / 2);
    this.originY = Math.floor(padYTop + (availH - (boardH + (engine.floor === 'front' ? ts * 1.4 : ts * 0.25))) / 2);

    ctx.save();
    if (engine.shakeTime > 0) {
      const mag = engine.shakePower * (engine.shakeTime / 0.4);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // Dynamic Dawn / Day / Golden Sunset / Starry Night sky & subterranean earth backdrop
    if (engine.floor === 'front') {
      const dtTime = engine.dayTime;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      if (dtTime < 0.16) {
        sky.addColorStop(0, '#E99B87');
        sky.addColorStop(0.55, '#F2BE91');
        sky.addColorStop(1, '#D8A373');
      } else if (dtTime < 0.58) {
        sky.addColorStop(0, '#E9D2A8');
        sky.addColorStop(0.55, '#DFBA88');
        sky.addColorStop(1, '#CFA16F');
      } else if (dtTime < 0.74) {
        sky.addColorStop(0, '#C7726C');
        sky.addColorStop(0.5, '#E49B6A');
        sky.addColorStop(1, '#B87556');
      } else {
        sky.addColorStop(0, '#161936');
        sky.addColorStop(0.55, '#252447');
        sky.addColorStop(1, '#342A44');
      }
      ctx.fillStyle = sky;
    } else {
      const earth = ctx.createLinearGradient(0, 0, 0, height);
      earth.addColorStop(0, '#1B2027');
      earth.addColorStop(0.5, '#151920');
      earth.addColorStop(1, '#0F1318');
      ctx.fillStyle = earth;
    }
    ctx.fillRect(0, 0, width, height);

    const ox = this.originX + this.camera.offsetX;
    const oy = this.originY + this.camera.offsetY;

    const activeRooms = engine.getActiveRooms();
    const layoutKey = `${engine.floor}_${engine.getActivePropertyId()}`;
    const isOpenConcept = Boolean(engine.openConcept[layoutKey]);

    if (engine.floor === 'front') {
      this.drawFrontEnvironment(ctx, engine, ox, oy, ts, width, height);
      this.drawRoomFloorsAndWalls(ctx, activeRooms, ox, oy, ts, true, visCols, visRows, isOpenConcept);
    } else {
      this.drawLabEnvironment(ctx, engine, ox, oy, ts);
      this.drawRoomFloorsAndWalls(ctx, activeRooms, ox, oy, ts, false, visCols, visRows, isOpenConcept);
    }

    if (engine.selectedRoomId) {
      this.drawSelectedRoomHighlight(ctx, engine, activeRooms, ox, oy, ts);
    }

    // Locked blueprint expansion wings
    this.drawExpansionWings(ctx, engine, ox, oy, ts);

    if (engine.placementDraft) {
      this.drawBuildGrid(ctx, engine, ox, oy, ts);
    }

    const activePropId = engine.getActivePropertyId();

    // Floor-layer walkable decor pass (rugs rendered underneath stations & people!)
    for (const st of engine.stations) {
      if (st.floor !== engine.floor || st.propertyId !== activePropId || !STATION_CATALOG[st.type].walkable) continue;
      this.drawStation(ctx, engine, st, ox + st.gx * ts, oy + st.gy * ts, ts);
    }

    // Collect depth-sorted entities
    type DrawItem = { y: number; draw: () => void };
    const queue: DrawItem[] = [];

    for (const st of engine.stations) {
      if (st.floor !== engine.floor || st.propertyId !== activePropId || STATION_CATALOG[st.type].walkable) continue;
      // Hide original stationary sprite while actively dragging a move draft
      if (engine.placementDraft?.mode === 'move' && engine.placementDraft.movingStationId === st.uid) continue;
      queue.push({
        y: st.gy + 0.5,
        draw: () => this.drawStation(ctx, engine, st, ox + st.gx * ts, oy + st.gy * ts, ts),
      });
    }

    for (const m of engine.staff) {
      if (m.floor !== engine.floor || m.propertyId !== activePropId) continue;
      queue.push({
        y: m.y,
        draw: () => this.drawStaff(ctx, engine, m, ox + m.x * ts, oy + m.y * ts, ts),
      });
    }

    for (const pet of engine.pets) {
      if (pet.floor !== engine.floor || pet.propertyId !== activePropId) continue;
      queue.push({
        y: pet.y,
        draw: () => this.drawPet(ctx, engine, pet, ox + pet.x * ts, oy + pet.y * ts, ts),
      });
    }

    if (engine.floor === 'front') {
      for (const c of engine.customers) {
        queue.push({
          y: c.y,
          draw: () => this.drawCustomer(ctx, c, ox + c.x * ts, oy + c.y * ts, ts),
        });
      }
      if (engine.inspector) {
        queue.push({
          y: engine.inspector.y,
          draw: () => this.drawInspector(ctx, engine.inspector!, ox + engine.inspector!.x * ts, oy + engine.inspector!.y * ts, ts),
        });
      }
    }

    queue.sort((a, b) => a.y - b.y);
    for (const item of queue) item.draw();

    // Dedicated crisp HUD/UI overlays AFTER depth-sorted entities so labels & badges NEVER bury under props!
    for (const st of engine.stations) {
      if (st.floor !== engine.floor || st.propertyId !== activePropId || STATION_CATALOG[st.type].walkable) continue;
      if (engine.placementDraft?.mode === 'move' && engine.placementDraft.movingStationId === st.uid) continue;
      this.drawStationOverlays(ctx, engine, st, ox + st.gx * ts, oy + st.gy * ts, ts);
    }

    if (engine.customization.showRoomNames) {
      this.drawRoomLabels(ctx, engine, activeRooms, ox, oy, ts, engine.floor === 'front');
    }

    this.drawEntityOverlays(ctx, engine, activePropId, ox, oy, ts);

    // Subtle tutorial spotlight pulse on target machine!
    this.drawTutorialHighlight(ctx, engine, ox, oy, ts);

    // Draggable builder ghost with vivid green/red footprint & flip support
    if (engine.placementDraft) {
      const d = engine.placementDraft;
      const px = ox + d.gx * ts;
      const py = oy + d.gy * ts;
      const cx = px + ts / 2;
      const cy = py + ts / 2;
      const pulse = 0.72 + Math.sin(engine.clockSec * 7) * 0.22;
      ctx.save();
      ctx.fillStyle = d.valid ? 'rgba(16, 185, 129, 0.34)' : 'rgba(220, 38, 38, 0.38)';
      ctx.strokeStyle = d.valid ? '#10B981' : '#EF4444';
      ctx.lineWidth = 3;
      roundedRect(ctx, px + 1.5, py + 1.5, ts - 3, ts - 3, 9);
      ctx.fill();
      ctx.stroke();

      // Corner drag reticle ticks
      ctx.strokeStyle = d.valid ? `rgba(167, 243, 208, ${pulse})` : `rgba(254, 202, 202, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, py - ts * 0.14);
      ctx.lineTo(cx, py - ts * 0.04);
      ctx.moveTo(cx, py + ts * 1.04);
      ctx.lineTo(cx, py + ts * 1.14);
      ctx.moveTo(px - ts * 0.14, cy);
      ctx.lineTo(px - ts * 0.04, cy);
      ctx.moveTo(px + ts * 1.04, cy);
      ctx.lineTo(px + ts * 1.14, cy);
      ctx.stroke();

      ctx.translate(cx, cy);
      ctx.scale(d.flipped ? -1 : 1, 1);
      ctx.translate(-cx, -cy);
      ctx.globalAlpha = 0.85;
      this.drawStationArtwork(
        ctx,
        d.type,
        px,
        py,
        ts,
        0,
        engine.clockSec,
        engine.preferredRecipe,
        false,
        engine.customization.businessId,
        engine.activeLabId
      );
      ctx.restore();
    }

    this.drawParticles(ctx, engine, ox, oy, ts);
    this.drawAmbientLighting(ctx, engine, width, height, ox, oy, ts);
    this.drawWeatherFX(ctx, engine, width, height);
    this.drawFloatingTexts(ctx, engine, ox, oy, ts);

    ctx.restore();
  }

  private drawFrontEnvironment(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    ox: number,
    oy: number,
    ts: number,
    width: number,
    height: number
  ) {
    const biz = BUSINESS_CATALOG[engine.customization.businessId];
    const floorTheme = FRONT_FLOOR_THEMES[engine.customization.frontFloorTheme] || FRONT_FLOOR_THEMES.check_cream;
    const vis = unlockedBounds(Math.min(4, engine.frontExpandLevel + 1));
    const boardW = vis.cols * ts;
    const boardH = vis.rows * ts;
    const isNight = engine.dayTime > 0.7;
    const isDusk = engine.dayTime > 0.58;

    // Distant starry night sky + crescent moon & red-rock desert mesa silhouettes
    if (isNight) {
      ctx.save();
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 137 + 41) % Math.max(100, width));
        const sy = ((i * 73 + 19) % Math.max(60, Math.floor(oy + ts * 0.4)));
        const tw = 0.4 + Math.sin(engine.clockSec * 2.8 + i) * 0.45;
        ctx.fillStyle = `rgba(254, 249, 195, ${Math.max(0.15, tw)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3 === 0 ? 1.8 : 1.1), 0, Math.PI * 2);
        ctx.fill();
      }
      // Crescent moon top-right
      const mx = width - 48;
      const my = Math.max(36, oy - ts * 0.9);
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(mx, my, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181A36';
      ctx.beginPath();
      ctx.arc(mx + 5, my - 3, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Full-width layered red-rock desert mountain range & mesa horizon
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(24, 20, 48, 0.72)' : 'rgba(176, 108, 66, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, oy + ts * 1.4);
    ctx.lineTo(width * 0.08, oy - ts * 0.55);
    ctx.lineTo(width * 0.22, oy - ts * 0.55);
    ctx.lineTo(width * 0.34, oy + ts * 0.4);
    ctx.lineTo(width * 0.46, oy - ts * 0.85);
    ctx.lineTo(width * 0.62, oy - ts * 0.85);
    ctx.lineTo(width * 0.76, oy + ts * 0.2);
    ctx.lineTo(width * 0.88, oy - ts * 0.7);
    ctx.lineTo(width, oy + ts * 0.5);
    ctx.lineTo(width, oy + boardH + ts * 2.5);
    ctx.lineTo(0, oy + boardH + ts * 2.5);
    ctx.closePath();
    ctx.fill();

    // Utility poles + sagging power lines along the roadside desert edge
    const poleY = oy + boardH + ts * 0.45;
    ctx.strokeStyle = isNight ? 'rgba(15, 23, 42, 0.7)' : 'rgba(78, 52, 34, 0.45)';
    ctx.lineWidth = 1.4;
    const poleXs = [ox - ts * 5.2, ox - ts * 1.9, ox + boardW + ts * 1.9, ox + boardW + ts * 5.1];
    for (let i = 0; i < poleXs.length; i++) {
      const px = poleXs[i];
      ctx.fillStyle = '#5D4037';
      ctx.fillRect(px - 2, oy - ts * 0.7, 4, poleY - (oy - ts * 0.7));
      ctx.fillRect(px - ts * 0.22, oy - ts * 0.65, ts * 0.44, 3);
      if (i < poleXs.length - 1) {
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.16, oy - ts * 0.63);
        ctx.quadraticCurveTo((px + poleXs[i + 1]) / 2, oy - ts * 0.28, poleXs[i + 1] - ts * 0.16, oy - ts * 0.63);
        ctx.stroke();
      }
    }

    // Highway Billboard (top-right desert scrub)
    const bbX = ox + boardW + ts * 1.45;
    const bbY = oy - ts * 0.52;
    ctx.fillStyle = '#475569';
    ctx.fillRect(bbX + ts * 0.25, bbY + ts * 0.5, 4, ts * 0.75);
    ctx.fillRect(bbX + ts * 1.35, bbY + ts * 0.5, 4, ts * 0.75);
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#F5C451';
    ctx.lineWidth = 1.6;
    roundedRect(ctx, bbX, bbY, ts * 1.7, ts * 0.62, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5C451';
    ctx.font = `800 ${Math.max(4.5, ts * 0.125)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT 42 · HOT FOOD', bbX + ts * 0.85, bbY + ts * 0.31, ts * 1.5);
    ctx.restore();

    // === LEFT SCENERY: PAVED ASPHALT CUSTOMER PARKING LOT ===
    const lotX = ox - ts * 4.15;
    const lotY = oy + ts * 0.35;
    const lotW = ts * 3.85;
    const lotH = boardH - ts * 0.35;
    ctx.save();
    // Sidewalk apron connecting parking lot to main entrance
    ctx.fillStyle = isNight ? '#B9AE9A' : '#E6D8BF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundedRect(ctx, lotX - ts * 0.1, oy + boardH - ts * 0.08, lotW + ts * 0.6, ts * 0.65, 5);
    ctx.fill();
    ctx.stroke();

    // Asphalt parking deck + concrete curb
    ctx.fillStyle = isNight ? '#2B2E36' : '#3E424B';
    ctx.strokeStyle = '#1F2937';
    ctx.lineWidth = 2.2;
    roundedRect(ctx, lotX, lotY, lotW, lotH, 8);
    ctx.fill();
    ctx.stroke();

    // Concrete curb along top & west edges
    ctx.fillStyle = isNight ? '#64748B' : '#CBD5E1';
    roundedRect(ctx, lotX + 3, lotY + 3, lotW - 6, ts * 0.22, 3);
    ctx.fill();

    // Painted Parking Stalls (4 horizontal bays facing west sidewalk)
    const stallH = (lotH - ts * 0.75) / 4;
    for (let s = 0; s < 4; s++) {
      const sy = lotY + ts * 0.48 + s * stallH;
      const isVip = s === 3;
      ctx.strokeStyle = isVip ? '#38BDF8' : '#FACC15';
      ctx.lineWidth = Math.max(1.5, ts * 0.045);
      ctx.beginPath();
      ctx.moveTo(lotX + ts * 0.18, sy);
      ctx.lineTo(lotX + ts * 2.15, sy);
      ctx.stroke();
      // Concrete wheel stop bumper
      ctx.fillStyle = '#94A3B8';
      roundedRect(ctx, lotX + ts * 0.24, sy + stallH * 0.22, ts * 0.14, stallH * 0.56, 2);
      ctx.fill();
      if (isVip) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fillRect(lotX + ts * 0.42, sy + 3, ts * 1.65, stallH - 6);
        ctx.fillStyle = '#7DD3FC';
        ctx.font = `800 ${Math.max(6, Math.floor(ts * 0.14))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VIP', lotX + ts * 1.25, sy + stallH * 0.52);
      }
    }
    // Bottom stall closing line + entrance arrow
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.5, ts * 0.045);
    ctx.beginPath();
    ctx.moveTo(lotX + ts * 0.18, lotY + ts * 0.48 + 4 * stallH);
    ctx.lineTo(lotX + ts * 2.15, lotY + ts * 0.48 + 4 * stallH);
    ctx.stroke();

    // Drive-aisle painted directional arrow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    const arrowX = lotX + ts * 3.0;
    const arrowY = lotY + lotH * 0.52;
    ctx.beginPath();
    ctx.moveTo(arrowX, arrowY - ts * 0.28);
    ctx.lineTo(arrowX + ts * 0.22, arrowY);
    ctx.lineTo(arrowX + ts * 0.08, arrowY);
    ctx.lineTo(arrowX + ts * 0.08, arrowY + ts * 0.3);
    ctx.lineTo(arrowX - ts * 0.08, arrowY + ts * 0.3);
    ctx.lineTo(arrowX - ts * 0.08, arrowY);
    ctx.lineTo(arrowX - ts * 0.22, arrowY);
    ctx.closePath();
    ctx.fill();

    // Parked customer cars inside stalls 0, 1, 2
    const lotCars: Array<[number, string, boolean]> = [
      [0, '#D97B48', false],
      [1, '#4F8BB8', true],
      [2, '#E8C24E', false],
    ];
    for (const [slot, col, isPickup] of lotCars) {
      const cy = lotY + ts * 0.48 + (slot + 0.5) * stallH;
      const cx = lotX + ts * 1.24;
      const cw = ts * 1.48;
      const ch = Math.min(stallH * 0.62, ts * 0.62);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      roundedRect(ctx, cx - cw / 2 + 2, cy - ch / 2 + 3, cw, ch, ts * 0.12);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      roundedRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isPickup ? '#334155' : '#CFE8EF';
      roundedRect(ctx, cx - cw * (isPickup ? 0.34 : 0.26), cy - ch * 0.32, cw * (isPickup ? 0.38 : 0.52), ch * 0.64, ts * 0.06);
      ctx.fill();
      ctx.stroke();
    }

    // Glowing "P PARKING" pole sign + bike rack + waiting bench
    const pSignX = lotX + ts * 0.55;
    const pSignY = lotY - ts * 0.05;
    ctx.fillStyle = '#0284C7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    roundedRect(ctx, pSignX - ts * 0.48, pSignY - ts * 0.3, ts * 0.96, ts * 0.36, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.max(5, ts * 0.15)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P LOT', pSignX, pSignY - ts * 0.12, ts * 0.84);

    // Bike rack near storefront side
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    for (let b = 0; b < 3; b++) {
      const rx = lotX + ts * (2.55 + b * 0.28);
      ctx.beginPath();
      ctx.arc(rx, oy + boardH + ts * 0.16, ts * 0.1, Math.PI, 0);
      ctx.stroke();
    }

    // === RIGHT SCENERY: DELIVERY & SERVICE LOADING YARD ===
    const ydX = ox + boardW + ts * 0.28;
    const ydY = oy + ts * 0.45;
    const ydW = ts * 2.95;
    const ydH = boardH - ts * 0.45;
    // Brushed concrete pad
    ctx.fillStyle = isNight ? '#5C5852' : '#CFC5B4';
    ctx.strokeStyle = '#78716C';
    ctx.lineWidth = 2;
    roundedRect(ctx, ydX, ydY, ydW, ydH, 8);
    ctx.fill();
    ctx.stroke();
    // Diagonal hazard loading zone stripes at rear door
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
    ctx.lineWidth = Math.max(2, ts * 0.06);
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(ydX + ts * 0.2, ydY + ts * (0.4 + k * 0.45));
      ctx.lineTo(ydX + ts * 0.85, ydY + ts * (0.2 + k * 0.45));
      ctx.stroke();
    }
    // Green commercial dumpster
    ctx.fillStyle = '#15803D';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    roundedRect(ctx, ydX + ts * 1.65, ydY + ts * 0.35, ts * 1.0, ts * 0.95, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(ydX + ts * 1.72, ydY + ts * 0.42, ts * 0.86, ts * 0.32);
    // Exterior AC condenser with spinning fan
    const acX = ydX + ts * 0.55;
    const acY = ydY + ts * 2.65;
    ctx.fillStyle = '#94A3B8';
    roundedRect(ctx, acX - ts * 0.32, acY - ts * 0.32, ts * 0.64, ts * 0.64, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(acX, acY, ts * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    for (let b = 0; b < 3; b++) {
      const ang = engine.clockSec * 6 + (b * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(acX, acY);
      ctx.lineTo(acX + Math.cos(ang) * ts * 0.18, acY + Math.sin(ang) * ts * 0.18);
      ctx.stroke();
    }
    // Wooden pallets & supply crates
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#B45309';
    roundedRect(ctx, ydX + ts * 1.55, ydY + ts * 2.1, ts * 0.95, ts * 0.78, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D97706';
    roundedRect(ctx, ydX + ts * 1.65, ydY + ts * 2.2, ts * 0.38, ts * 0.36, 2);
    ctx.fill();
    ctx.stroke();
    roundedRect(ctx, ydX + ts * 2.08, ydY + ts * 2.38, ts * 0.34, ts * 0.34, 2);
    ctx.fill();
    ctx.stroke();
    // Parked Taco Town Delivery Box Van in service bay!
    const vanX = ydX + ts * 1.55;
    const vanY = ydY + ydH - ts * 1.35;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    roundedRect(ctx, vanX - ts * 0.9, vanY - ts * 0.42, ts * 1.9, ts * 0.96, 6);
    ctx.fill();
    ctx.fillStyle = '#FBF2E1';
    roundedRect(ctx, vanX - ts * 0.92, vanY - ts * 0.48, ts * 1.9, ts * 0.96, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = engine.customization.awningColor || '#D95334';
    ctx.fillRect(vanX - ts * 0.85, vanY - ts * 0.2, ts * 1.15, ts * 0.4);
    ctx.fillStyle = '#CFE8EF';
    roundedRect(ctx, vanX + ts * 0.44, vanY - ts * 0.36, ts * 0.42, ts * 0.72, 3);
    ctx.fill();
    ctx.stroke();
    // Yellow steel safety bollards
    for (const byOff of [0.35, 1.35]) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(ydX + ts * 0.2, ydY + ydH - ts * byOff, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Wild saguaro cacti & rolling desert tumbleweed!
    for (const [cxOff, cyOff] of [[lotX - ts * 0.75, oy + ts * 2.3], [ydX + ydW + ts * 0.65, oy + ts * 3.8]]) {
      ctx.fillStyle = '#3E7C47';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      roundedRect(ctx, cxOff - ts * 0.09, cyOff - ts * 0.45, ts * 0.18, ts * 0.58, 5);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, cxOff - ts * 0.24, cyOff - ts * 0.32, ts * 0.18, ts * 0.11, 4);
      ctx.fill();
      ctx.stroke();
    }
    const twX = ((engine.clockSec * 28) % (width + 120)) - 60;
    const twY = oy + boardH + ts * 2.25 + Math.abs(Math.sin(engine.clockSec * 5)) * -ts * 0.14;
    ctx.save();
    ctx.translate(twX, twY);
    ctx.rotate(engine.clockSec * 4.5);
    ctx.strokeStyle = '#92643B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, ts * 0.18, 0, Math.PI * 2);
    ctx.moveTo(-ts * 0.15, 0);
    ctx.lineTo(ts * 0.15, 0);
    ctx.moveTo(0, -ts * 0.15);
    ctx.lineTo(0, ts * 0.15);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Gentle drifting desert cloud shadows for realism & motion!
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(12, 10, 28, 0.14)' : 'rgba(105, 72, 42, 0.08)';
    for (let i = 0; i < 3; i++) {
      const cx = ((engine.clockSec * (14 + i * 5) + i * 320) % (width + 380)) - 190;
      const cy = height * (0.2 + i * 0.24);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 130 + i * 25, 45, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Swaying desert palm trees beside storefront
    this.drawPalmTree(ctx, lotX - ts * 0.35, oy + ts * 0.3, ts, engine.clockSec, 0);
    this.drawPalmTree(ctx, ox + boardW + ts * 2.9, oy + ts * 0.25, ts, engine.clockSec, 2.2);

    // Sidewalk apron with outdoor patio bistro & menu board
    ctx.fillStyle = isNight ? '#B9AE9A' : '#E6D8BF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    roundedRect(ctx, ox - ts * 0.45, oy + boardH - 2, boardW + ts * 0.9, ts * 0.6, 6);
    ctx.fill();
    ctx.stroke();

    // Sidewalk lamp posts framing the shopfront curb
    for (const lx of [ox - ts * 0.24, ox + boardW + ts * 0.24]) {
      const ly = oy + boardH + ts * 0.14;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(lx - ts * 0.05, ly - ts * 0.42, ts * 0.1, ts * 0.48);
      ctx.fillStyle = isDusk ? '#FEF08A' : '#F8FAFC';
      ctx.beginPath();
      ctx.arc(lx, ly - ts * 0.46, ts * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Highway & asphalt
    const roadY = oy + boardH + ts * 0.56;
    const roadH = ts * 1.48;
    ctx.fillStyle = '#4B4B4D';
    ctx.fillRect(0, roadY, width, roadH);
    ctx.fillStyle = '#363638';
    ctx.fillRect(0, roadY, width, 4);
    ctx.fillRect(0, roadY + roadH - 4, width, 4);

    // Painted parking stall lines near curb
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2;
    for (const slotX of [1.1, 3.1, 8.8, 10.8]) {
      ctx.beginPath();
      ctx.moveTo(ox + slotX * ts, roadY + 4);
      ctx.lineTo(ox + slotX * ts, roadY + roadH * 0.45);
      ctx.stroke();
    }

    // Center dashed yellow line
    ctx.save();
    ctx.strokeStyle = '#F2C14E';
    ctx.lineWidth = Math.max(2, ts * 0.06);
    ctx.setLineDash([ts * 0.5, ts * 0.42]);
    ctx.beginPath();
    ctx.moveTo(0, roadY + roadH / 2);
    ctx.lineTo(width, roadY + roadH / 2);
    ctx.stroke();
    ctx.restore();

    // Traffic + parked vintage cars (with headlights & red taillights at dusk/night!)
    for (const car of engine.cars) {
      const cx = ox + car.x * ts;
      const cy = roadY + (car.parkedSlot !== undefined ? roadH * 0.23 : car.lane === 0 ? roadH * 0.34 : roadH * 0.76);
      const cw = car.length * ts;
      const ch = ts * 0.48;
      ctx.save();
      if (isDusk && car.parkedSlot === undefined) {
        const dir = car.lane === 0 ? 1 : -1;
        ctx.fillStyle = 'rgba(255, 240, 175, 0.32)';
        ctx.beginPath();
        ctx.moveTo(cx + dir * cw * 0.5, cy - ch * 0.3);
        ctx.lineTo(cx + dir * cw * 1.55, cy - ch * 0.9);
        ctx.lineTo(cx + dir * cw * 1.55, cy + ch * 0.9);
        ctx.lineTo(cx + dir * cw * 0.5, cy + ch * 0.3);
        ctx.closePath();
        ctx.fill();
        // Red brake taillights
        ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
        ctx.beginPath();
        ctx.arc(cx - dir * cw * 0.52, cy - ch * 0.28, ts * 0.055, 0, Math.PI * 2);
        ctx.arc(cx - dir * cw * 0.52, cy + ch * 0.28, ts * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      roundedRect(ctx, cx - cw / 2 + 2, cy - ch / 2 + 4, cw, ch, ts * 0.14);
      ctx.fill();
      ctx.fillStyle = car.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      roundedRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, ts * 0.14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CFE8EF';
      roundedRect(ctx, cx - cw * 0.28, cy - ch * 0.34, cw * 0.56, ch * 0.68, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Building shell shadow
    ctx.fillStyle = 'rgba(43, 33, 24, 0.28)';
    roundedRect(ctx, ox - 8, oy - ts * 0.34 + 12, boardW + 24, boardH + ts * 0.36 + 4, 14);
    ctx.fill();

    // Exterior stucco shell using customizable wall paint color!
    ctx.fillStyle = engine.customization.wallColor || biz.primaryColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    roundedRect(ctx, ox - 10, oy - ts * 0.42, boardW + 20, boardH + ts * 0.42 + 8, 12);
    ctx.fill();
    ctx.stroke();

    // Striped awnings using player's custom awning color!
    const stripes = 12;
    const sw = boardW / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? engine.customization.awningColor : biz.awningB;
      ctx.fillRect(ox + i * sw, oy - ts * 0.38, sw + 0.5, ts * 0.36);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy - ts * 0.38, boardW, ts * 0.36);

    // Cozy twinkling cafe fairy bulbs strung along the storefront awning!
    for (let i = 0; i < 15; i++) {
      const bx = ox + (boardW * (i + 0.5)) / 15;
      const by = oy - ts * 0.03 + Math.sin(i * 1.4) * 1.8;
      const glow = 0.65 + Math.sin(engine.clockSec * 4 + i * 1.1) * 0.35;
      if (isDusk) {
        ctx.fillStyle = `rgba(254, 240, 138, ${glow * 0.45})`;
        ctx.beginPath();
        ctx.arc(bx, by, ts * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${glow})` : `rgba(253, 186, 116, ${glow})`;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2, ts * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle cozy kitchen chimney smoke wisps drifting up from roof
    for (let w = 0; w < 3; w++) {
      const sp = (engine.clockSec * 0.35 + w * 0.33) % 1;
      ctx.fillStyle = `rgba(255, 250, 242, ${(1 - sp) * 0.42})`;
      ctx.beginPath();
      ctx.arc(ox + ts * 1.6 + sp * ts * 0.6, oy - ts * 0.5 - sp * ts * 0.7, ts * (0.09 + sp * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }

    // Terracotta succulent planters outside entrance + wooden chalkboard A-frame + sidewalk umbrella bistro
    for (const pxOff of [4.55, 7.25]) {
      const px = ox + pxOff * ts;
      const py = oy + boardH + ts * 0.04;
      ctx.fillStyle = '#C2410C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      roundedRect(ctx, px - ts * 0.14, py, ts * 0.28, ts * 0.2, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4C9A5A';
      ctx.beginPath();
      ctx.arc(px, py - ts * 0.03, ts * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Sidewalk Chalkboard Menu Stand (left of door)
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    roundedRect(ctx, ox + 3.6 * ts, oy + boardH + ts * 0.06, ts * 0.34, ts * 0.32, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(ox + 3.65 * ts, oy + boardH + ts * 0.1, ts * 0.24, ts * 0.2);

    // Sidewalk Patio Bistro Table with Striped Umbrella (right sidewalk)
    if (vis.cols >= 10) {
      const ux = ox + 8.9 * ts;
      const uy = oy + boardH + ts * 0.22;
      ctx.fillStyle = biz.awningA;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ux, uy, ts * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBF2E1';
      ctx.beginPath();
      ctx.arc(ux, uy, ts * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing "OPEN" / "CLOSED" neon window badge near entrance
    ctx.save();
    const isPrep = engine.prepMode;
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = isPrep ? '#EF4444' : isDusk ? '#2CD4A7' : '#0F766E';
    ctx.lineWidth = 1.5;
    roundedRect(ctx, ox + 7.42 * ts, oy + boardH + ts * 0.06, ts * 0.88, ts * 0.24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isPrep ? '#F87171' : '#4CE0B3';
    ctx.font = `800 ${Math.max(4.5, ts * 0.11)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPrep ? 'CLOSED' : 'OPEN', ox + 7.86 * ts, oy + boardH + ts * 0.18, ts * 0.78);
    ctx.restore();

    // In Prep Mode: draw brass stanchion with velvet barrier across the entrance
    if (isPrep) {
      ctx.save();
      const doorX1 = ox + 5 * ts;
      const doorX2 = ox + 7 * ts;
      const barrierY = oy + boardH - ts * 0.08;
      ctx.fillStyle = '#EAB308';
      ctx.fillRect(doorX1 - 2, barrierY - ts * 0.35, 4, ts * 0.4);
      ctx.fillRect(doorX2 - 2, barrierY - ts * 0.35, 4, ts * 0.4);
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = Math.max(2, ts * 0.07);
      ctx.beginPath();
      ctx.moveTo(doorX1, barrierY - ts * 0.25);
      ctx.quadraticCurveTo((doorX1 + doorX2) / 2, barrierY - ts * 0.1, doorX2, barrierY - ts * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    // Floating storefront sign plate right above center (strictly zoom-scaled & clamped)
    const signTitleSz = Math.max(6.5, ts * 0.23);
    const signSubSz = Math.max(4.5, ts * 0.125);
    const signW = Math.min(boardW * 0.62, ts * 5.1);
    const signH = Math.max(ts * 0.56, signTitleSz + signSubSz + ts * 0.16);
    const signX = ox + boardW / 2 - signW / 2;
    const signY = oy - signH * 1.15;
    ctx.fillStyle = engine.customization.uniformColor;
    roundedRect(ctx, signX, signY, signW, signH, Math.max(4, ts * 0.16));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FBF2E1';
    ctx.font = `800 ${signTitleSz}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      engine.customization.customName.slice(0, 18).toUpperCase(),
      ox + boardW / 2,
      signY + signH * 0.36,
      signW - ts * 0.32
    );
    ctx.fillStyle = '#FDE68A';
    ctx.font = `700 ${signSubSz}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(
      `${biz.perkShort} · ${biz.foodPlural} & ${biz.drinkLabel}`,
      ox + boardW / 2,
      signY + signH * 0.74,
      signW - ts * 0.32
    );

    // Customizable checkered floor tiles across visible lot bounds
    for (let gy = 0; gy < vis.rows; gy++) {
      for (let gx = 0; gx < vis.cols; gx++) {
        const alt = (gx + gy) % 2 === 0;
        if (gy <= 2 && gx < 6) {
          ctx.fillStyle = alt ? floorTheme.kitchenA : floorTheme.kitchenB;
        } else {
          ctx.fillStyle = alt ? floorTheme.a : floorTheme.b;
        }
        ctx.fillRect(ox + gx * ts, oy + gy * ts, ts, ts);
      }
    }

    // Subtle tile seams
    ctx.strokeStyle = 'rgba(43, 33, 24, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 1; gx < vis.cols; gx++) {
      ctx.beginPath();
      ctx.moveTo(ox + gx * ts, oy);
      ctx.lineTo(ox + gx * ts, oy + boardH);
      ctx.stroke();
    }
    for (let gy = 1; gy < vis.rows; gy++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + gy * ts);
      ctx.lineTo(ox + boardW, oy + gy * ts);
      ctx.stroke();
    }

    if (isPrep) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fillRect(ox, oy, boardW, boardH);
    }

    // Welcome mat
    const matX = ox + 5 * ts;
    const matY = oy + 7.7 * ts;
    ctx.fillStyle = engine.customization.uniformColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundedRect(ctx, matX + ts * 0.1, matY, ts * 1.8, ts * 0.42, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF1DF';
    ctx.font = `700 ${Math.max(5.5, ts * 0.16)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(biz.signWord, matX + ts, matY + ts * 0.21, ts * 1.55);

    // Police cruiser siren outside
    if (engine.inspector && engine.inspector.kind === 'police' && engine.inspector.state !== 'leaving') {
      const flash = Math.sin(engine.clockSec * 14) > 0;
      const cx = ox + 5.2 * ts;
      const cy = roadY + roadH * 0.26;
      ctx.save();
      ctx.fillStyle = flash ? 'rgba(239, 68, 68, 0.42)' : 'rgba(59, 130, 246, 0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F1F5F9';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      roundedRect(ctx, cx - ts * 0.9, cy - ts * 0.26, ts * 1.8, ts * 0.52, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      roundedRect(ctx, cx - ts * 0.32, cy - ts * 0.24, ts * 0.64, ts * 0.48, 4);
      ctx.fill();
      ctx.fillStyle = flash ? '#EF4444' : '#3B82F6';
      ctx.beginPath();
      ctx.arc(cx - ts * 0.1, cy, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash ? '#3B82F6' : '#EF4444';
      ctx.beginPath();
      ctx.arc(cx + ts * 0.1, cy, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.strokeRect(ox, oy, boardW, boardH);
  }

  private drawPalmTree(ctx: CanvasRenderingContext2D, x: number, y: number, ts: number, clock: number, phase: number) {
    const sway = Math.sin(clock * 1.6 + phase) * 3;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(x + 4, y + ts * 0.12, ts * 0.35, ts * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillStyle = '#6D4C41';
    ctx.beginPath();
    ctx.arc(x, y, ts * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6 + sway * 0.03;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = i % 2 === 0 ? '#4E8C4F' : '#3B723E';
      ctx.beginPath();
      ctx.ellipse(ts * 0.28, 0, ts * 0.28, ts * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawLabEnvironment(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    const labDef = LAB_PROPERTY_CATALOG[engine.activeLabId];
    const theme = LAB_FLOOR_THEMES[engine.customization.labFloorTheme] || LAB_FLOOR_THEMES.concrete;
    const useCustomTheme = engine.customization.labFloorTheme !== 'concrete';
    const tileA = useCustomTheme ? theme.a : labDef.floorColorA;
    const tileB = useCustomTheme ? theme.b : labDef.floorColorB;
    const vis = unlockedBounds(Math.min(4, engine.labExpandLevel + 1));
    const boardW = vis.cols * ts;
    const boardH = vis.rows * ts;

    // Subterranean excavated cavern strata, steel retaining beams, hazmat alcove & HVAC manifolds
    ctx.save();
    ctx.fillStyle = '#241D19';
    roundedRect(ctx, ox - ts * 2.6, oy - ts * 0.85, boardW + ts * 5.2, boardH + ts * 1.65, 22);
    ctx.fill();
    // Geological rock strata bands
    ctx.fillStyle = '#352A23';
    ctx.fillRect(ox - ts * 2.5, oy + ts * 0.3, boardW + ts * 5.0, ts * 0.5);
    ctx.fillStyle = '#2F2520';
    ctx.fillRect(ox - ts * 2.5, oy + boardH * 0.42, boardW + ts * 5.0, ts * 0.48);
    ctx.fillStyle = '#3B2D24';
    ctx.fillRect(ox - ts * 2.5, oy + boardH - ts * 0.7, boardW + ts * 5.0, ts * 0.55);

    // Timber & Steel I-beam retaining pillars flanking cavern
    ctx.fillStyle = '#475569';
    for (const bx of [ox - ts * 2.2, ox - ts * 0.65, ox + boardW + ts * 0.48, ox + boardW + ts * 2.02]) {
      ctx.fillRect(bx, oy - ts * 0.55, ts * 0.18, boardH + ts * 1.0);
    }

    // Left Cavern Alcove: Hazmat Chemical Drums & Wooden Pallets
    const hazX = ox - ts * 2.05;
    const hazY = oy + ts * 1.5;
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.5;
    roundedRect(ctx, hazX, hazY, ts * 1.15, ts * 1.8, 4);
    ctx.fill();
    ctx.stroke();
    for (const [dx, dy, dc] of [
      [hazX + ts * 0.34, hazY + ts * 0.42, labDef.accent],
      [hazX + ts * 0.82, hazY + ts * 0.42, '#F59E0B'],
      [hazX + ts * 0.36, hazY + ts * 1.18, '#38BDF8'],
      [hazX + ts * 0.82, hazY + ts * 1.18, labDef.accent],
    ] as Array<[number, number, string]>) {
      ctx.fillStyle = dc;
      ctx.beginPath();
      ctx.arc(dx, dy, ts * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Right Cavern Alcove: High-Pressure Boiler Tank & Emergency Access Ladder
    const boilX = ox + boardW + ts * 0.9;
    const boilY = oy + ts * 1.4;
    ctx.fillStyle = '#334155';
    roundedRect(ctx, boilX, boilY, ts * 1.1, ts * 2.1, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(boilX + ts * 0.55, boilY + ts * 0.55, ts * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = engine.lockdown ? '#F59E0B' : '#2CD4A7';
    ctx.beginPath();
    ctx.arc(boilX + ts * 0.55, boilY + ts * 1.35, ts * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Glowing mineral crystal pockets embedded in cavern walls
    for (const [rx, ry, col] of [
      [ox - ts * 1.65, oy + ts * 5.2, labDef.accent],
      [ox - ts * 1.25, oy + ts * 6.3, '#64748B'],
      [ox + boardW + ts * 1.55, oy + ts * 5.4, labDef.accent],
      [ox + boardW + ts * 1.15, oy + ts * 6.5, '#64748B'],
    ] as Array<[number, number, string]>) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(rx, ry, ts * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sidewall vertical copper/conduit pipes & spinning ventilation fans
    for (const sideX of [ox - ts * 0.42, ox + boardW + ts * 0.42]) {
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = Math.max(3, ts * 0.1);
      ctx.beginPath();
      ctx.moveTo(sideX, oy + ts * 0.4);
      ctx.lineTo(sideX, oy + boardH - ts * 0.4);
      ctx.stroke();
      const fanY = oy + boardH * 0.5;
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(sideX, fanY, ts * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      for (let b = 0; b < 3; b++) {
        const ang = engine.clockSec * (engine.lockdown ? 0.5 : 4.2) + (b * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(sideX, fanY);
        ctx.lineTo(sideX + Math.cos(ang) * ts * 0.2, fanY + Math.sin(ang) * ts * 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.fillStyle = labDef.wallColor;
    ctx.strokeStyle = '#0F141A';
    ctx.lineWidth = 3.5;
    roundedRect(ctx, ox - 12, oy - ts * 0.42, boardW + 24, boardH + ts * 0.42 + 12, 12);
    ctx.fill();
    ctx.stroke();

    // Lab Banner showing unique name + product chain (strictly zoom-scaled & clamped)
    const labFont = Math.max(6, ts * 0.185);
    const bW = Math.min(boardW * 0.78, ts * 8.2);
    const bH = Math.max(ts * 0.42, labFont + ts * 0.18);
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = labDef.accent;
    ctx.lineWidth = 2;
    roundedRect(ctx, ox + boardW / 2 - bW / 2, oy - bH * 1.25, bW, bH, Math.max(4, ts * 0.14));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = labDef.accent;
    ctx.font = `800 ${labFont}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `${labDef.name.toUpperCase()}  ·  ${labDef.productChain[0]} → ${labDef.productChain[1]} → ${labDef.productChain[2]}`,
      ox + boardW / 2,
      oy - bH * 0.75,
      bW - ts * 0.36
    );

    // Distinct per-lab floor tiles
    for (let gy = 0; gy < vis.rows; gy++) {
      for (let gx = 0; gx < vis.cols; gx++) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? tileA : tileB;
        ctx.fillRect(ox + gx * ts, oy + gy * ts, ts, ts);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + gx * ts, oy + gy * ts, ts, ts);
      }
    }

    // Animated overhead pipe colored by the active lab's product!
    const pipeY = oy + 2.45 * ts;
    ctx.strokeStyle = 'rgba(184, 115, 68, 0.55)';
    ctx.lineWidth = Math.max(4, ts * 0.12);
    ctx.beginPath();
    ctx.moveTo(ox + 0.9 * ts, pipeY);
    ctx.lineTo(ox + 10.5 * ts, pipeY);
    ctx.stroke();

    if (!engine.lockdown) {
      ctx.fillStyle = labDef.accent;
      for (let d = 0; d < 7; d++) {
        const progress = (engine.clockSec * 0.3 + d / 7) % 1;
        const dx = ox + (0.9 + progress * 9.6) * ts;
        ctx.beginPath();
        ctx.arc(dx, pipeY, Math.max(2.5, ts * 0.068), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Overhead strip glow tinted by lab accent
    ctx.strokeStyle = engine.lockdown ? 'rgba(245, 158, 11, 0.5)' : `${labDef.accent}66`;
    ctx.lineWidth = Math.max(2, ts * 0.07);
    ctx.beginPath();
    ctx.moveTo(ox + ts, oy - ts * 0.08);
    ctx.lineTo(ox + boardW - ts, oy - ts * 0.08);
    ctx.stroke();

    // Sweeping Security Camera vision cone if built in this lab
    const cam = engine.stations.find((s) => s.propertyId === engine.activeLabId && s.type === 'security_cam' && !s.broken);
    if (cam) {
      const cx = ox + (cam.gx + 0.5) * ts;
      const cy = oy + (cam.gy + 0.5) * ts;
      const sweep = Math.PI + Math.sin(engine.clockSec * 1.1) * 0.45;
      ctx.save();
      ctx.fillStyle = 'rgba(96, 165, 250, 0.13)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, ts * 2.7, sweep - 0.35, sweep + 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Hazard stripe ring dynamically placed around this lab's Cargo Lift
    const lift = engine.stations.find((s) => s.floor === 'lab' && s.propertyId === engine.activeLabId && s.type === 'cargo_lift');
    if (lift) {
      ctx.strokeStyle = '#F2B84B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ox + lift.gx * ts - 2, oy + lift.gy * ts - 2, ts + 4, ts + 4);
    }

    if (engine.lockdown || engine.prepMode) {
      const pulse = 0.16 + Math.sin(engine.clockSec * 4) * 0.08;
      ctx.fillStyle = engine.prepMode ? `rgba(30, 138, 130, ${pulse})` : `rgba(245, 158, 11, ${pulse})`;
      ctx.fillRect(ox, oy, boardW, boardH);
    }

    ctx.strokeStyle = '#0F141A';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ox, oy, boardW, boardH);
  }

  private drawRoomFloorsAndWalls(
    ctx: CanvasRenderingContext2D,
    rooms: RoomDef[],
    ox: number,
    oy: number,
    ts: number,
    isFront: boolean,
    visCols: number,
    visRows: number,
    isOpenConcept: boolean
  ) {
    for (const r of rooms) {
      const rx = ox + r.x * ts;
      const ry = oy + r.y * ts;
      const rw = r.w * ts;
      const rh = r.h * ts;

      // Subtle room floor tint
      ctx.fillStyle = r.tint;
      ctx.fillRect(rx, ry, rw, rh);

      if (isOpenConcept) continue;

      // Partition walls with real doorway gaps!
      ctx.save();
      ctx.strokeStyle = isFront ? 'rgba(90, 62, 42, 0.62)' : 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = Math.max(2, ts * 0.09);
      ctx.lineCap = 'round';

      const drawWallEdge = (side: 'top' | 'bottom' | 'left' | 'right', len: number) => {
        const doors = r.doors.filter((d) => d.side === side).sort((a, b) => a.offset - b.offset);
        let cur = 0;
        for (const d of doors) {
          if (d.offset > cur) this.wallSeg(ctx, side, rx, ry, rw, rh, ts, cur, d.offset);
          cur = Math.max(cur, d.offset + d.width);
        }
        if (cur < len) this.wallSeg(ctx, side, rx, ry, rw, rh, ts, cur, len);
      };

      if (r.y > 0) drawWallEdge('top', r.w);
      if (r.x > 0) drawWallEdge('left', r.h);
      if (r.y + r.h < visRows) drawWallEdge('bottom', r.w);
      if (r.x + r.w < visCols) drawWallEdge('right', r.h);
      ctx.restore();
    }
  }

  private drawRoomLabels(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    rooms: RoomDef[],
    ox: number,
    oy: number,
    ts: number,
    isFront: boolean
  ) {
    if (ts < 22) return;
    const activePid = engine.getActivePropertyId(isFront ? 'front' : 'lab');
    const floorKey = isFront ? 'front' : 'lab';
    const hasProp = (gx: number, gy: number) =>
      engine.stations.some(
        (s) => s.floor === floorKey && s.propertyId === activePid && s.gx === gx && s.gy === gy && !STATION_CATALOG[s.type].walkable
      );

    ctx.save();
    const fontSize = Math.max(6, Math.min(13, ts * 0.14));
    const padX = Math.max(4, ts * 0.1);
    const pillH = fontSize + Math.max(4, ts * 0.1);
    ctx.font = `800 ${fontSize}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (const r of rooms) {
      let anchorCol = r.x;
      let anchorRow = r.y;
      let foundOpen = false;
      for (let gx = r.x; gx < r.x + r.w; gx++) {
        if (!hasProp(gx, r.y)) {
          anchorCol = gx;
          anchorRow = r.y;
          foundOpen = true;
          break;
        }
      }
      if (!foundOpen && r.h >= 2) {
        for (let gx = r.x; gx < r.x + r.w; gx++) {
          if (!hasProp(gx, r.y + r.h - 1)) {
            anchorCol = gx;
            anchorRow = r.y + r.h - 1;
            foundOpen = true;
            break;
          }
        }
      }

      const rx = ox + r.x * ts;
      const rw = r.w * ts;
      const roomRight = rx + rw - 3;
      const measuredW = ctx.measureText(r.name).width + padX * 2;
      let baseX = foundOpen ? ox + anchorCol * ts + 3 : rx + 3;
      if (roomRight - baseX < Math.min(rw - 6, measuredW)) {
        baseX = rx + 3;
      }
      const maxAvailW = Math.max(12, roomRight - baseX);
      const pillW = Math.min(maxAvailW, measuredW);
      const baseY = foundOpen && anchorRow !== r.y
        ? oy + (anchorRow + 1) * ts - pillH - 3
        : oy + (foundOpen ? anchorRow : r.y) * ts + 3;

      ctx.fillStyle = isFront ? 'rgba(251, 242, 225, 0.92)' : 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = isFront ? 'rgba(90, 62, 42, 0.28)' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      roundedRect(ctx, baseX, baseY, pillW, pillH, Math.max(3, ts * 0.08));
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = r.labelColor;
      ctx.fillText(r.name, baseX + padX, baseY + pillH / 2 + 0.5, Math.max(4, pillW - padX * 2));
    }
    ctx.restore();
  }

  private drawSelectedRoomHighlight(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    rooms: RoomDef[],
    ox: number,
    oy: number,
    ts: number
  ) {
    const sel = rooms.find((r) => r.id === engine.selectedRoomId);
    if (!sel) return;
    const rx = ox + sel.x * ts;
    const ry = oy + sel.y * ts;
    const rw = sel.w * ts;
    const rh = sel.h * ts;

    ctx.save();
    // Glowing animated dashed boundary
    const dashOffset = (engine.clockSec * 14) % 14;
    ctx.strokeStyle = '#F5C451';
    ctx.lineWidth = Math.max(3, ts * 0.1);
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -dashOffset;
    ctx.strokeRect(rx, ry, rw, rh);

    // Subtle soft fill
    ctx.fillStyle = 'rgba(245, 196, 81, 0.13)';
    ctx.fillRect(rx, ry, rw, rh);

    // Corner grab handles
    ctx.setLineDash([]);
    ctx.fillStyle = '#F5C451';
    ctx.strokeStyle = '#2B2118';
    ctx.lineWidth = 1.5;
    const hSz = Math.max(5, ts * 0.16);
    for (const [cx, cy] of [
      [rx, ry],
      [rx + rw, ry],
      [rx, ry + rh],
      [rx + rw, ry + rh],
    ]) {
      ctx.fillRect(cx - hSz / 2, cy - hSz / 2, hSz, hSz);
      ctx.strokeRect(cx - hSz / 2, cy - hSz / 2, hSz, hSz);
    }

    // Floating dimension callout tag
    const tagText = `${sel.name} · ${sel.w}×${sel.h} (at ${sel.x},${sel.y})`;
    ctx.font = `800 ${Math.max(8, ts * 0.18)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tagW = ctx.measureText(tagText).width + 16;
    const tagH = Math.max(16, ts * 0.32);
    const tagX = rx + rw / 2;
    const tagY = Math.max(oy + ts * 0.3, ry - tagH * 0.7);

    ctx.fillStyle = '#2B2118';
    roundedRect(ctx, tagX - tagW / 2, tagY - tagH / 2, tagW, tagH, 6);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.fillText(tagText, tagX, tagY);
    ctx.restore();
  }

  private wallSeg(
    ctx: CanvasRenderingContext2D,
    side: 'top' | 'bottom' | 'left' | 'right',
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    ts: number,
    from: number,
    to: number
  ) {
    ctx.beginPath();
    if (side === 'top') {
      ctx.moveTo(rx + from * ts, ry);
      ctx.lineTo(rx + to * ts, ry);
    } else if (side === 'bottom') {
      ctx.moveTo(rx + from * ts, ry + rh);
      ctx.lineTo(rx + to * ts, ry + rh);
    } else if (side === 'left') {
      ctx.moveTo(rx, ry + from * ts);
      ctx.lineTo(rx, ry + to * ts);
    } else {
      ctx.moveTo(rx + rw, ry + from * ts);
      ctx.lineTo(rx + rw, ry + to * ts);
    }
    ctx.stroke();
  }

  private drawTutorialHighlight(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    if (engine.tutorialStep < 0) return;
    const activePid = engine.getActivePropertyId();
    let target: PlacedStation | undefined;
    if (engine.tutorialStep === 0 && engine.floor === 'front') target = engine.stations.find((s) => s.propertyId === activePid && s.type === 'taco_griddle');
    if (engine.tutorialStep === 1 && engine.floor === 'front') target = engine.stations.find((s) => s.propertyId === activePid && s.type === 'cash_register');
    if (engine.tutorialStep === 4 && engine.floor === 'lab') target = engine.stations.find((s) => s.propertyId === activePid && s.type.startsWith('planter_'));
    if (!target) return;

    const pulse = 0.5 + Math.sin(engine.clockSec * 6) * 0.4;
    ctx.save();
    ctx.strokeStyle = `rgba(245, 196, 81, ${pulse + 0.2})`;
    ctx.lineWidth = 4;
    roundedRect(ctx, ox + target.gx * ts - 3, oy + target.gy * ts - 3, ts + 6, ts + 6, 12);
    ctx.stroke();
    ctx.restore();
  }

  private drawExpansionWings(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    const curLv = engine.floor === 'front' ? engine.frontExpandLevel : engine.labExpandLevel;
    if (curLv >= 4) return;
    const bounds = engine.getFloorBounds(engine.floor);
    const next = unlockedBounds(curLv + 1);
    const isFront = engine.floor === 'front';
    const nextLabel = EXPAND_NAMES[curLv + 1];
    const cost = EXPAND_COSTS[curLv + 1];

    // Show ONLY the single next unbought wing!
    if (next.cols > bounds.cols) {
      const ex = ox + bounds.cols * ts;
      const ey = oy;
      const ew = (next.cols - bounds.cols) * ts;
      const eh = bounds.rows * ts;
      ctx.save();
      ctx.fillStyle = isFront ? 'rgba(43, 33, 24, 0.44)' : 'rgba(2, 6, 23, 0.64)';
      ctx.fillRect(ex, ey, ew, eh);
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(ex + 2, ey + 2, ew - 4, eh - 4);
      ctx.setLineDash([]);
      ctx.fillStyle = '#F5C451';
      ctx.font = `800 ${Math.max(7, ts * 0.22)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nextLabel.split(' (')[0], ex + ew / 2, ey + eh / 2 - ts * 0.22, ew - 8);
      ctx.fillStyle = '#FAF1DF';
      ctx.font = `700 ${Math.max(6.5, ts * 0.2)}px "JetBrains Mono", monospace`;
      ctx.fillText(`$${cost}`, ex + ew / 2, ey + eh / 2 + ts * 0.22, ew - 8);
      ctx.restore();
    } else if (next.rows > bounds.rows) {
      const sx = ox;
      const sy = oy + bounds.rows * ts;
      const sw = bounds.cols * ts;
      const sh = (next.rows - bounds.rows) * ts;
      ctx.save();
      ctx.fillStyle = isFront ? 'rgba(43, 33, 24, 0.44)' : 'rgba(2, 6, 23, 0.64)';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(sx + 2, sy + 2, sw - 4, sh - 4);
      ctx.setLineDash([]);
      ctx.fillStyle = '#F5C451';
      ctx.font = `800 ${Math.max(7.5, ts * 0.23)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${nextLabel} · $${cost}`, sx + sw / 2, sy + sh / 2, sw - 12);
      ctx.restore();
    }
  }

  private drawBuildGrid(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    const bounds = engine.getFloorBounds(engine.floor);
    const d = engine.placementDraft;
    ctx.save();
    for (let gy = 0; gy < bounds.rows; gy++) {
      for (let gx = 0; gx < bounds.cols; gx++) {
        const blocked = engine.isTileBlockedForBuild(engine.floor, gx, gy, d?.movingStationId, d?.type);
        ctx.fillStyle = blocked ? 'rgba(220, 38, 38, 0.09)' : 'rgba(44, 212, 167, 0.14)';
        ctx.fillRect(ox + gx * ts + 1, oy + gy * ts + 1, ts - 2, ts - 2);
      }
    }
    ctx.restore();
  }

  private drawStation(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    st: PlacedStation,
    px: number,
    py: number,
    ts: number
  ) {
    const selected = engine.selectedStationId === st.uid;
    const pulse = st.pulseTimer > 0 ? 1 + Math.sin((st.pulseTimer / 0.4) * Math.PI) * 0.09 : 1;
    const cx = px + ts / 2;
    const cy = py + ts / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse * (st.flipped ? -1 : 1), pulse);
    ctx.translate(-cx, -cy);

    if (selected) {
      ctx.strokeStyle = '#F2B84B';
      ctx.lineWidth = 3;
      roundedRect(ctx, px + 1, py + 1, ts - 2, ts - 2, 10);
      ctx.stroke();
    }

    if (st.type === 'hydro_lamp' && !engine.lockdown && !st.broken) {
      const grad = ctx.createRadialGradient(cx, cy, ts * 0.15, cx, cy, ts * 1.7);
      grad.addColorStop(0, 'rgba(255, 224, 120, 0.34)');
      grad.addColorStop(1, 'rgba(255, 224, 120, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    if (st.type === 'sprinkler' && !engine.lockdown && !st.broken) {
      const mistR = ts * (0.4 + ((engine.clockSec * 0.8) % 1) * 1.1);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, mistR, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!STATION_CATALOG[st.type].walkable) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      roundedRect(ctx, px + ts * 0.1, py + ts * 0.2, ts * 0.84, ts * 0.72, ts * 0.14);
      ctx.fill();
    }

    const rawTier = st.inputKind || st.outputKind || engine.preferredRecipe;
    const tier: FizzTier =
      rawTier.includes('spice') ? 'spice' :
      rawTier.includes('grape') ? 'grape' :
      rawTier.includes('citrus') ? 'citrus' : 'mint';

    this.drawStationArtwork(
      ctx,
      st.type,
      px,
      py,
      ts,
      st.progress,
      engine.clockSec,
      tier,
      st.broken,
      engine.customization.businessId,
      engine.activeLabId
    );

    if (st.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${st.flashTimer * 2.5})`;
      roundedRect(ctx, px + ts * 0.08, py + ts * 0.08, ts * 0.84, ts * 0.84, ts * 0.14);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawStationOverlays(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    st: PlacedStation,
    px: number,
    py: number,
    ts: number
  ) {
    const cx = px + ts / 2;
    const rawTier = st.inputKind || st.outputKind || engine.preferredRecipe;
    const tier: FizzTier =
      rawTier.includes('spice') ? 'spice' :
      rawTier.includes('grape') ? 'grape' :
      rawTier.includes('citrus') ? 'citrus' : 'mint';

    ctx.save();
    if (st.level > 1) {
      for (let i = 0; i < st.level - 1; i++) {
        ctx.fillStyle = '#F5C451';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px + ts * 0.22 + i * ts * 0.18, py - ts * 0.14, Math.max(3.5, ts * 0.075), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (st.progress > 0.02 && !st.broken && STATION_CATALOG[st.type].cycleTime > 0) {
      const bw = ts * 0.76;
      const bh = Math.max(4, ts * 0.09);
      const bx = px + (ts - bw) / 2;
      const by = py + ts * 0.02;
      ctx.fillStyle = 'rgba(20, 16, 12, 0.82)';
      roundedRect(ctx, bx, by, bw, bh, 3);
      ctx.fill();
      ctx.fillStyle = st.floor === 'lab' ? RECIPES[tier].color : '#F2B84B';
      roundedRect(ctx, bx + 1, by + 1, Math.max(2, (bw - 2) * Math.min(1, st.progress)), bh - 2, 2);
      ctx.fill();
    }

    // Plant water indicator bar when thirsty
    if (st.type.startsWith('planter_') && st.water < 72 && !st.broken) {
      const bw = ts * 0.7;
      const bh = Math.max(3.5, ts * 0.075);
      const bx = px + (ts - bw) / 2;
      const by = py + ts * 0.13;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      roundedRect(ctx, bx, by, bw, bh, 2);
      ctx.fill();
      const wCol = st.water < 20 ? (Math.sin(engine.clockSec * 9) > 0 ? '#EF4444' : '#FCA5A5') : st.water < 42 ? '#F59E0B' : '#38BDF8';
      ctx.fillStyle = wCol;
      roundedRect(ctx, bx + 0.5, by + 0.5, Math.max(1.5, (bw - 1) * (st.water / 100)), bh - 1, 2);
      ctx.fill();
    }

    const vaultTotal = engine.inventory.vaultStash.mint + engine.inventory.vaultStash.citrus + engine.inventory.vaultStash.grape + engine.inventory.vaultStash.spice;
    const frontTotal = engine.inventory.frontStash.mint + engine.inventory.frontStash.citrus + engine.inventory.frontStash.grape + engine.inventory.frontStash.spice;
    const showStock = st.outputCount > 0 ? st.outputCount : st.type === 'vault_shelf' ? vaultTotal : st.type === 'dumbwaiter_front' ? frontTotal : 0;
    if (showStock > 0) {
      const bx = px + ts * 0.82;
      const by = py + ts * 0.19;
      const rad = Math.max(4.5, Math.min(15, ts * 0.145));
      ctx.fillStyle = st.floor === 'lab' ? RECIPES[tier].color : '#1E8A82';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, ts * 0.035);
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.max(5.5, Math.min(14, ts * 0.17))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(showStock), bx, by + 0.5, rad * 1.75);
    }

    if (st.broken) {
      const bob = Math.sin(engine.clockSec * 6) * (ts * 0.04);
      const alertX = px + ts * 0.2;
      const alertY = py + ts * 0.19 + bob;
      const alertR = Math.max(5, Math.min(15, ts * 0.16));
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.2, ts * 0.036);
      ctx.beginPath();
      ctx.arc(alertX, alertY, alertR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.max(6, Math.min(15, ts * 0.18))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', alertX, alertY + 0.5);
    }

    // Crisp zoom-scaled optional short-name label on functional gear ONLY
    const stDef = STATION_CATALOG[st.type];
    if (engine.customization.showLabels && !stDef.isDecor && ts >= 25) {
      let label = stDef.shortName;
      if (st.floor === 'front') {
        const curBiz = BUSINESS_CATALOG[engine.customization.businessId];
        if (st.type === 'taco_griddle') label = curBiz.cookStationName.split(' ')[0];
        else if (st.type === 'horchata_bar') label = curBiz.drinkStationName.split(' ')[0];
      } else {
        const curLab = LAB_PROPERTY_CATALOG[engine.activeLabId];
        if (st.type.startsWith('planter_')) label = curLab.machineLabels[0].split(' ').slice(0, 2).join(' ');
        else if (st.type === 'fizz_extractor') label = curLab.machineLabels[1].split(' ').slice(0, 2).join(' ');
        else if (st.type === 'carbonator_vat') label = curLab.machineLabels[2].split(' ').slice(0, 2).join(' ');
        else if (st.type === 'packing_bench') label = curLab.machineLabels[3].split(' ').slice(0, 2).join(' ');
      }
      const fontSize = Math.max(5.5, Math.min(14, ts * 0.16));
      const padH = Math.max(2, ts * 0.06);
      const pillH = fontSize + padH;
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      const lw = Math.min(ts - 4, ctx.measureText(label).width + Math.max(5, ts * 0.12));
      const pillY = py + ts - pillH - 1;
      ctx.fillStyle = st.floor === 'lab' ? 'rgba(15, 23, 42, 0.92)' : 'rgba(251, 242, 225, 0.95)';
      roundedRect(ctx, cx - lw / 2, pillY, lw, pillH, Math.max(2.5, ts * 0.06));
      ctx.fill();
      ctx.fillStyle = st.floor === 'lab' ? '#F1F5F9' : '#2B2118';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, pillY + pillH / 2 + 0.5, lw - 4);
    }
    ctx.restore();
  }

  private drawStationArtwork(
    ctx: CanvasRenderingContext2D,
    type: StationTypeId,
    x: number,
    y: number,
    ts: number,
    _progress: number,
    clock: number,
    tier: FizzTier,
    broken: boolean,
    bizId: BusinessId = 'taco',
    labId: LabPropertyId = 'herb_bunker'
  ) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, ts * 0.042);

    const m = ts * 0.1;
    const w = ts - m * 2;
    const h = ts - m * 2;
    const cx = x + ts / 2;
    const cy = y + ts / 2;
    const liquidCol = RECIPES[tier].color;
    const biz = BUSINESS_CATALOG[bizId];

    if (type === 'taco_griddle') {
      if (bizId === 'waffle') {
        // Dual brass Belgian Waffle Iron
        ctx.fillStyle = '#B45309';
        roundedRect(ctx, x + m, y + m * 1.4, w, h * 0.8, ts * 0.12);
        ctx.fill();
        ctx.stroke();
        for (const oxOff of [-0.19, 0.19]) {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(cx + ts * oxOff, cy + ts * 0.03, ts * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + ts * (oxOff - 0.09), cy + ts * 0.03);
          ctx.lineTo(cx + ts * (oxOff + 0.09), cy + ts * 0.03);
          ctx.moveTo(cx + ts * oxOff, cy - ts * 0.06);
          ctx.lineTo(cx + ts * oxOff, cy + ts * 0.12);
          ctx.stroke();
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(1.5, ts * 0.042);
        }
      } else if (bizId === 'coffee') {
        // Copper Drum Coffee Roaster Tower
        ctx.fillStyle = '#4E342E';
        roundedRect(ctx, x + ts * 0.16, y + ts * 0.18, ts * 0.68, ts * 0.68, ts * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#C27848';
        roundedRect(ctx, x + ts * 0.24, y + ts * 0.28, ts * 0.52, ts * 0.34, ts * 0.12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2B2118';
        ctx.beginPath();
        ctx.arc(cx, y + ts * 0.45, ts * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(cx, y + ts * 0.45, ts * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.fillRect(cx - ts * 0.08, y + ts * 0.09, ts * 0.16, ts * 0.2);
      } else if (bizId === 'noodle') {
        // Roaring Cast-Iron Giant Wok with Flame Rim
        ctx.fillStyle = '#292524';
        roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.85, ts * 0.12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.31 + Math.sin(clock * 9) * ts * 0.015, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1C1917';
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(cx - ts * 0.04, cy + ts * 0.02, ts * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx + ts * 0.12, cy - ts * 0.16);
        ctx.lineTo(cx + ts * 0.34, cy - ts * 0.3);
        ctx.stroke();
      } else if (bizId === 'pizza') {
        // Terracotta Brick Dome Oven with Glowing Fire Arch
        ctx.fillStyle = '#B45309';
        roundedRect(ctx, x + m, y + m, w, h * 0.88, ts * 0.28);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7C2D12';
        ctx.beginPath();
        ctx.arc(cx, cy + ts * 0.02, ts * 0.28, Math.PI, 0);
        ctx.lineTo(cx + ts * 0.28, y + ts * 0.72);
        ctx.lineTo(cx - ts * 0.28, y + ts * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = Math.sin(clock * 8) > 0 ? '#F97316' : '#FDE047';
        ctx.beginPath();
        ctx.arc(cx, y + ts * 0.56, ts * 0.16, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#D4A373';
        ctx.fillRect(cx - ts * 0.05, y + ts * 0.62, ts * 0.1, ts * 0.24);
      } else if (bizId === 'burger') {
        // Stainless Flame Broiler with Char-Grill Marks & Patties
        ctx.fillStyle = '#64748B';
        roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.84, ts * 0.08);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1E293B';
        roundedRect(ctx, x + m * 1.5, y + m * 1.8, w - m, h * 0.54, 4);
        ctx.fill();
        for (let g = 0; g < 3; g++) {
          ctx.fillStyle = '#F97316';
          ctx.fillRect(x + m * 1.6, y + ts * (0.28 + g * 0.15), w - m * 1.2, ts * 0.03);
        }
        for (const [pxOff, pyOff] of [[-0.17, -0.06], [0.15, -0.06], [0, 0.12]] as const) {
          ctx.fillStyle = '#78350F';
          ctx.beginPath();
          ctx.arc(cx + ts * pxOff, cy + ts * pyOff, ts * 0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (bizId === 'sushi') {
        // Hinoki Cypress Conveyor Sushi Belt
        ctx.fillStyle = '#E5C39C';
        roundedRect(ctx, x + ts * 0.08, y + ts * 0.18, ts * 0.84, ts * 0.64, ts * 0.28);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#334155';
        roundedRect(ctx, x + ts * 0.2, y + ts * 0.3, ts * 0.6, ts * 0.4, ts * 0.18);
        ctx.fill();
        const cols = ['#FB7185', '#FDE047', '#34D399'];
        for (let i = 0; i < 3; i++) {
          const ang = clock * 1.4 + (i * Math.PI * 2) / 3;
          const sxp = cx + Math.cos(ang) * ts * 0.24;
          const syp = cy + Math.sin(ang) * ts * 0.16;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(sxp, syp, ts * 0.085, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = cols[i];
          ctx.beginPath();
          ctx.arc(sxp, syp, ts * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (bizId === 'icecream') {
        // Pastel Twin Gelato Churn Tubs
        ctx.fillStyle = '#EC4899';
        roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.82, ts * 0.12);
        ctx.fill();
        ctx.stroke();
        for (const [oxOff, col] of [[-0.17, '#FDE047'], [0.17, '#5EEAD4']] as const) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx + ts * oxOff, cy + ts * 0.02, ts * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (bizId === 'bakery') {
        // Stone Bread Hearth with Glowing Amber Loaves
        ctx.fillStyle = '#B45309';
        roundedRect(ctx, x + m, y + m, w, h * 0.88, ts * 0.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#451A03';
        roundedRect(ctx, x + ts * 0.22, y + ts * 0.28, ts * 0.56, ts * 0.44, ts * 0.14);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        for (const lx of [-0.14, 0.14]) {
          ctx.beginPath();
          ctx.ellipse(cx + ts * lx, cy + ts * 0.04, ts * 0.11, ts * 0.07, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (bizId === 'steakhouse') {
        // Mesquite Charcoal Oak Pit with Sizzling Ribeyes
        ctx.fillStyle = '#451A03';
        roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.84, ts * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = Math.sin(clock * 7) > 0 ? '#DC2626' : '#EA580C';
        roundedRect(ctx, x + m * 1.6, y + m * 1.9, w - m * 1.2, h * 0.5, ts * 0.06);
        ctx.fill();
        for (const lx of [-0.16, 0.16]) {
          ctx.fillStyle = '#7F1D1D';
          ctx.beginPath();
          ctx.ellipse(cx + ts * lx, cy + ts * 0.03, ts * 0.13, ts * 0.09, -0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Classic Taco Plancha Grill
        ctx.fillStyle = '#8C969E';
        roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.85, ts * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3B3734';
        roundedRect(ctx, x + m * 1.6, y + m * 1.9, w - m * 1.2, h * 0.5, ts * 0.06);
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = '#E8A838';
          ctx.beginPath();
          ctx.arc(x + ts * (0.3 + i * 0.2), y + ts * 0.48, ts * 0.1, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#D95334';
        ctx.fillRect(x + m * 1.6, y + ts * 0.68, w - m * 1.2, ts * 0.07);
      }
    } else if (type === 'horchata_bar') {
      if (bizId === 'waffle') {
        // Chrome Retro Milkshake Mixer
        ctx.fillStyle = '#CBD5E1';
        roundedRect(ctx, x + ts * 0.14, y + ts * 0.2, ts * 0.72, ts * 0.62, ts * 0.1);
        ctx.fill();
        ctx.stroke();
        for (const [oxOff, col] of [[-0.14, '#F9A8D4'], [0.14, '#93C5FD']] as const) {
          ctx.fillStyle = col;
          roundedRect(ctx, cx + ts * oxOff - ts * 0.1, y + ts * 0.26, ts * 0.2, ts * 0.36, 5);
          ctx.fill();
          ctx.stroke();
        }
      } else if (bizId === 'coffee') {
        // Twin-Group Espresso Bar
        ctx.fillStyle = '#3E2723';
        roundedRect(ctx, x + m, y + ts * 0.2, w, ts * 0.62, ts * 0.08);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#D7CCC8';
        roundedRect(ctx, x + ts * 0.2, y + ts * 0.24, ts * 0.6, ts * 0.28, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(x + ts * 0.36, y + ts * 0.38, ts * 0.06, 0, Math.PI * 2);
        ctx.arc(x + ts * 0.64, y + ts * 0.38, ts * 0.06, 0, Math.PI * 2);
        ctx.fill();
      } else if (bizId === 'noodle') {
        // Bamboo Steamer Stack + Yuzu Urn
        ctx.fillStyle = '#D4A373';
        for (let i = 0; i < 3; i++) {
          roundedRect(ctx, x + ts * 0.18, y + ts * (0.56 - i * 0.14), ts * 0.36, ts * 0.15, 5);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#F59E0B';
        roundedRect(ctx, x + ts * 0.6, y + ts * 0.26, ts * 0.24, ts * 0.44, 6);
        ctx.fill();
        ctx.stroke();
      } else if (bizId === 'pizza') {
        // Pizza Box Stack + Soda Dispenser
        ctx.fillStyle = '#15803D';
        roundedRect(ctx, x + ts * 0.14, y + ts * 0.22, ts * 0.38, ts * 0.56, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF2F2';
        for (let i = 0; i < 3; i++) {
          roundedRect(ctx, x + ts * 0.56, y + ts * (0.58 - i * 0.14), ts * 0.3, ts * 0.13, 3);
          ctx.fill();
          ctx.stroke();
        }
      } else if (bizId === 'burger') {
        // Golden Fry Basket + Root Beer Tap
        ctx.fillStyle = '#0284C7';
        roundedRect(ctx, x + ts * 0.14, y + ts * 0.22, ts * 0.72, ts * 0.58, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        roundedRect(ctx, x + ts * 0.22, y + ts * 0.3, ts * 0.28, ts * 0.3, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350F';
        roundedRect(ctx, x + ts * 0.56, y + ts * 0.26, ts * 0.22, ts * 0.38, 4);
        ctx.fill();
        ctx.stroke();
      } else if (bizId === 'sushi') {
        // Matcha Tea Bar
        ctx.fillStyle = '#1E293B';
        roundedRect(ctx, x + ts * 0.12, y + ts * 0.2, ts * 0.76, ts * 0.6, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(x + ts * 0.38, y + ts * 0.48, ts * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E2E8F0';
        roundedRect(ctx, x + ts * 0.6, y + ts * 0.32, ts * 0.18, ts * 0.32, 4);
        ctx.fill();
        ctx.stroke();
      } else if (bizId === 'icecream') {
        // Sprinkle Tap & Waffle Cone Rack
        ctx.fillStyle = '#5EEAD4';
        roundedRect(ctx, x + ts * 0.14, y + ts * 0.2, ts * 0.72, ts * 0.58, 8);
        ctx.fill();
        ctx.stroke();
        for (const [gx, col] of [[0.3, '#F472B6'], [0.5, '#FACC15'], [0.7, '#38BDF8']] as const) {
          ctx.fillStyle = col;
          roundedRect(ctx, x + ts * gx - ts * 0.06, y + ts * 0.28, ts * 0.12, ts * 0.34, 4);
          ctx.fill();
          ctx.stroke();
        }
      } else if (bizId === 'bakery') {
        // Steaming Copper Cocoa Kettle
        ctx.fillStyle = '#D97706';
        roundedRect(ctx, x + ts * 0.16, y + ts * 0.24, ts * 0.68, ts * 0.56, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.arc(cx, cy + ts * 0.02, ts * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (bizId === 'steakhouse') {
        // Brass Craft Cider Barrel Tap
        ctx.fillStyle = '#92400E';
        roundedRect(ctx, x + ts * 0.16, y + ts * 0.22, ts * 0.68, ts * 0.56, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        roundedRect(ctx, x + ts * 0.42, y + ts * 0.28, ts * 0.16, ts * 0.4, 4);
        ctx.fill();
        ctx.stroke();
      } else {
        // Classic Horchata Vitroleros
        ctx.fillStyle = '#E6D5B8';
        roundedRect(ctx, x + m * 1.2, y + m * 1.3, w - m * 0.4, h * 0.82, ts * 0.1);
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < 2; i++) {
          ctx.fillStyle = '#FDF6E9';
          roundedRect(ctx, x + ts * (0.24 + i * 0.28), y + ts * 0.18, ts * 0.24, ts * 0.42, ts * 0.06);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#C9985A';
          ctx.fillRect(x + ts * (0.27 + i * 0.28), y + ts * 0.2, ts * 0.18, ts * 0.08);
        }
      }
    } else if (type === 'salsa_bar') {
      ctx.fillStyle = '#8B6242';
      roundedRect(ctx, x + m, y + ts * 0.22, w, ts * 0.56, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      for (const [i, col] of ['#DC2626', '#16A34A', '#F59E0B'].entries()) {
        ctx.fillStyle = col;
        roundedRect(ctx, x + ts * (0.2 + i * 0.22), y + ts * 0.3, ts * 0.16, ts * 0.26, 4);
        ctx.fill();
        ctx.stroke();
      }
    } else if (type === 'arcade_cabinet') {
      ctx.fillStyle = bizId === 'noodle' ? '#991B1B' : bizId === 'pizza' ? '#15803D' : '#5B21B6';
      roundedRect(ctx, x + ts * 0.2, y + ts * 0.1, ts * 0.6, ts * 0.74, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      const glow = Math.sin(clock * 5) > 0 ? '#7CF7D4' : '#FDE047';
      ctx.fillStyle = glow;
      roundedRect(ctx, x + ts * 0.28, y + ts * 0.22, ts * 0.44, ts * 0.28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(x + ts * 0.38, y + ts * 0.64, ts * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'cash_register') {
      ctx.fillStyle = '#F5EBDC';
      roundedRect(ctx, x + m * 0.5, y + ts * 0.16, w + m, ts * 0.64, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = biz.secondaryColor;
      ctx.fillRect(x + m * 0.7, y + ts * 0.52, w + m * 0.6, ts * 0.24);
      ctx.fillStyle = biz.primaryColor;
      roundedRect(ctx, cx - ts * 0.22, y + ts * 0.14, ts * 0.44, ts * 0.32, ts * 0.06);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'diner_booth') {
      ctx.fillStyle = biz.secondaryColor;
      roundedRect(ctx, x + m, y + ts * 0.12, w, ts * 0.2, ts * 0.07);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, x + m, y + ts * 0.62, w, ts * 0.2, ts * 0.07);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bizId === 'sushi' ? '#FFE4E6' : bizId === 'noodle' ? '#FEF3C7' : '#FBF2E1';
      roundedRect(ctx, x + m * 1.3, y + ts * 0.34, w - m * 0.6, ts * 0.26, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = biz.primaryColor;
      ctx.beginPath();
      ctx.arc(cx, y + ts * 0.47, ts * 0.065, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'dumbwaiter_front' || type === 'cargo_lift') {
      ctx.fillStyle = type === 'cargo_lift' ? '#475569' : '#64748B';
      roundedRect(ctx, x + m, y + m, w, h * 0.92, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = type === 'cargo_lift' ? LAB_PROPERTY_CATALOG[labId].accent : '#F2B84B';
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.2, ts * 0.56, ts * 0.52, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.12, cy + ts * 0.06);
      ctx.lineTo(cx, cy - ts * 0.12);
      ctx.lineTo(cx + ts * 0.12, cy + ts * 0.06);
      ctx.stroke();
    } else if (type === 'neon_sign') {
      const glow = 0.72 + Math.sin(clock * 4) * 0.22;
      ctx.fillStyle = '#2B2118';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.14, ts * 0.72, ts * 0.64, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = bizId === 'noodle' || bizId === 'pizza' ? `rgba(251, 146, 60, ${glow})` : bizId === 'waffle' ? `rgba(96, 165, 250, ${glow})` : `rgba(76, 224, 179, ${glow})`;
      ctx.lineWidth = Math.max(2.5, ts * 0.08);
      ctx.beginPath();
      ctx.moveTo(cx, y + ts * 0.66);
      ctx.lineTo(cx, y + ts * 0.26);
      ctx.moveTo(cx - ts * 0.15, y + ts * 0.42);
      ctx.lineTo(cx, y + ts * 0.42);
      ctx.lineTo(cx + ts * 0.15, y + ts * 0.35);
      ctx.stroke();
    } else if (type === 'cactus_planter') {
      ctx.fillStyle = '#C66A43';
      roundedRect(ctx, x + ts * 0.26, y + ts * 0.5, ts * 0.48, ts * 0.34, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4C9A5A';
      roundedRect(ctx, cx - ts * 0.1, y + ts * 0.14, ts * 0.2, ts * 0.42, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, cx - ts * 0.24, y + ts * 0.26, ts * 0.16, ts * 0.13, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, cx + ts * 0.08, y + ts * 0.22, ts * 0.16, ts * 0.13, ts * 0.06);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'jukebox') {
      ctx.fillStyle = bizId === 'pizza' ? '#DC2626' : bizId === 'waffle' ? '#2563EB' : bizId === 'icecream' ? '#EC4899' : '#E8A838';
      ctx.beginPath();
      ctx.arc(cx, y + ts * 0.4, ts * 0.3, Math.PI, 0);
      ctx.lineTo(x + ts * 0.8, y + ts * 0.8);
      ctx.lineTo(x + ts * 0.2, y + ts * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(cx - ts * 0.17, y + ts * 0.42, ts * 0.34, ts * 0.22);
      ctx.strokeRect(cx - ts * 0.17, y + ts * 0.42, ts * 0.34, ts * 0.22);
      // Animated equalizer bars!
      for (let b = 0; b < 3; b++) {
        const bh = ts * (0.06 + Math.abs(Math.sin(clock * 6 + b * 1.4)) * 0.11);
        ctx.fillStyle = b === 1 ? '#10B981' : '#EC4899';
        ctx.fillRect(cx - ts * 0.12 + b * ts * 0.09, y + ts * 0.62 - bh, ts * 0.06, bh);
      }
    } else if (type === 'planter_mint' || type === 'planter_citrus' || type === 'planter_grape' || type === 'planter_spice') {
      const plantCol = type === 'planter_spice' ? '#EF4444' : type === 'planter_citrus' ? '#FF7D3B' : type === 'planter_grape' ? '#9B72F2' : '#2CD4A7';
      const trayFill = labId === 'zest_greenhouse' ? '#CBD5E1' : labId === 'frost_tunnel' ? '#0284C7' : labId === 'snooze_cellar' ? '#4C1D95' : labId === 'blaze_vault' ? '#334155' : labId === 'ember_foundry' ? '#292524' : '#5D4635';
      ctx.fillStyle = trayFill;
      roundedRect(ctx, x + m, y + m * 1.2, w, h * 0.8, ts * 0.09);
      ctx.fill();
      ctx.stroke();
      if (labId === 'zest_greenhouse' || labId === 'frost_tunnel' || labId === 'ember_foundry') {
        ctx.strokeStyle = labId === 'ember_foundry' ? 'rgba(245, 196, 81, 0.72)' : 'rgba(224,242,254,0.65)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + m * 1.2, y + m * 1.35, w - m * 0.4, h * 0.72);
        ctx.strokeStyle = INK;
      }
      for (let i = 0; i < 4; i++) {
        const lx = x + ts * (0.28 + (i % 2) * 0.44);
        const ly = y + ts * (0.36 + Math.floor(i / 2) * 0.24);
        const sway = Math.sin(clock * 2.4 + i) * ts * 0.02;
        ctx.fillStyle = labId === 'blaze_vault' ? '#7F1D1D' : labId === 'frost_tunnel' ? '#0D9488' : i % 2 === 0 ? '#3E8F5B' : '#2E7248';
        ctx.beginPath();
        ctx.arc(lx + sway, ly, ts * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = labId === 'frost_tunnel' ? '#7DD3FC' : labId === 'ember_foundry' ? '#FBBF24' : plantCol;
        ctx.beginPath();
        ctx.arc(lx + sway, ly - ts * 0.02, ts * 0.065, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'hydro_lamp') {
      ctx.fillStyle = '#334155';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.24, ts * 0.64, ts * 0.42, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = broken ? '#64748B' : labId === 'snooze_cellar' ? '#D8B4FE' : labId === 'frost_tunnel' ? '#7DD3FC' : labId === 'blaze_vault' ? '#FCA5A5' : '#FFE078';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.3, ts * 0.52, ts * 0.3, ts * 0.08);
      ctx.fill();
    } else if (type === 'sprinkler') {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(cx, cy - ts * 0.04, ts * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy - ts * 0.04);
      ctx.rotate(clock * 5);
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-ts * 0.18, 0);
      ctx.lineTo(ts * 0.18, 0);
      ctx.stroke();
      ctx.restore();
    } else if (type === 'fizz_extractor') {
      // Unique silhouette per lab: Copper Still / Oak Wine Barrel / Cryo Coil / Gold Still / Crimson Drum
      ctx.fillStyle = labId === 'zest_greenhouse' ? '#D97706' : labId === 'frost_tunnel' ? '#0284C7' : labId === 'snooze_cellar' ? '#6D28D9' : labId === 'blaze_vault' ? '#991B1B' : labId === 'ember_foundry' ? '#B45309' : '#C97B4B';
      if (labId === 'snooze_cellar') {
        roundedRect(ctx, x + ts * 0.2, y + ts * 0.16, ts * 0.6, ts * 0.68, ts * 0.2);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy + ts * 0.04, ts * 0.3, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = labId === 'blaze_vault' ? '#334155' : labId === 'frost_tunnel' ? '#BAE6FD' : labId === 'ember_foundry' ? '#F5C451' : '#E09A6A';
      roundedRect(ctx, cx - ts * 0.12, y + ts * 0.08, ts * 0.24, ts * 0.3, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = liquidCol;
      ctx.beginPath();
      ctx.arc(cx, cy + ts * 0.06, ts * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'carbonator_vat') {
      ctx.fillStyle = labId === 'blaze_vault' ? '#7F1D1D' : labId === 'frost_tunnel' ? '#0369A1' : labId === 'ember_foundry' ? '#92400E' : '#475569';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.66, ts * 0.64, ts * 0.16, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.12, ts * 0.56, ts * 0.58, ts * 0.16);
      ctx.fill();
      ctx.fillStyle = liquidCol;
      roundedRect(ctx, x + ts * 0.26, y + ts * 0.22, ts * 0.48, ts * 0.44, ts * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + ts * 0.31, y + ts * 0.22, ts * 0.06, ts * 0.4);
      for (let b = 0; b < 3; b++) {
        const by = y + ts * 0.62 - (((clock * 0.65 + b * 0.33) % 1) * ts * 0.34);
        ctx.beginPath();
        ctx.arc(x + ts * (0.42 + b * 0.11), by, ts * 0.038, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.12, ts * 0.56, ts * 0.58, ts * 0.16);
      ctx.stroke();
    } else if (type === 'centrifuge') {
      ctx.fillStyle = '#475569';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.14, ts * 0.72, ts * 0.66, ts * 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy - ts * 0.03);
      ctx.rotate(broken ? 0 : clock * 6);
      ctx.fillStyle = labId === 'blaze_vault' ? '#EF4444' : labId === 'frost_tunnel' ? '#38BDF8' : labId === 'ember_foundry' ? '#F59E0B' : '#A78BFA';
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(ts * 0.16, 0, ts * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (type === 'packing_bench') {
      ctx.fillStyle = labId === 'blaze_vault' ? '#475569' : labId === 'frost_tunnel' ? '#0369A1' : labId === 'snooze_cellar' ? '#581C87' : labId === 'ember_foundry' ? '#292524' : '#A07855';
      roundedRect(ctx, x + m, y + ts * 0.2, w, ts * 0.58, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = labId === 'zest_greenhouse' ? '#FDE68A' : labId === 'frost_tunnel' ? '#BAE6FD' : labId === 'snooze_cellar' ? '#E9D5FF' : labId === 'blaze_vault' ? '#FCA5A5' : labId === 'ember_foundry' ? '#FEF3C7' : '#D8B181';
      roundedRect(ctx, cx - ts * 0.22, y + ts * 0.26, ts * 0.44, ts * 0.32, ts * 0.04);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = LAB_PROPERTY_CATALOG[labId].accent;
      ctx.fillRect(cx - ts * 0.18, y + ts * 0.39, ts * 0.36, ts * 0.07);
    } else if (type === 'vault_shelf') {
      ctx.fillStyle = '#64748B';
      roundedRect(ctx, x + m, y + m, w, h * 0.86, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = '#D4AC7D';
          roundedRect(ctx, x + ts * (0.2 + c * 0.32), y + ts * (0.18 + r * 0.28), ts * 0.27, ts * 0.24, 3);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (type === 'money_desk') {
      ctx.fillStyle = '#5B4636';
      roundedRect(ctx, x + m, y + ts * 0.2, w, ts * 0.56, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10B981';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.32, ts * 0.26, ts * 0.24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBF2E1';
      roundedRect(ctx, x + ts * 0.55, y + ts * 0.28, ts * 0.22, ts * 0.3, 3);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'generator') {
      ctx.fillStyle = '#D97706';
      roundedRect(ctx, x + m, y + ts * 0.18, w, ts * 0.6, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(cx + ts * 0.04, y + ts * 0.26);
      ctx.lineTo(cx - ts * 0.1, cy);
      ctx.lineTo(cx + ts * 0.02, cy);
      ctx.lineTo(cx - ts * 0.06, y + ts * 0.7);
      ctx.lineTo(cx + ts * 0.14, y + ts * 0.44);
      ctx.lineTo(cx + ts * 0.02, y + ts * 0.44);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'security_cam') {
      ctx.fillStyle = '#334155';
      roundedRect(ctx, x + ts * 0.2, y + ts * 0.22, ts * 0.6, ts * 0.46, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = Math.sin(clock * 4) > 0 ? '#EF4444' : '#7F1D1D';
      ctx.beginPath();
      ctx.arc(x + ts * 0.66, y + ts * 0.34, ts * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#93C5FD';
      ctx.beginPath();
      ctx.arc(cx - ts * 0.06, y + ts * 0.46, ts * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'air_scrubber') {
      ctx.fillStyle = '#6B7E8C';
      roundedRect(ctx, x + m, y + m, w, h * 0.88, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy - ts * 0.03);
      ctx.rotate(broken ? 0 : clock * 4.8);
      ctx.fillStyle = '#2CD4A7';
      for (let f = 0; f < 4; f++) {
        ctx.rotate(Math.PI / 2);
        roundedRect(ctx, -ts * 0.06, -ts * 0.24, ts * 0.12, ts * 0.22, 3);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(cx, cy - ts * 0.03, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'decoy_wall') {
      ctx.fillStyle = '#D9CCB5';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.16, ts * 0.72, ts * 0.62, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EFE6D5';
      roundedRect(ctx, x + ts * 0.2, y + ts * 0.26, ts * 0.6, ts * 0.2, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.48, ts * 0.56, ts * 0.2, ts * 0.08);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'break_bench') {
      ctx.fillStyle = '#A96B42';
      roundedRect(ctx, x + m, y + ts * 0.4, w, ts * 0.34, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      roundedRect(ctx, x + ts * 0.62, y + ts * 0.2, ts * 0.22, ts * 0.24, 4);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'soda_cooler') {
      ctx.fillStyle = '#E0F2FE';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.12, ts * 0.64, ts * 0.72, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(x + ts * 0.24, y + ts * 0.22, ts * 0.52, ts * 0.48);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(x + ts * 0.3, y + ts * 0.3, ts * 0.1, ts * 0.16);
      ctx.fillStyle = '#2CD4A7';
      ctx.fillRect(x + ts * 0.45, y + ts * 0.3, ts * 0.1, ts * 0.16);
      ctx.fillStyle = '#F5C451';
      ctx.fillRect(x + ts * 0.6, y + ts * 0.3, ts * 0.1, ts * 0.16);
    } else if (type === 'potted_palm') {
      ctx.fillStyle = '#C66A43';
      roundedRect(ctx, x + ts * 0.28, y + ts * 0.54, ts * 0.44, ts * 0.32, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.translate(cx, y + ts * 0.44);
        ctx.rotate(-1.2 + i * 0.6 + Math.sin(clock * 2 + i) * 0.04);
        ctx.fillStyle = i % 2 === 0 ? '#2E7D32' : '#4CAF50';
        ctx.beginPath();
        ctx.ellipse(0, -ts * 0.18, ts * 0.08, ts * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (type === 'sofa_lounge') {
      ctx.fillStyle = '#BE123C';
      roundedRect(ctx, x + ts * 0.1, y + ts * 0.22, ts * 0.8, ts * 0.54, ts * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E11D48';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.36, ts * 0.64, ts * 0.34, ts * 0.08);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'retro_rug') {
      ctx.fillStyle = '#C2410C';
      roundedRect(ctx, x + ts * 0.06, y + ts * 0.1, ts * 0.88, ts * 0.8, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F5C451';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.22, ts * 0.64, ts * 0.56, ts * 0.05);
      ctx.fill();
      ctx.fillStyle = '#1E8A82';
      roundedRect(ctx, x + ts * 0.3, y + ts * 0.34, ts * 0.4, ts * 0.32, ts * 0.04);
      ctx.fill();
    } else if (type === 'ac_unit') {
      ctx.fillStyle = '#E2E8F0';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.22, ts * 0.76, ts * 0.54, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + ts * 0.22, y + ts * (0.34 + i * 0.12), ts * 0.56, ts * 0.05);
      }
    } else if (type === 'lab_sink') {
      ctx.fillStyle = '#CBD5E1';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.22, ts * 0.72, ts * 0.58, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#60A5FA';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.32, ts * 0.52, ts * 0.36, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#475569';
      roundedRect(ctx, cx - ts * 0.05, y + ts * 0.12, ts * 0.1, ts * 0.22, 3);
      ctx.fill();
    } else if (type === 'coffee_station') {
      ctx.fillStyle = '#6D4C41';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.2, ts * 0.72, ts * 0.58, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.26, ts * 0.3, ts * 0.32, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FAF1DF';
      roundedRect(ctx, x + ts * 0.58, y + ts * 0.32, ts * 0.2, ts * 0.24, 3);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'water_cooler') {
      ctx.fillStyle = '#F1F5F9';
      roundedRect(ctx, x + ts * 0.28, y + ts * 0.44, ts * 0.44, ts * 0.38, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      roundedRect(ctx, x + ts * 0.32, y + ts * 0.14, ts * 0.36, ts * 0.34, ts * 0.12);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'pallet_crates') {
      ctx.fillStyle = '#B08968';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.2, ts * 0.76, ts * 0.62, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D4AC7D';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.26, ts * 0.32, ts * 0.3, 3);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, x + ts * 0.52, y + ts * 0.42, ts * 0.3, ts * 0.28, 3);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'espresso_bar') {
      ctx.fillStyle = '#5D4037';
      roundedRect(ctx, x + ts * 0.1, y + ts * 0.22, ts * 0.8, ts * 0.58, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D7CCC8';
      roundedRect(ctx, x + ts * 0.2, y + ts * 0.28, ts * 0.42, ts * 0.3, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(x + ts * 0.72, y + ts * 0.42, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'dessert_case') {
      ctx.fillStyle = '#FBCFE8';
      roundedRect(ctx, x + ts * 0.1, y + ts * 0.24, ts * 0.8, ts * 0.54, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      roundedRect(ctx, x + ts * 0.16, y + ts * 0.28, ts * 0.68, ts * 0.28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(x + ts * 0.34, y + ts * 0.42, ts * 0.07, 0, Math.PI * 2);
      ctx.arc(x + ts * 0.52, y + ts * 0.42, ts * 0.07, 0, Math.PI * 2);
      ctx.arc(x + ts * 0.68, y + ts * 0.42, ts * 0.07, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'patio_table') {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(x + ts * 0.5, y + ts * 0.5);
      ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.34, -0.5, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + ts * 0.5, y + ts * 0.5);
      ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.34, 2.5, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'tip_stand') {
      ctx.fillStyle = '#FDE68A';
      roundedRect(ctx, x + ts * 0.3, y + ts * 0.36, ts * 0.4, ts * 0.42, ts * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      roundedRect(ctx, x + ts * 0.34, y + ts * 0.24, ts * 0.32, ts * 0.14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10B981';
      ctx.fillRect(x + ts * 0.42, y + ts * 0.5, ts * 0.16, ts * 0.12);
    } else if (type === 'lobby_atm') {
      ctx.fillStyle = '#334155';
      roundedRect(ctx, x + ts * 0.2, y + ts * 0.14, ts * 0.6, ts * 0.72, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10B981';
      roundedRect(ctx, x + ts * 0.28, y + ts * 0.24, ts * 0.44, ts * 0.26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(x + ts * 0.32, y + ts * 0.58, ts * 0.36, ts * 0.14);
    } else if (type === 'menu_board') {
      ctx.fillStyle = '#292524';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.16, ts * 0.76, ts * 0.52, ts * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + ts * 0.2, y + ts * (0.26 + i * 0.12), ts * (0.52 - i * 0.08), ts * 0.06);
      }
    } else if (type === 'pinball_machine') {
      ctx.fillStyle = '#BE185D';
      roundedRect(ctx, x + ts * 0.16, y + ts * 0.12, ts * 0.68, ts * 0.76, ts * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.22, ts * 0.52, ts * 0.48, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(x + ts * 0.44, y + ts * 0.38, ts * 0.07, 0, Math.PI * 2);
      ctx.arc(x + ts * 0.6, y + ts * 0.5, ts * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'gumball_stand') {
      ctx.fillStyle = '#DC2626';
      roundedRect(ctx, x + ts * 0.32, y + ts * 0.52, ts * 0.36, ts * 0.3, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(x + ts * 0.5, y + ts * 0.34, ts * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const [gx, gy, col] of [[-0.07, -0.04, '#EF4444'], [0.06, -0.03, '#3B82F6'], [0, 0.06, '#F59E0B'], [0.07, 0.06, '#10B981']] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x + ts * (0.5 + gx), y + ts * (0.34 + gy), ts * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'desert_art') {
      ctx.fillStyle = '#FDBA74';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.22, ts * 0.72, ts * 0.5, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.moveTo(x + ts * 0.18, y + ts * 0.68);
      ctx.lineTo(x + ts * 0.42, y + ts * 0.38);
      ctx.lineTo(x + ts * 0.66, y + ts * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(x + ts * 0.66, y + ts * 0.38, ts * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'fish_tank') {
      ctx.fillStyle = '#1E293B';
      roundedRect(ctx, x + ts * 0.1, y + ts * 0.56, ts * 0.8, ts * 0.26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#06B6D4';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.18, ts * 0.76, ts * 0.42, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      const fx = x + ts * (0.36 + Math.sin(clock * 2.1) * 0.16);
      ctx.ellipse(fx, y + ts * 0.35, ts * 0.08, ts * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      const fx2 = x + ts * (0.62 - Math.sin(clock * 1.6) * 0.14);
      ctx.ellipse(fx2, y + ts * 0.46, ts * 0.065, ts * 0.038, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'tidy_bin') {
      ctx.fillStyle = '#64748B';
      roundedRect(ctx, x + ts * 0.26, y + ts * 0.24, ts * 0.48, ts * 0.58, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94A3B8';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.18, ts * 0.52, ts * 0.14, 4);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'grow_fan') {
      ctx.fillStyle = '#475569';
      roundedRect(ctx, x + ts * 0.34, y + ts * 0.62, ts * 0.32, ts * 0.2, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(x + ts * 0.5, y + ts * 0.38, ts * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(x + ts * 0.5, y + ts * 0.38);
      ctx.rotate(clock * 6.5);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(2, ts * 0.06);
      for (let b = 0; b < 3; b++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ts * 0.18, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else if (type === 'compost_bin') {
      ctx.fillStyle = '#78350F';
      roundedRect(ctx, x + ts * 0.16, y + ts * 0.22, ts * 0.68, ts * 0.58, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(x + ts * 0.42, y + ts * 0.4, ts * 0.11, 0, Math.PI * 2);
      ctx.arc(x + ts * 0.58, y + ts * 0.42, ts * 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'drying_rack') {
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = Math.max(2, ts * 0.06);
      ctx.strokeRect(x + ts * 0.16, y + ts * 0.24, ts * 0.68, ts * 0.5);
      ctx.fillStyle = '#2CD4A7';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + ts * (0.24 + i * 0.2), y + ts * 0.32, ts * 0.12, ts * 0.34);
      }
    } else if (type === 'label_printer') {
      ctx.fillStyle = '#E2E8F0';
      roundedRect(ctx, x + ts * 0.18, y + ts * 0.34, ts * 0.64, ts * 0.42, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + ts * 0.32, y + ts * 0.18, ts * 0.36, ts * 0.22);
      ctx.strokeRect(x + ts * 0.32, y + ts * 0.18, ts * 0.36, ts * 0.22);
    } else if (type === 'floor_safe') {
      ctx.fillStyle = '#475569';
      roundedRect(ctx, x + ts * 0.16, y + ts * 0.18, ts * 0.68, ts * 0.64, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'safety_station') {
      ctx.fillStyle = '#DC2626';
      roundedRect(ctx, x + ts * 0.24, y + ts * 0.22, ts * 0.24, ts * 0.54, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x + ts * 0.68, y + ts * 0.54, ts * 0.14, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'mini_fridge') {
      ctx.fillStyle = '#38BDF8';
      roundedRect(ctx, x + ts * 0.22, y + ts * 0.18, ts * 0.56, ts * 0.64, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(x + ts * 0.64, y + ts * 0.34, ts * 0.06, ts * 0.22);
    } else if (type === 'boombox') {
      ctx.fillStyle = '#334155';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.32, ts * 0.76, ts * 0.44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(x + ts * 0.3, y + ts * 0.54, ts * 0.12, 0, Math.PI * 2);
      ctx.arc(x + ts * 0.7, y + ts * 0.54, ts * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'recipe_board') {
      ctx.fillStyle = '#065F46';
      roundedRect(ctx, x + ts * 0.12, y + ts * 0.18, ts * 0.76, ts * 0.54, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + ts * 0.22, y + ts * 0.36);
      ctx.lineTo(x + ts * 0.48, y + ts * 0.52);
      ctx.lineTo(x + ts * 0.74, y + ts * 0.3);
      ctx.stroke();
    } else if (type === 'tool_board') {
      ctx.fillStyle = '#94A3B8';
      roundedRect(ctx, x + ts * 0.14, y + ts * 0.2, ts * 0.72, ts * 0.54, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + ts * 0.24, y + ts * 0.3, ts * 0.08, ts * 0.32);
      ctx.fillRect(x + ts * 0.44, y + ts * 0.34, ts * 0.1, ts * 0.26);
      ctx.fillRect(x + ts * 0.64, y + ts * 0.28, ts * 0.08, ts * 0.34);
    }

    ctx.restore();
  }

  private drawStaff(ctx: CanvasRenderingContext2D, engine: GameEngine, m: StaffMember, sx: number, sy: number, ts: number) {
    const bob = m.state === 'walking' ? Math.abs(Math.sin(m.walkPhase)) * ts * 0.08 : 0;
    const col =
      m.role === 'cashier' ? engine.customization.uniformColor :
      m.role === 'cook' ? '#D95334' :
      m.role === 'chemist' ? '#2CD4A7' :
      m.role === 'packer' ? '#F2B84B' :
      m.role === 'driver' ? '#2563EB' :
      m.role === 'launderer' ? '#059669' : '#475569';

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + ts * 0.18, ts * 0.22, ts * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(sx, sy - bob);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, ts * 0.04);

    ctx.fillStyle = col;
    roundedRect(ctx, -ts * 0.18, -ts * 0.16, ts * 0.36, ts * 0.34, ts * 0.1);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F2C9A5';
    ctx.beginPath();
    ctx.arc(0, -ts * 0.28, ts * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle =
      m.role === 'cook' || m.role === 'cashier' ? '#FFFFFF' :
      m.role === 'driver' ? '#1E293B' :
      m.role === 'launderer' ? '#ECFDF5' : '#E2E8F0';
    roundedRect(ctx, -ts * 0.16, -ts * 0.48, ts * 0.32, ts * 0.15, ts * 0.06);
    ctx.fill();
    ctx.stroke();

    if (m.carrying) {
      ctx.fillStyle = itemColor(m.carrying);
      roundedRect(ctx, -ts * 0.13, -ts * 0.72, ts * 0.26, ts * 0.22, 4);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEntityOverlays(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    activePropId: PropertyId,
    ox: number,
    oy: number,
    ts: number
  ) {
    if (ts < 18) return;
    ctx.save();
    const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
    const resolveBox = (cx: number, cy: number, bw: number, bh: number): { x: number; y: number } | null => {
      let x = cx - bw / 2;
      let y = cy - bh / 2;
      for (let attempt = 0; attempt < 3; attempt++) {
        const hit = placedBoxes.some(
          (b) => x < b.x + b.w + 2 && x + bw + 2 > b.x && y < b.y + b.h + 2 && y + bh + 2 > b.y
        );
        if (!hit) {
          placedBoxes.push({ x, y, w: bw, h: bh });
          return { x, y };
        }
        y -= bh + 3;
      }
      return null;
    };

    if (ts >= 24) {
      const bubbleFont = Math.max(5.5, Math.min(14, ts * 0.16));
      ctx.font = `700 ${bubbleFont}px "Plus Jakarta Sans", sans-serif`;
      for (const m of engine.staff) {
        if (m.floor !== engine.floor || m.propertyId !== activePropId || !m.bubble) continue;
        const bob = m.state === 'walking' ? Math.abs(Math.sin(m.walkPhase)) * ts * 0.08 : 0;
        const sx = ox + m.x * ts;
        const sy = oy + m.y * ts - bob;
        const bw = Math.min(ts * 1.1, Math.max(ts * 0.65, ctx.measureText(m.bubble).width + ts * 0.22));
        const bh = Math.max(ts * 0.28, bubbleFont + ts * 0.12);
        const slot = resolveBox(sx, sy - ts * 0.74, bw, bh);
        if (!slot) continue;
        ctx.fillStyle = '#FAF3E6';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1, ts * 0.026);
        roundedRect(ctx, slot.x, slot.y, bw, bh, Math.max(3, ts * 0.1));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.bubble, slot.x + bw / 2, slot.y + bh / 2 + 0.5, bw - ts * 0.12);
      }

      const petFont = Math.max(5.5, Math.min(13, ts * 0.145));
      ctx.font = `700 ${petFont}px "Plus Jakarta Sans", sans-serif`;
      for (const pet of engine.pets) {
        if (pet.floor !== engine.floor || pet.propertyId !== activePropId || !pet.bubble) continue;
        const hop = pet.state === 'napping' ? 0 : Math.abs(Math.sin(pet.walkPhase)) * ts * 0.08;
        const sx = ox + pet.x * ts;
        const sy = oy + pet.y * ts - hop;
        const bw = Math.max(ts * 0.42, ctx.measureText(pet.bubble).width + ts * 0.18);
        const bh = Math.max(ts * 0.24, petFont + ts * 0.1);
        const slot = resolveBox(sx, sy - ts * 0.46, bw, bh);
        if (!slot) continue;
        ctx.fillStyle = '#FAF3E6';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1, ts * 0.024);
        roundedRect(ctx, slot.x, slot.y, bw, bh, Math.max(3, ts * 0.09));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pet.bubble === '♥' ? '#E11D48' : INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pet.bubble, slot.x + bw / 2, slot.y + bh / 2 + 0.5, bw - 4);
      }
    }

    if (engine.floor === 'front') {
      for (const c of engine.customers) {
        if (c.state !== 'queuing' && c.state !== 'ordering' && c.state !== 'entering') continue;
        const bob = (c.state === 'entering' || c.state === 'queuing') ? Math.abs(Math.sin(c.walkPhase)) * ts * 0.06 : 0;
        const rawBx = ox + c.x * ts + ts * 0.26;
        const rawBy = oy + c.y * ts - bob - ts * 0.62;
        const bw = c.wantHorchata && c.kind !== 'vip' ? ts * 0.56 : ts * 0.38;
        const bh = ts * 0.32;
        const slot = resolveBox(rawBx, rawBy, bw, bh);
        if (!slot) continue;
        const bx = slot.x + bw / 2;
        const by = slot.y + bh / 2;
        ctx.fillStyle = 'rgba(251, 242, 225, 0.96)';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1, ts * 0.028);
        roundedRect(ctx, slot.x, slot.y, bw, bh, ts * 0.1);
        ctx.fill();
        ctx.stroke();

        if (c.kind === 'vip') {
          const col = c.fizzTier ? RECIPES[c.fizzTier].color : '#2CD4A7';
          ctx.fillStyle = col;
          roundedRect(ctx, bx - ts * 0.11, by - ts * 0.1, ts * 0.22, ts * 0.2, 3);
          ctx.fill();
          ctx.stroke();
        } else if (c.kind === 'critic') {
          ctx.fillStyle = '#F5C451';
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
            const r = ts * 0.11;
            const ia = a + Math.PI / 5;
            if (i === 0) ctx.moveTo(bx + Math.cos(a) * r, by + Math.sin(a) * r);
            else ctx.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r);
            ctx.lineTo(bx + Math.cos(ia) * (r * 0.45), by + Math.sin(ia) * (r * 0.45));
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          const mealX = c.wantHorchata ? bx - ts * 0.1 : bx;
          ctx.fillStyle = '#E8A838';
          ctx.beginPath();
          ctx.arc(mealX, by + ts * 0.04, ts * 0.1, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (c.wantHorchata) {
            ctx.fillStyle = '#F5EBDC';
            roundedRect(ctx, bx + ts * 0.05, by - ts * 0.09, ts * 0.13, ts * 0.18, 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  private drawPet(ctx: CanvasRenderingContext2D, engine: GameEngine, pet: PetEntity, sx: number, sy: number, ts: number) {
    const def = PET_CATALOG[pet.petId];
    if (!def) return;
    const hop = pet.state === 'napping' ? 0 : Math.abs(Math.sin(pet.walkPhase)) * ts * 0.08;
    const wag = Math.sin(engine.clockSec * 12) * 0.28;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + ts * 0.14, ts * 0.18, ts * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(sx, sy - hop);
    ctx.save();
    ctx.scale(pet.facing, 1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, ts * 0.036);

    if (pet.petId === 'parakeet') {
      // Hovering bird wings + cute golden beak
      const wingY = Math.sin(engine.clockSec * 18) * ts * 0.07;
      ctx.fillStyle = def.primaryColor;
      ctx.beginPath();
      ctx.ellipse(-ts * 0.05, -ts * 0.16 + wingY, ts * 0.13, ts * 0.06, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -ts * 0.1, ts * 0.13, ts * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.accentColor;
      ctx.beginPath();
      ctx.arc(ts * 0.07, -ts * 0.16, ts * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(ts * 0.13, -ts * 0.17);
      ctx.lineTo(ts * 0.2, -ts * 0.14);
      ctx.lineTo(ts * 0.13, -ts * 0.12);
      ctx.closePath();
      ctx.fill();
    } else if (pet.petId === 'gecko') {
      // Emerald gecko tail + body + crest
      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = Math.max(2, ts * 0.07);
      ctx.beginPath();
      ctx.moveTo(-ts * 0.1, 0);
      ctx.quadraticCurveTo(-ts * 0.25, -ts * 0.06 + wag * ts * 0.15, -ts * 0.3, ts * 0.04);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.3, ts * 0.036);
      ctx.fillStyle = def.primaryColor;
      roundedRect(ctx, -ts * 0.12, -ts * 0.08, ts * 0.24, ts * 0.15, ts * 0.07);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ts * 0.12, -ts * 0.04, ts * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(ts * 0.14, -ts * 0.06, ts * 0.025, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Quadruped pet (pug, cat, corgi)
      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = Math.max(2, ts * 0.055);
      ctx.beginPath();
      ctx.moveTo(-ts * 0.14, -ts * 0.05);
      ctx.quadraticCurveTo(-ts * 0.23, -ts * 0.16 + wag * ts * 0.2, -ts * 0.2, -ts * 0.22);
      ctx.stroke();

      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.3, ts * 0.036);
      ctx.fillStyle = def.primaryColor;
      roundedRect(ctx, -ts * 0.15, -ts * 0.12, ts * 0.28, ts * 0.18, ts * 0.08);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.arc(ts * 0.13, -ts * 0.14, ts * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ears / Pug dark muzzle
      ctx.fillStyle = def.accentColor;
      if (pet.petId === 'pug') {
        ctx.beginPath();
        ctx.arc(ts * 0.18, -ts * 0.12, ts * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ts * 0.07, -ts * 0.22, ts * 0.04, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(ts * 0.06, -ts * 0.21);
        ctx.lineTo(ts * 0.1, -ts * 0.3);
        ctx.lineTo(ts * 0.15, -ts * 0.23);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Eyes (closed line if napping)
      ctx.fillStyle = INK;
      if (pet.state === 'napping') {
        ctx.beginPath();
        ctx.moveTo(ts * 0.12, -ts * 0.16);
        ctx.lineTo(ts * 0.18, -ts * 0.16);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(ts * 0.16, -ts * 0.16, ts * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
  }

  private drawCustomer(ctx: CanvasRenderingContext2D, c: Customer, sx: number, sy: number, ts: number) {
    const bob = (c.state === 'entering' || c.state === 'leaving' || c.state === 'queuing') ? Math.abs(Math.sin(c.walkPhase)) * ts * 0.06 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + ts * 0.17, ts * 0.2, ts * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(sx, sy - bob);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, ts * 0.04);

    ctx.fillStyle = c.coatColor;
    roundedRect(ctx, -ts * 0.17, -ts * 0.15, ts * 0.34, ts * 0.32, ts * 0.1);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = c.skinColor;
    ctx.beginPath();
    ctx.arc(0, -ts * 0.26, ts * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (c.kind === 'vip') {
      ctx.fillStyle = '#111827';
      ctx.fillRect(-ts * 0.12, -ts * 0.29, ts * 0.24, ts * 0.07);
      ctx.fillStyle = '#2B2118';
      roundedRect(ctx, -ts * 0.2, -ts * 0.42, ts * 0.4, ts * 0.1, 3);
      ctx.fill();
      ctx.stroke();
    } else if (c.kind === 'critic') {
      ctx.fillStyle = '#F5C451';
      ctx.beginPath();
      ctx.arc(0, -ts * 0.42, ts * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = c.hairColor;
      ctx.beginPath();
      ctx.arc(0, -ts * 0.32, ts * 0.14, Math.PI, 0);
      ctx.fill();
    }

    if ((c.state === 'queuing' || c.state === 'ordering') && c.patience < 90) {
      const pct = Math.max(0, c.patience / c.maxPatience);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-ts * 0.22, -ts * 0.56, ts * 0.44, 4);
      ctx.fillStyle = pct > 0.45 ? '#2CD4A7' : '#DC2626';
      ctx.fillRect(-ts * 0.22, -ts * 0.56, ts * 0.44 * pct, 4);
    }

    ctx.restore();
  }

  private drawInspector(ctx: CanvasRenderingContext2D, insp: Inspector, sx: number, sy: number, ts: number) {
    const bob = Math.abs(Math.sin(insp.walkPhase)) * ts * 0.07;
    ctx.save();
    ctx.strokeStyle = insp.kind === 'police' ? '#EF4444' : '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy + ts * 0.08, ts * 0.42 + Math.sin(insp.walkPhase) * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(sx, sy - bob);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillStyle = insp.kind === 'police' ? '#1D4ED8' : '#334155';
    roundedRect(ctx, -ts * 0.2, -ts * 0.18, ts * 0.4, ts * 0.36, ts * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E6B996';
    ctx.beginPath();
    ctx.arc(0, -ts * 0.31, ts * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = insp.kind === 'police' ? '#1E3A8A' : '#475569';
    roundedRect(ctx, -ts * 0.2, -ts * 0.52, ts * 0.4, ts * 0.15, 4);
    ctx.fill();
    ctx.stroke();

    const bw = ts * 0.72;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    roundedRect(ctx, -bw / 2, -ts * 0.74, bw, 7, 3);
    ctx.fill();
    ctx.fillStyle = insp.suspicion > 65 ? '#EF4444' : '#F59E0B';
    roundedRect(ctx, -bw / 2 + 1, -ts * 0.74 + 1, Math.max(2, (bw - 2) * (insp.suspicion / 100)), 5, 2);
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    for (const p of engine.particles) {
      if (p.floor !== engine.floor) continue;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'note') {
        ctx.font = `700 ${Math.max(10, Math.floor(ts * 0.25))}px sans-serif`;
        ctx.fillText('♪', ox + p.x * ts, oy + p.y * ts);
      } else if (p.kind === 'drop') {
        const px = ox + p.x * ts;
        const py = oy + p.y * ts;
        const r = p.size * ts;
        ctx.beginPath();
        ctx.moveTo(px, py - r * 1.4);
        ctx.quadraticCurveTo(px + r * 1.1, py + r * 0.2, px, py + r);
        ctx.quadraticCurveTo(px - r * 1.1, py + r * 0.2, px, py - r * 1.4);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(ox + p.x * ts, oy + p.y * ts, p.size * ts, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine, ox: number, oy: number, ts: number) {
    for (const ft of engine.floatingTexts) {
      if (ft.floor !== engine.floor) continue;
      const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.3));
      ctx.save();
      ctx.globalAlpha = alpha;
      const px = ox + ft.x * ts;
      const py = oy + ft.y * ts;
      const fontSize = Math.max(8, Math.min(26, ts * 0.24 * ft.scale));
      ctx.font = `800 ${fontSize}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, fontSize * 0.24);
      ctx.strokeStyle = '#2B2118';
      ctx.strokeText(ft.text, px, py);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, px, py);
      ctx.restore();
    }
  }

  private drawAmbientLighting(ctx: CanvasRenderingContext2D, engine: GameEngine, width: number, height: number, ox: number, oy: number, ts: number) {
    ctx.save();
    const t = engine.dayTime;
    const isPrep = engine.prepMode;
    const activeRooms = engine.getActiveRooms();

    if (engine.floor === 'front') {
      const bounds = engine.getFloorBounds('front');
      if (t < 0.16) {
        // Warm rosy morning dawn glow
        ctx.fillStyle = 'rgba(255, 198, 150, 0.09)';
        ctx.fillRect(0, 0, width, height);
      } else if (t < 0.58) {
        // Cozy diagonal sunlight beams streaming through storefront glass windows
        const alpha = engine.weather === 'rain' ? 0.04 : 0.12;
        ctx.fillStyle = `rgba(255, 244, 200, ${alpha})`;
        for (let i = 0; i < 3; i++) {
          const sx = ox + (2.0 + i * 3.8) * ts;
          const sy = oy + bounds.rows * ts;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + ts * 2.1, sy);
          ctx.lineTo(sx + ts * 0.6, sy - ts * 3.8);
          ctx.lineTo(sx - ts * 1.1, sy - ts * 3.8);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Sunset -> Deep cozy nightfall darkness with warm lights everywhere!
        const dusk = Math.min(1, (t - 0.58) / 0.25);
        const nightTint = t < 0.7 ? `rgba(140, 62, 34, ${dusk * 0.22})` : `rgba(14, 16, 42, ${0.22 + dusk * 0.24})`;
        ctx.fillStyle = nightTint;
        ctx.fillRect(0, 0, width, height);

        ctx.globalCompositeOperation = 'lighter';

        // Warm overhead pendant light pools inside every active room!
        for (const r of activeRooms) {
          const cx = ox + (r.x + r.w * 0.5) * ts;
          const cy = oy + (r.y + r.h * 0.5) * ts;
          const rad = Math.max(ts * 1.5, Math.min(r.w, r.h) * ts * 0.75);
          const rg = ctx.createRadialGradient(cx, cy, ts * 0.15, cx, cy, rad);
          rg.addColorStop(0, `rgba(255, 228, 168, ${0.22 * dusk})`);
          rg.addColorStop(1, 'rgba(255, 228, 168, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Awning string-bulb warm glow wash along storefront
        const awningGlow = ctx.createLinearGradient(ox, oy - ts * 0.3, ox, oy + ts * 0.8);
        awningGlow.addColorStop(0, `rgba(254, 240, 138, ${0.22 * dusk})`);
        awningGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = awningGlow;
        ctx.fillRect(ox, oy - ts * 0.25, bounds.cols * ts, ts * 1.05);

        // Sidewalk streetlamp, parking lot floodlights, loading bay lamp & OPEN/CLOSED neon pools
        for (const [lx, ly, rad, col] of [
          [ox - ts * 0.24, oy + bounds.rows * ts - ts * 0.32, ts * 2.1, '255, 224, 130'],
          [ox + bounds.cols * ts + ts * 0.24, oy + bounds.rows * ts - ts * 0.32, ts * 2.1, '255, 224, 130'],
          [ox - ts * 2.4, oy + ts * 1.6, ts * 2.6, '254, 240, 138'],
          [ox - ts * 2.2, oy + bounds.rows * ts - ts * 1.2, ts * 2.4, '125, 211, 252'],
          [ox + bounds.cols * ts + ts * 1.9, oy + ts * 2.4, ts * 2.5, '254, 240, 138'],
          [ox + 7.86 * ts, oy + bounds.rows * ts + ts * 0.18, ts * 1.35, isPrep ? '248, 113, 113' : '76, 224, 179'],
        ] as Array<[number, number, number, string]>) {
          const g = ctx.createRadialGradient(lx, ly, ts * 0.08, lx, ly, rad);
          g.addColorStop(0, `rgba(${col}, ${0.36 * dusk})`);
          g.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(lx, ly, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Station lights everywhere (booths, grills, neon, arcades, jukeboxes, fish tanks)
        for (const st of engine.stations) {
          if (st.floor !== 'front' || st.propertyId !== engine.customization.businessId || st.broken) continue;
          let rgb: string | null = null;
          let rad = ts * 1.65;
          if (st.type === 'diner_booth' || st.type === 'patio_table' || st.type === 'cash_register' || st.type === 'espresso_bar') {
            rgb = '255, 214, 130';
          } else if (st.type === 'taco_griddle') {
            rgb = '251, 146, 60';
            rad = ts * (1.7 + Math.sin(engine.clockSec * 9 + st.gx) * 0.18);
          } else if (st.type === 'neon_sign' || st.type === 'arcade_cabinet' || st.type === 'pinball_machine' || st.type === 'jukebox') {
            rgb = '192, 132, 252';
            rad = ts * 1.95;
          } else if (st.type === 'fish_tank' || st.type === 'soda_cooler') {
            rgb = '56, 189, 248';
          } else if (st.level >= 2) {
            rgb = '253, 224, 71';
            rad = ts * 1.25;
          }
          if (!rgb) continue;
          const lx = ox + (st.gx + 0.5) * ts;
          const ly = oy + (st.gy + 0.5) * ts;
          const grad = ctx.createRadialGradient(lx, ly, ts * 0.1, lx, ly, rad);
          grad.addColorStop(0, `rgba(${rgb}, ${0.32 * dusk})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(lx, ly, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cozy twinkling desert fireflies outside at night
        if (t >= 0.7) {
          for (let f = 0; f < 10; f++) {
            const spanW = bounds.cols * ts + ts * 7.6;
            const spanH = bounds.rows * ts + ts * 1.2;
            const fx = ox - ts * 3.8 + (((f * 149 + Math.sin(engine.clockSec * 0.9 + f) * ts * 1.1) % spanW + spanW) % spanW);
            const fy = oy - ts * 0.4 + (((f * 97 + Math.cos(engine.clockSec * 1.1 + f * 2) * ts * 0.8) % spanH + spanH) % spanH);
            const pulse = Math.max(0, Math.sin(engine.clockSec * 3.4 + f * 1.7));
            ctx.fillStyle = `rgba(253, 224, 71, ${0.42 * dusk * pulse})`;
            ctx.beginPath();
            ctx.arc(fx, fy, Math.max(1.8, ts * 0.05), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      // Secret Lab mood lighting: deeper nocturnal shade at night + vibrant glowing lab gear halos!
      if (t > 0.62) {
        const nightShade = Math.min(1, (t - 0.62) / 0.3);
        ctx.fillStyle = `rgba(6, 11, 24, ${0.22 * nightShade})`;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.globalCompositeOperation = 'lighter';
      const labBoost = (t > 0.62 ? 1.3 : 0.78) * (isPrep ? 0.65 : 1);
      for (const st of engine.stations) {
        if (st.floor !== 'lab' || st.propertyId !== engine.activeLabId || st.broken) continue;
        let rgb: string | null = null;
        let rad = ts * 1.5;
        if (st.type === 'hydro_lamp') {
          rgb = '254, 240, 138';
          rad = ts * 2.05;
        } else if (st.type.startsWith('planter_') || st.type === 'fizz_extractor' || st.type === 'carbonator_vat' || st.type === 'centrifuge') {
          rgb = st.type === 'planter_spice' ? '248, 113, 113' : st.type === 'planter_grape' ? '192, 132, 252' : st.type === 'planter_citrus' ? '251, 146, 60' : '44, 212, 167';
        } else if (st.type === 'generator' || st.type === 'money_desk') {
          rgb = '245, 196, 81';
        } else if (st.type === 'security_cam' || st.type === 'water_cooler') {
          rgb = '56, 189, 248';
        }
        if (!rgb) continue;
        const lx = ox + (st.gx + 0.5) * ts;
        const ly = oy + (st.gy + 0.5) * ts;
        const grad = ctx.createRadialGradient(lx, ly, ts * 0.08, lx, ly, rad);
        grad.addColorStop(0, `rgba(${rgb}, ${0.22 * labBoost})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lx, ly, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawWeatherFX(ctx: CanvasRenderingContext2D, engine: GameEngine, width: number, height: number) {
    if (engine.viewMode !== 'city' && engine.floor !== 'front') return;
    const t = engine.clockSec;
    ctx.save();
    if (engine.weather === 'rain') {
      ctx.fillStyle = 'rgba(30, 58, 95, 0.16)';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 46; i++) {
        const rx = ((i * 97 + t * 280) % (width + 80)) - 40;
        const ry = ((i * 151 + t * 520) % (height + 80)) - 40;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 20);
      }
      ctx.stroke();
      // Subtle puddle ripple rings
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
      ctx.lineWidth = 1;
      for (let r = 0; r < 6; r++) {
        const phase = (t * 1.4 + r * 0.37) % 1;
        const px = ((r * 211 + 80) % Math.max(200, width - 80)) + 40;
        const py = height * 0.72 + (r % 3) * 32;
        ctx.beginPath();
        ctx.ellipse(px, py, 6 + phase * 16, 3 + phase * 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (engine.weather === 'heatwave') {
      const shimmer = 0.04 * Math.sin(t * 3.5);
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, `rgba(251, 146, 60, ${0.18 + shimmer})`);
      grad.addColorStop(0.5, 'rgba(253, 186, 116, 0.08)');
      grad.addColorStop(1, `rgba(234, 88, 12, ${0.16 + shimmer})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(254, 215, 170, 0.38)';
      for (let i = 0; i < 12; i++) {
        const mx = (i * 131 + Math.sin(t + i) * 35 + width) % Math.max(100, width);
        const my = height - ((t * 38 + i * 73) % Math.max(120, height));
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (engine.weather === 'breeze') {
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) {
        const bx = ((t * (95 + i * 18) + i * 170) % (width + 160)) - 80;
        const by = height * (0.14 + (i % 5) * 0.17) + Math.sin(t * 2 + i) * 8;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + 26, by - 6, bx + 52, by + 2);
        ctx.stroke();
      }
    } else if (engine.dayTime < 0.6) {
      ctx.fillStyle = 'rgba(255, 247, 214, 0.08)';
      ctx.beginPath();
      ctx.moveTo(width * 0.1, 0);
      ctx.lineTo(width * 0.34, 0);
      ctx.lineTo(width * 0.14, height);
      ctx.lineTo(-width * 0.08, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private renderCity(ctx: CanvasRenderingContext2D, engine: GameEngine, width: number, height: number) {
    const padW = Math.max(240, width - 16);
    const padH = Math.max(220, height - 150);
    this.cityTileSize = Math.max(9, Math.min(26, Math.min(padW / CITY_COLS, padH / CITY_ROWS)));
    const ts = this.cityTileSize * this.cityCamera.zoom;
    this.cityOriginX = Math.floor((width - CITY_COLS * ts) / 2);
    this.cityOriginY = Math.floor((height - CITY_ROWS * ts) / 2);
    const ox = this.cityOriginX + this.cityCamera.offsetX;
    const oy = this.cityOriginY + this.cityCamera.offsetY;
    const isNight = engine.dayTime > 0.65;
    const t = engine.clockSec;

    // Warm desert valley gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#E9D2A4');
    bg.addColorStop(0.55, '#D7B07A');
    bg.addColorStop(1, '#BF8E5A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // City lot desert floor slab
    const mapW = CITY_COLS * ts;
    const mapH = CITY_ROWS * ts;
    ctx.fillStyle = '#E2C591';
    ctx.strokeStyle = '#9C7146';
    ctx.lineWidth = 3;
    roundedRect(ctx, ox - ts * 0.8, oy - ts * 0.8, mapW + ts * 1.6, mapH + ts * 1.6, 18);
    ctx.fill();
    ctx.stroke();

    // Subtle desert sand dune contour ripples
    ctx.fillStyle = 'rgba(180, 128, 72, 0.14)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(
        ox + ((i * 11.7 + 5) % CITY_COLS) * ts,
        oy + ((i * 7.9 + 4) % CITY_ROWS) * ts,
        ts * 5.2,
        ts * 1.5,
        -0.08,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Asphalt avenues (EW: y=11..13, 25..27, 39..41 | NS: x=16..18, 36..38, 56..58, 76..78)
    const hRoads = [11, 25, 39];
    const vRoads = [16, 36, 56, 76];
    const drawSidewalk = (rx: number, ry: number, rw: number, rh: number) => {
      ctx.fillStyle = '#E7D8BE';
      ctx.fillRect(rx, ry, rw, rh);
    };

    for (const ry of hRoads) {
      drawSidewalk(ox, oy + (ry - 0.35) * ts, mapW, ts * 3.7);
      ctx.fillStyle = '#474A50';
      ctx.fillRect(ox, oy + ry * ts, mapW, ts * 3);
    }
    for (const rx of vRoads) {
      drawSidewalk(ox + (rx - 0.35) * ts, oy, ts * 3.7, mapH);
      ctx.fillStyle = '#474A50';
      ctx.fillRect(ox + rx * ts, oy, ts * 3, mapH);
    }

    // Dashed yellow centerlines
    ctx.save();
    ctx.strokeStyle = '#F2C14E';
    ctx.lineWidth = Math.max(1.4, ts * 0.12);
    ctx.setLineDash([ts * 0.9, ts * 0.7]);
    for (const ry of hRoads) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + (ry + 1.5) * ts);
      ctx.lineTo(ox + mapW, oy + (ry + 1.5) * ts);
      ctx.stroke();
    }
    for (const rx of vRoads) {
      ctx.beginPath();
      ctx.moveTo(ox + (rx + 1.5) * ts, oy);
      ctx.lineTo(ox + (rx + 1.5) * ts, oy + mapH);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp white crosswalk stripes at all 12 intersections
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    for (const rx of vRoads) {
      for (const ry of hRoads) {
        for (let k = 0; k < 4; k++) {
          ctx.fillRect(ox + (rx - 0.3) * ts, oy + (ry + 0.3 + k * 0.7) * ts, ts * 0.25, ts * 0.35);
          ctx.fillRect(ox + (rx + 3.05) * ts, oy + (ry + 0.3 + k * 0.7) * ts, ts * 0.25, ts * 0.35);
          ctx.fillRect(ox + (rx + 0.3 + k * 0.7) * ts, oy + (ry - 0.3) * ts, ts * 0.35, ts * 0.25);
          ctx.fillRect(ox + (rx + 0.3 + k * 0.7) * ts, oy + (ry + 3.05) * ts, ts * 0.35, ts * 0.25);
        }
      }
    }

    // North & perimeter red-rock mesa cliffs
    ctx.fillStyle = '#B86A45';
    ctx.strokeStyle = '#7C3E26';
    ctx.lineWidth = 2;
    for (const [mx, my, mw, mh] of [
      [0.5, -0.5, 6.2, 1.4], [19.5, -0.5, 7.2, 1.4], [39.5, -0.5, 8.2, 1.4], [60.5, -0.5, 9.0, 1.4],
      [-0.5, 16.5, 1.8, 6.2], [87.5, 4.0, 2.2, 5.5], [87.5, 43.0, 2.2, 5.8],
    ] as const) {
      roundedRect(ctx, ox + mx * ts, oy + my * ts, mw * ts, mh * ts, ts * 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CC7E57';
      roundedRect(ctx, ox + (mx + 0.35) * ts, oy + (my + 0.25) * ts, Math.max(4, (mw - 0.7) * ts), Math.max(4, (mh - 0.5) * ts), ts * 0.3);
      ctx.fill();
      ctx.fillStyle = '#B86A45';
    }

    // === LANDMARK 1: Grand Desert Oasis Park, Duck Pond & Gazebo (x=20..35, y=29..37) ===
    const pkX = ox + 20 * ts;
    const pkY = oy + 29 * ts;
    const pkW = 15 * ts;
    const pkH = 8 * ts;
    ctx.fillStyle = '#7DB26A';
    ctx.strokeStyle = '#4B6B40';
    ctx.lineWidth = 2;
    roundedRect(ctx, pkX, pkY, pkW, pkH, ts * 0.65);
    ctx.fill();
    ctx.stroke();
    // Stone paths
    ctx.fillStyle = '#EADBC2';
    ctx.fillRect(pkX + pkW * 0.44, pkY, pkW * 0.12, pkH);
    ctx.fillRect(pkX, pkY + pkH * 0.42, pkW, pkH * 0.16);
    // Turquoise Duck Pond (west side of park)
    const pondX = pkX + ts * 3.2;
    const pondY = pkY + ts * 4.0;
    ctx.fillStyle = '#0EA5E9';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pondX, pondY, ts * 2.1, ts * 1.35, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Swimming white & golden ducks!
    for (let d = 0; d < 2; d++) {
      const ang = t * (0.7 + d * 0.35) + d * Math.PI;
      const dx = pondX + Math.cos(ang) * ts * 1.1;
      const dy = pondY + Math.sin(ang) * ts * 0.65;
      ctx.fillStyle = d === 0 ? '#FFFFFF' : '#FDE047';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(2, ts * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Fountain (center-east)
    const fx = pkX + pkW * 0.72;
    const fy = pkY + pkH * 0.5;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(fx, fy, ts * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(fx, fy, ts * 0.88, 0, Math.PI * 2);
    ctx.fill();
    const ring = 0.2 + ((t * 0.7) % 1) * 0.65;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(fx, fy, ts * ring, 0, Math.PI * 2);
    ctx.stroke();
    // Cozy Gazebo & Benches
    ctx.fillStyle = '#D97706';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(pkX + ts * 7.5, pkY + ts * 1.4, ts * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(pkX + ts * 7.5, pkY + ts * 1.4, ts * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400E';
    for (const [bx, by] of [[5.8, 6.2], [9.4, 6.2], [9.4, 1.8]] as const) {
      roundedRect(ctx, pkX + bx * ts, pkY + by * ts, ts * 1.0, ts * 0.34, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#EC4899';
    for (const [sx, sy] of [[1.0, 1.3], [14.0, 1.3], [1.0, 6.8], [14.0, 6.8], [6.4, 4.0]] as const) {
      ctx.beginPath();
      ctx.arc(pkX + sx * ts, pkY + sy * ts, ts * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawPalmTree(ctx, pkX + ts * 1.2, pkY + ts * 2.2, ts * 1.75, t, 0.3);
    this.drawPalmTree(ctx, pkX + pkW - ts * 1.2, pkY + ts * 2.0, ts * 1.75, t, 1.8);
    this.drawPalmTree(ctx, pkX + ts * 1.2, pkY + pkH - ts * 1.3, ts * 1.75, t, 3.1);
    this.drawPalmTree(ctx, pkX + pkW - ts * 1.2, pkY + pkH - ts * 1.3, ts * 1.75, t, 4.4);

    // === LANDMARK 2: Corner Gas Station & Mini-Mart (x=2..7, y=30..36) ===
    const gsX = ox + 2 * ts;
    const gsY = oy + 30 * ts;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.6;
    roundedRect(ctx, gsX, gsY, 5 * ts, 6 * ts, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F766E';
    ctx.strokeStyle = INK;
    roundedRect(ctx, gsX + 0.35 * ts, gsY + 3.4 * ts, 4.3 * ts, 2.2 * ts, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0284C7';
    roundedRect(ctx, gsX + 0.45 * ts, gsY + 0.45 * ts, 4.1 * ts, 1.7 * ts, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(gsX + 0.6 * ts, gsY + 0.6 * ts, 3.8 * ts, 0.25 * ts);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(gsX + 1.3 * ts, gsY + 1.15 * ts, 0.45 * ts, 0.55 * ts);
    ctx.fillRect(gsX + 3.1 * ts, gsY + 1.15 * ts, 0.45 * ts, 0.55 * ts);
    if (ts >= 8) {
      ctx.fillStyle = '#FEF3C7';
      ctx.font = `800 ${Math.max(5.5, ts * 0.4)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FUEL', gsX + 2.5 * ts, gsY + 4.5 * ts, 3.8 * ts);
    }

    // === LANDMARK 3: Sheriff Outpost (x=9..15, y=30..36) ===
    const shX = ox + 9 * ts;
    const shY = oy + 30 * ts;
    ctx.fillStyle = '#D4B895';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    roundedRect(ctx, shX, shY, 6 * ts, 6 * ts, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E3A8A';
    roundedRect(ctx, shX + 0.5 * ts, shY + 0.5 * ts, 5 * ts, 3.2 * ts, 5);
    ctx.fill();
    ctx.stroke();
    // Parked patrol cruiser out front
    this.drawCityCar(ctx, shX + 3 * ts, shY + 4.8 * ts, ts * 1.5, ts * 0.72, '#F1F5F9', true, false, false);
    if (ts >= 8) {
      ctx.fillStyle = '#FDE047';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SHERIFF', shX + 3 * ts, shY + 2.1 * ts, 4.4 * ts);
    }

    // === LANDMARK 4: Water Tower & Desert Motel (x=12..15, y=15..23) ===
    const wtCx = ox + 13.5 * ts;
    const wtCy = oy + 16.5 * ts;
    ctx.fillStyle = 'rgba(43, 33, 24, 0.22)';
    ctx.beginPath();
    ctx.ellipse(wtCx + 3, wtCy + 4, ts * 1.25, ts * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(wtCx, wtCy, ts * 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.arc(wtCx, wtCy, ts * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    roundedRect(ctx, ox + 12.1 * ts, oy + 18.4 * ts, 2.9 * ts, 3.8 * ts, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(ox + 12.4 * ts, oy + 18.8 * ts, 2.3 * ts, 1.0 * ts);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(ox + 12.5 * ts, oy + 20.2 * ts, 2.1 * ts, 1.4 * ts);

    // === LANDMARK 5: Stucco Townhouses (x=70..75, y=15..23) ===
    for (let i = 0; i < 3; i++) {
      const thY = oy + (15.4 + i * 2.4) * ts;
      ctx.fillStyle = i === 1 ? '#D97B59' : i === 2 ? '#C48A69' : '#E8B87D';
      ctx.strokeStyle = INK;
      roundedRect(ctx, ox + 70.2 * ts, thY, 4.6 * ts, 2.0 * ts, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(ox + 71.0 * ts, thY + 0.5 * ts, 0.8 * ts, 0.8 * ts);
      ctx.fillRect(ox + 72.8 * ts, thY + 0.5 * ts, 0.8 * ts, 0.8 * ts);
    }

    // === LANDMARK 6: Cactus Botanical Garden (x=72..76, y=30..37) ===
    ctx.fillStyle = '#97B878';
    ctx.strokeStyle = '#536E3D';
    ctx.lineWidth = 1.8;
    roundedRect(ctx, ox + 72 * ts, oy + 30 * ts, 4.2 * ts, 7 * ts, 8);
    ctx.fill();
    ctx.stroke();
    this.drawPalmTree(ctx, ox + 74.1 * ts, oy + 31.8 * ts, ts * 1.6, t, 1.1);
    this.drawPalmTree(ctx, ox + 74.1 * ts, oy + 35.3 * ts, ts * 1.6, t, 2.7);

    // === LANDMARK 7: Starlight Drive-In Cinema (x=2..14, y=43..49) ===
    const diX = ox + 2 * ts;
    const diY = oy + 43 * ts;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    roundedRect(ctx, diX, diY, 12 * ts, 6 * ts, 8);
    ctx.fill();
    ctx.stroke();
    // Glowing projector screen on west edge
    const flicker = 0.82 + Math.sin(t * 11) * 0.14;
    ctx.fillStyle = `rgba(254, 240, 138, ${flicker})`;
    roundedRect(ctx, diX + 0.6 * ts, diY + 0.8 * ts, 1.1 * ts, 4.4 * ts, 3);
    ctx.fill();
    // Parked audience cars facing screen
    const diColors = ['#E8C24E', '#EC4899', '#38BDF8', '#22C55E', '#F97316', '#A78BFA'];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        this.drawCityCar(
          ctx,
          diX + (4.2 + c * 2.6) * ts,
          diY + (1.8 + r * 2.4) * ts,
          ts * 1.3,
          ts * 0.62,
          diColors[r * 3 + c],
          false,
          false,
          isNight
        );
      }
    }
    if (ts >= 8) {
      ctx.fillStyle = '#F5C451';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STARLIGHT DRIVE-IN', diX + 7.2 * ts, diY + 5.3 * ts, 9.2 * ts);
    }

    // === LANDMARK 8: Freight Depot & Spinning Desert Windmills (x=20..35, y=43..49) ===
    const wmX = ox + 20 * ts;
    const wmY = oy + 43 * ts;
    ctx.fillStyle = '#D6B88C';
    ctx.strokeStyle = '#8C6842';
    ctx.lineWidth = 1.8;
    roundedRect(ctx, wmX, wmY, 15 * ts, 6 * ts, 8);
    ctx.fill();
    ctx.stroke();
    // Brick freight warehouse
    ctx.fillStyle = '#9A4627';
    ctx.strokeStyle = INK;
    roundedRect(ctx, wmX + 1.0 * ts, wmY + 1.2 * ts, 5.2 * ts, 3.6 * ts, 5);
    ctx.fill();
    ctx.stroke();
    if (ts >= 8) {
      ctx.fillStyle = '#FEF3C7';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FREIGHT DEPOT', wmX + 3.6 * ts, wmY + 3.0 * ts, 4.6 * ts);
    }
    // Two spinning desert windmills!
    for (let m = 0; m < 2; m++) {
      const cx = wmX + (9.0 + m * 3.8) * ts;
      const cy = wmY + 3.0 * ts;
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (1.8 + m * 0.35));
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = Math.max(1.5, ts * 0.16);
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ts * 1.45, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // === LANDMARK 9: Neon Welcome Arch over Desert Blvd ===
    const archX = ox + 0.8 * ts;
    ctx.fillStyle = '#BE123C';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    roundedRect(ctx, archX - ts * 0.2, oy + 10.85 * ts, ts * 0.55, ts * 3.3, 4);
    ctx.fill();
    ctx.stroke();

    // === LANDMARK 10 (Fills NE Empty Plot x=80..88, y=2..9): Sunset Carnival & Ferris Fair ===
    const cfX = ox + 80 * ts;
    const cfY = oy + 2 * ts;
    const cfW = 8 * ts;
    const cfH = 7 * ts;
    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2;
    roundedRect(ctx, cfX, cfY, cfW, cfH, 8);
    ctx.fill();
    ctx.stroke();
    // Striped midway tents
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#0284C7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      roundedRect(ctx, cfX + (0.6 + i * 1.65) * ts, cfY + 4.4 * ts, 1.3 * ts, 1.4 * ts, 3);
      ctx.fill();
      ctx.stroke();
    }
    // Rotating Ferris Wheel!
    const fwX = cfX + 5.7 * ts;
    const fwY = cfY + 2.7 * ts;
    const fwR = 1.9 * ts;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, ts * 0.14);
    ctx.beginPath();
    ctx.arc(fwX, fwY, fwR, 0, Math.PI * 2);
    ctx.stroke();
    const gondolaCols = ['#EC4899', '#F5C451', '#2CD4A7', '#38BDF8', '#A855F7', '#F97316'];
    for (let g = 0; g < 6; g++) {
      const ang = t * 0.65 + (g * Math.PI * 2) / 6;
      const gx = fwX + Math.cos(ang) * fwR;
      const gy = fwY + Math.sin(ang) * fwR;
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fwX, fwY);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.fillStyle = gondolaCols[g];
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(2, ts * 0.34), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (ts >= 8) {
      ctx.fillStyle = '#9A3412';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SUNSET FAIR', cfX + cfW * 0.36, cfY + 1.25 * ts, cfW * 0.56);
    }

    // === LANDMARK 11 (Fills SE-Mid Empty Plot x=80..88, y=29..37): Palms Resort & Oasis Pool ===
    const prX = ox + 80 * ts;
    const prY = oy + 29 * ts;
    const prW = 8 * ts;
    const prH = 8 * ts;
    ctx.fillStyle = '#F5E7D3';
    ctx.strokeStyle = '#7C3AED';
    ctx.lineWidth = 2;
    roundedRect(ctx, prX, prY, prW, prH, 8);
    ctx.fill();
    ctx.stroke();
    // Resort hotel tower (north half)
    ctx.fillStyle = '#E07A5F';
    ctx.strokeStyle = INK;
    roundedRect(ctx, prX + 0.6 * ts, prY + 0.6 * ts, prW - 1.2 * ts, 2.6 * ts, 5);
    ctx.fill();
    ctx.stroke();
    for (let wIdx = 0; wIdx < 5; wIdx++) {
      ctx.fillStyle = isNight ? '#FEF08A' : '#CFE8EF';
      ctx.fillRect(prX + (1.1 + wIdx * 1.25) * ts, prY + 1.45 * ts, 0.75 * ts, 0.9 * ts);
    }
    // Turquoise swimming pool with animated ripples
    const poolX = prX + 1.1 * ts;
    const poolY = prY + 3.8 * ts;
    const poolW = 4.6 * ts;
    const poolH = 3.1 * ts;
    ctx.fillStyle = '#06B6D4';
    ctx.strokeStyle = '#ECFEFF';
    ctx.lineWidth = 1.8;
    roundedRect(ctx, poolX, poolY, poolW, poolH, 6);
    ctx.fill();
    ctx.stroke();
    const prRing = 0.25 + ((t * 0.6) % 1) * 0.65;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(poolX + poolW * 0.5, poolY + poolH * 0.5, ts * prRing, 0, Math.PI * 2);
    ctx.stroke();
    // Umbrellas & loungers
    for (const [ux, uy, uc] of [[6.6, 4.6, '#EC4899'], [6.6, 6.2, '#F5C451']] as const) {
      ctx.fillStyle = uc;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(prX + ux * ts, prY + uy * ts, ts * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (ts >= 8) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PALMS RESORT', prX + prW / 2, prY + 1.15 * ts, prW - 1.2 * ts);
    }

    // === LANDMARK 12 (Fills SE Corner Empty Plot x=80..88, y=42..49): Desert Solar Grid & Substation ===
    const sgX = ox + 80 * ts;
    const sgY = oy + 42.5 * ts;
    const sgW = 8 * ts;
    const sgH = 6.5 * ts;
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.8;
    roundedRect(ctx, sgX, sgY, sgW, sgH, 7);
    ctx.fill();
    ctx.stroke();
    // Gleaming solar panel rows
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const px = sgX + (0.65 + c * 1.45) * ts;
        const py = sgY + (1.35 + r * 2.0) * ts;
        const gleam = 0.72 + Math.sin(t * 2.4 + c * 0.7 + r) * 0.25;
        ctx.fillStyle = '#1D4ED8';
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 1.2;
        roundedRect(ctx, px, py, 1.15 * ts, 1.55 * ts, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = `rgba(191, 219, 254, ${gleam * 0.35})`;
        ctx.fillRect(px + 2, py + 2, 1.15 * ts - 4, 0.42 * ts);
      }
    }
    // Substation battery transformer on east side
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    roundedRect(ctx, sgX + 6.45 * ts, sgY + 1.5 * ts, 1.05 * ts, 3.2 * ts, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = Math.sin(t * 5) > 0 ? '#22C55E' : '#86EFAC';
    ctx.beginPath();
    ctx.arc(sgX + 6.97 * ts, sgY + 2.3 * ts, Math.max(2, ts * 0.2), 0, Math.PI * 2);
    ctx.fill();
    if (ts >= 8) {
      ctx.fillStyle = '#0F172A';
      ctx.font = `800 ${Math.max(5.5, ts * 0.36)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SOLAR GRID', sgX + sgW * 0.46, sgY + 0.75 * ts, sgW * 0.8);
    }

    // Underground utility tunnel pipes + pulsing animated crate dots!
    ctx.save();
    for (const lab of Object.values(LAB_PROPERTY_CATALOG)) {
      const biz = BUSINESS_CATALOG[lab.linkedBusinessId];
      if (!biz) continue;
      const owned = engine.ownedLabs.includes(lab.id);
      const x1 = ox + (lab.cityX + lab.cityW / 2) * ts;
      const y1 = oy + (lab.cityY + lab.cityH / 2) * ts;
      const x2 = ox + (biz.cityX + biz.cityW / 2) * ts;
      const y2 = oy + (biz.cityY + biz.cityH / 2) * ts;
      ctx.strokeStyle = owned ? `${lab.accent}CC` : 'rgba(100, 116, 139, 0.4)';
      ctx.lineWidth = Math.max(2, ts * 0.22);
      ctx.setLineDash([ts * 0.45, ts * 0.35]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (owned) {
        const frac = (t * 0.42 + lab.cityX * 0.1) % 1;
        ctx.fillStyle = lab.accent;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x1 + (x2 - x1) * frac, y1 + (y2 - y1) * frac, Math.max(3, ts * 0.26), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Parked customer cars outside every unlocked restaurant
    for (const biz of Object.values(BUSINESS_CATALOG)) {
      if (!engine.unlockedBusinesses.includes(biz.id)) continue;
      const curbY = oy + (biz.cityY + biz.cityH + 0.48) * ts;
      this.drawCityCar(ctx, ox + (biz.cityX + 1.5) * ts, curbY, ts * 1.15, ts * 0.52, '#E8C24E', true, false, false);
      this.drawCityCar(ctx, ox + (biz.cityX + biz.cityW - 1.5) * ts, curbY, ts * 1.15, ts * 0.52, '#4F8BB8', false, false, false);
    }

    // Animated city streetcars cruising across 3 EW and 4 NS avenues
    const carColors = ['#E8C24E', '#4F8BB8', '#C94B40', '#5EA38C', '#DFDDD3', '#D97B48'];
    for (let i = 0; i < 9; i++) {
      const ry = hRoads[i % hRoads.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const laneY = dir > 0 ? ry + 0.85 : ry + 2.15;
      const raw = (t * (4.1 + (i % 3) * 1.2) + i * 8.7) % (CITY_COLS + 6);
      const cx = ox + (dir > 0 ? raw - 3 : CITY_COLS + 3 - raw) * ts;
      const cy = oy + laneY * ts;
      this.drawCityCar(ctx, cx, cy, ts * 1.45, ts * 0.68, carColors[i % carColors.length], dir > 0, false, isNight);
    }
    for (let i = 0; i < 8; i++) {
      const rx = vRoads[i % vRoads.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const laneX = dir > 0 ? rx + 2.15 : rx + 0.85;
      const raw = (t * (3.6 + (i % 2) * 1.1) + i * 9.4) % (CITY_ROWS + 6);
      const cx = ox + laneX * ts;
      const cy = oy + (dir > 0 ? raw - 3 : CITY_ROWS + 3 - raw) * ts;
      this.drawCityCar(ctx, cx, cy, ts * 0.68, ts * 1.45, carColors[(i + 2) % carColors.length], dir > 0, true, isNight);
    }

    // Patrolling Sheriff Cruiser when Heat >= 45!
    if (engine.heat >= 45) {
      const px = ox + (((t * 4.8) % (CITY_COLS + 4)) - 2) * ts;
      const py = oy + 13.1 * ts;
      const flash = Math.sin(t * 14) > 0;
      ctx.save();
      ctx.fillStyle = flash ? 'rgba(239,68,68,0.34)' : 'rgba(59,130,246,0.34)';
      ctx.beginPath();
      ctx.arc(px, py, ts * 1.45, 0, Math.PI * 2);
      ctx.fill();
      this.drawCityCar(ctx, px, py, ts * 1.6, ts * 0.72, '#F1F5F9', true, false, false);
      ctx.fillStyle = flash ? '#EF4444' : '#3B82F6';
      ctx.beginPath();
      ctx.arc(px - ts * 0.14, py, ts * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash ? '#3B82F6' : '#EF4444';
      ctx.beginPath();
      ctx.arc(px + ts * 0.14, py, ts * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Active Delivery Vans speeding along main avenues!
    engine.vanRuns.forEach((run, idx) => {
      const frac = Math.min(1, run.elapsed / Math.max(1, run.duration));
      const ry = hRoads[idx % 3];
      const vx = ox + (2 + frac * (CITY_COLS - 4)) * ts;
      const vy = oy + (ry + 1.1) * ts;
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      roundedRect(ctx, vx - ts * 1.0, vy - ts * 0.45, ts * 2.0, ts * 0.9, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = RECIPES[run.tier].color;
      ctx.fillRect(vx - ts * 0.85, vy - ts * 0.25, ts * 1.0, ts * 0.5);
      ctx.fillStyle = '#F5C451';
      ctx.beginPath();
      ctx.arc(vx + ts * 0.65, vy - ts * 0.55, ts * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Southern Desert Freight Train along y=50.5!
    const trackY = oy + 50.5 * ts;
    ctx.fillStyle = '#78583C';
    ctx.fillRect(ox, trackY - ts * 0.35, mapW, ts * 0.7);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(ox, trackY - ts * 0.22, mapW, Math.max(1, ts * 0.09));
    ctx.fillRect(ox, trackY + ts * 0.13, mapW, Math.max(1, ts * 0.09));
    const trainHeadX = ((t * 3.1) % (CITY_COLS + 28)) - 14;
    const carCols = ['#D95334', '#1E8A82', '#F59E0B', '#64748B', '#0284C7'];
    for (let c = 0; c < 5; c++) {
      const cx = ox + (trainHeadX - c * 2.9) * ts;
      if (cx < ox - ts * 3 || cx > ox + mapW + ts * 3) continue;
      ctx.fillStyle = c === 0 ? '#1E293B' : carCols[c];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      roundedRect(ctx, cx - ts * 1.2, trackY - ts * 0.52, ts * 2.4, ts * 1.04, 3);
      ctx.fill();
      ctx.stroke();
      if (c === 0) {
        const sp = (t * 2.2) % 1;
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - sp) * 0.65})`;
        ctx.beginPath();
        ctx.arc(cx + ts * 0.5 - sp * ts * 1.6, trackY - ts * 0.65 - sp * ts * 0.9, ts * (0.25 + sp * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Walking sidewalk & park pedestrians
    const pedCols = ['#EF4444', '#3B82F6', '#F59E0B', '#10B981', '#EC4899', '#8B5CF6', '#F97316'];
    for (let i = 0; i < 18; i++) {
      const horizontal = i < 12;
      let px = 0;
      let py = 0;
      if (horizontal) {
        const laneY = hRoads[i % 3] - 0.25;
        const dir = i % 2 === 0 ? 1 : -1;
        const raw = (t * (0.95 + (i % 3) * 0.2) + i * 6.1) % CITY_COLS;
        px = ox + (dir > 0 ? raw : CITY_COLS - raw) * ts;
        py = oy + laneY * ts + Math.sin(t * 6 + i) * ts * 0.05;
      } else {
        const ang = t * 0.42 + (i - 12) * (Math.PI / 3);
        px = fx + Math.cos(ang) * ts * 2.25;
        py = fy + Math.sin(ang) * ts * 1.55;
      }
      ctx.fillStyle = pedCols[i % pedCols.length];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, ts * 0.19), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Scatter desert cacti outside buildings
    const cactiCoords = [
      [1.0, 4.5], [1.0, 20.0], [19.0, 5.2], [38.8, 5.2], [59.0, 5.2],
      [76.0, 12.0], [59.0, 20.0], [38.8, 34.0], [19.0, 34.0], [53.0, 46.0], [74.5, 46.0],
    ];
    for (const [cx, cy] of cactiCoords) {
      ctx.fillStyle = '#4C9A5A';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ox + cx * ts, oy + cy * ts, Math.max(2.5, ts * 0.34), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Draw all 10 RESTAURANTS
    for (const biz of Object.values(BUSINESS_CATALOG)) {
      this.drawCityBusinessPlot(ctx, engine, biz, ox, oy, ts, t);
    }

    // Draw all 6 SECRET LABS
    for (const lab of Object.values(LAB_PROPERTY_CATALOG)) {
      this.drawCityLabPlot(ctx, engine, lab, ox, oy, ts, t);
    }

    // Draw all 3 LAUNDERING FRONTS
    for (const front of Object.values(CITY_FRONTS_CATALOG)) {
      this.drawCityFrontPlot(ctx, engine, front, ox, oy, ts, t);
    }

    // Draw EL DORADO CASINO on East Neon Strip!
    this.drawCityCasinoPlot(ctx, engine, ox, oy, ts, t);

    // Warm streetlight pools turning on automatically at dusk/night!
    if (isNight) {
      ctx.save();
      for (const ry of [10.6, 24.6, 38.6]) {
        for (let lx = 5; lx < CITY_COLS; lx += 10) {
          const sx = ox + lx * ts;
          const sy = oy + ry * ts;
          const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, ts * 2.2);
          g.addColorStop(0, 'rgba(255, 224, 130, 0.35)');
          g.addColorStop(1, 'rgba(255, 224, 130, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, ts * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Tiny gliding flock of desert birds overhead!
    ctx.save();
    ctx.strokeStyle = 'rgba(43, 33, 24, 0.45)';
    ctx.lineWidth = 1.5;
    for (let b = 0; b < 6; b++) {
      const bx = ox + (((t * 2.9 + b * 1.6) % (CITY_COLS + 8)) - 4) * ts;
      const by = oy + (7.5 + Math.sin(t * 0.9 + b) * 2.2 + b * 0.48) * ts;
      const wing = Math.sin(t * 9 + b * 1.7) * ts * 0.16;
      ctx.beginPath();
      ctx.moveTo(bx - ts * 0.22, by + wing);
      ctx.quadraticCurveTo(bx - ts * 0.08, by - wing, bx, by);
      ctx.quadraticCurveTo(bx + ts * 0.08, by - wing, bx + ts * 0.22, by + wing);
      ctx.stroke();
    }
    ctx.restore();

    // District micro-labels along sidewalk curbs (only when zoomed in enough to read cleanly, zero overlap with traffic or plots)
    if (ts >= 11) {
      ctx.save();
      const dFont = Math.max(6.5, ts * 0.34);
      ctx.font = `800 ${dFont}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const streetTags: Array<[string, number, number]> = [
        ['DESERT BLVD', 8.5, 10.45],
        ['OASIS STRIP', 27.0, 10.45],
        ['RETRO STRIP', 47.0, 10.45],
        ['ARTS ROW', 67.0, 10.45],
        ['SUNSET FAIR', 84.0, 10.45],
        ['HIGHWAY 66', 8.5, 24.45],
        ['OLD TOWN SQ', 47.0, 24.45],
        ['NEON STRIP', 84.0, 14.55],
        ['CANYON PKWY', 27.0, 38.45],
        ['MESA HILLS', 67.0, 38.45],
      ];
      for (const [label, tx, ty] of streetTags) {
        const px = ox + tx * ts;
        const py = oy + ty * ts;
        const pw = Math.min(ts * 10, ctx.measureText(label).width + ts * 0.8);
        const ph = dFont + ts * 0.26;
        ctx.fillStyle = 'rgba(43, 33, 24, 0.72)';
        roundedRect(ctx, px - pw / 2, py - ph / 2, pw, ph, Math.max(3, ts * 0.14));
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.fillText(label, px, py + 0.5, pw - 4);
      }
      ctx.restore();
    }

    if (isNight) {
      const dusk = Math.min(1, (engine.dayTime - 0.65) / 0.32);
      ctx.fillStyle = `rgba(28, 22, 46, ${dusk * 0.26})`;
      ctx.fillRect(0, 0, width, height);
    }
    this.drawWeatherFX(ctx, engine, width, height);
  }

  private drawCityCasinoPlot(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    ox: number,
    oy: number,
    ts: number,
    t: number
  ) {
    const selected = engine.selectedCityPlot === 'casino';
    const x = ox + CASINO_DEF.cityX * ts;
    const y = oy + CASINO_DEF.cityY * ts;
    const w = CASINO_DEF.cityW * ts;
    const h = CASINO_DEF.cityH * ts;

    ctx.save();
    ctx.fillStyle = '#9F1239';
    ctx.fillRect(x + w * 0.38, y + h - 2, w * 0.24, ts * 0.85);
    this.drawCityCar(ctx, x + w * 0.2, y + h + ts * 0.52, ts * 2.1, ts * 0.58, '#111827', true, false, false);
    this.drawCityCar(ctx, x + w * 0.8, y + h + ts * 0.52, ts * 2.1, ts * 0.58, '#F8FAFC', false, false, false);
    this.drawPalmTree(ctx, x - ts * 0.4, y + h * 0.85, ts * 1.3, t, 0.8);
    this.drawPalmTree(ctx, x + w + ts * 0.4, y + h * 0.85, ts * 1.3, t, 2.4);

    ctx.fillStyle = 'rgba(245, 196, 81, 0.22)';
    roundedRect(ctx, x - ts * 0.35, y - ts * 0.35, w + ts * 0.7, h + ts * 0.7, 12);
    ctx.fill();

    ctx.fillStyle = CASINO_DEF.color;
    ctx.strokeStyle = selected ? '#FDE047' : CASINO_DEF.accent;
    ctx.lineWidth = selected ? 4.5 : 3;
    roundedRect(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const bx = x + w * (0.08 + (i / 11) * 0.84);
      const on = Math.floor(t * 7 + i) % 3 === 0;
      ctx.fillStyle = on ? '#FEF08A' : '#F59E0B';
      ctx.beginPath();
      ctx.arc(bx, y + ts * 0.35, Math.max(1.8, ts * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }

    const rcx = x + w / 2;
    const rcy = y + h * 0.46;
    ctx.fillStyle = '#0F5132';
    ctx.strokeStyle = '#F5C451';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rcx, rcy, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(rcx, rcy);
    ctx.rotate(t * 1.4);
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.min(w, h) * 0.2, 0);
      ctx.stroke();
    }
    ctx.restore();

    if (ts >= 8.5) {
      const footH = Math.max(ts * 0.85, 8);
      ctx.fillStyle = '#F5C451';
      roundedRect(ctx, x + w * 0.08, y + h - footH - ts * 0.12, w * 0.84, footH, Math.max(3, ts * 0.2));
      ctx.fill();
      ctx.fillStyle = '#2B2118';
      ctx.font = `800 ${Math.max(5.5, ts * 0.36)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PLAY GAMES · CAGE', x + w / 2, y + h - footH * 0.5 - ts * 0.12, w * 0.78);
    }

    const signW = w * 0.96;
    const signH = Math.max(ts * 0.9, 8);
    ctx.fillStyle = '#4C0519';
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = Math.max(1.2, ts * 0.11);
    roundedRect(ctx, x + w / 2 - signW / 2, y - signH * 0.56, signW, signH, Math.max(3, ts * 0.22));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.font = `800 ${Math.max(5.5, ts * 0.4)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EL DORADO CASINO', x + w / 2, y - signH * 0.06, signW - ts * 0.35);
    ctx.restore();
  }

  private drawCityFrontPlot(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    front: (typeof CITY_FRONTS_CATALOG)[CityFrontId],
    ox: number,
    oy: number,
    ts: number,
    t: number
  ) {
    const owned = engine.ownedFronts.includes(front.id);
    const selected = engine.selectedCityPlot === front.id;
    const canBuy = !owned && engine.level >= front.unlockLevel && engine.cleanCash >= front.purchaseCost;
    const x = ox + front.cityX * ts;
    const y = oy + front.cityY * ts;
    const w = front.cityW * ts;
    const h = front.cityH * ts;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    roundedRect(ctx, x + 3, y + 5, w, h, 8);
    ctx.fill();

    ctx.fillStyle = owned ? front.color : '#8B8E94';
    ctx.strokeStyle = selected ? '#F5C451' : owned ? front.accent : canBuy ? '#F59E0B' : INK;
    ctx.lineWidth = selected ? 4 : owned ? 3 : canBuy ? 3 : 2;
    roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    if (owned) {
      if (front.id === 'carwash') {
        ctx.fillStyle = '#E0F2FE';
        roundedRect(ctx, x + w * 0.14, y + h * 0.24, w * 0.72, h * 0.44, 5);
        ctx.fill();
        for (let b = 0; b < 2; b++) {
          const bx = x + w * (0.34 + b * 0.32);
          const by = y + h * 0.46;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(t * (b === 0 ? 4 : -4));
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(w, h) * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-ts * 0.3, 0);
          ctx.lineTo(ts * 0.3, 0);
          ctx.stroke();
          ctx.restore();
        }
      } else if (front.id === 'laundromat') {
        for (let i = 0; i < 3; i++) {
          const wx = x + w * (0.22 + i * 0.28);
          const wy = y + h * 0.46;
          ctx.fillStyle = '#F8FAFC';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(wx, wy, Math.min(w, h) * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(wx + Math.cos(t * 6 + i) * ts * 0.08, wy + Math.sin(t * 6 + i) * ts * 0.08, Math.min(w, h) * 0.06, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#F5C451' : '#38BDF8';
          ctx.globalAlpha = 0.72 + Math.sin(t * 6 + i) * 0.25;
          roundedRect(ctx, x + w * (0.16 + i * 0.25), y + h * 0.28, w * 0.18, h * 0.32, 3);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (ts >= 8.5) {
        const footH = Math.max(ts * 0.78, 8);
        ctx.fillStyle = 'rgba(251, 242, 225, 0.94)';
        roundedRect(ctx, x + w * 0.08, y + h - footH - ts * 0.12, w * 0.84, footH, Math.max(3, ts * 0.18));
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.font = `800 ${Math.max(5.5, ts * 0.36)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+$${front.washBonusPerMin}/m WASH`, x + w / 2, y + h - footH * 0.5 - ts * 0.12, w * 0.76);
      }
    } else {
      if (canBuy) {
        ctx.strokeStyle = `rgba(245, 196, 81, ${0.45 + Math.sin(t * 5) * 0.45})`;
        ctx.lineWidth = 3.5;
        roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 10);
        ctx.stroke();
      }
      const badgeH = Math.max(ts * 0.96, 9);
      const badgeY = y + h * 0.52;
      ctx.fillStyle = canBuy ? '#F5C451' : '#1E293B';
      roundedRect(ctx, x + w * 0.08, badgeY, w * 0.84, badgeH, Math.max(3, ts * 0.2));
      ctx.fill();
      ctx.fillStyle = canBuy ? '#2B2118' : '#F8FAFC';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        engine.level < front.unlockLevel ? `LV.${front.unlockLevel}` : `BUY $${front.purchaseCost}`,
        x + w / 2,
        badgeY + badgeH / 2,
        w * 0.76
      );
    }

    const signW = w * 0.96;
    const signH = Math.max(ts * 0.88, 8);
    ctx.fillStyle = owned ? front.color : '#334155';
    ctx.strokeStyle = owned ? front.accent : '#64748B';
    ctx.lineWidth = Math.max(1.2, ts * 0.1);
    roundedRect(ctx, x + w / 2 - signW / 2, y - signH * 0.54, signW, signH, Math.max(3, ts * 0.2));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FBF2E1';
    ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(front.name.toUpperCase(), x + w / 2, y - signH * 0.06, signW - ts * 0.35);
    ctx.restore();
  }

  private drawCityCar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    cw: number,
    ch: number,
    color: string,
    forward: boolean,
    vertical: boolean,
    isNight: boolean
  ) {
    ctx.save();
    if (isNight) {
      ctx.fillStyle = 'rgba(255, 240, 170, 0.24)';
      ctx.beginPath();
      if (!vertical) {
        const d = forward ? 1 : -1;
        ctx.moveTo(cx + d * cw * 0.5, cy - ch * 0.28);
        ctx.lineTo(cx + d * cw * 1.4, cy - ch * 0.72);
        ctx.lineTo(cx + d * cw * 1.4, cy + ch * 0.72);
        ctx.lineTo(cx + d * cw * 0.5, cy + ch * 0.28);
      } else {
        const d = forward ? 1 : -1;
        ctx.moveTo(cx - cw * 0.28, cy + d * ch * 0.5);
        ctx.lineTo(cx - cw * 0.72, cy + d * ch * 1.4);
        ctx.lineTo(cx + cw * 0.72, cy + d * ch * 1.4);
        ctx.lineTo(cx + cw * 0.28, cy + d * ch * 0.5);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    roundedRect(ctx, cx - cw / 2 + 1.5, cy - ch / 2 + 2, cw, ch, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    roundedRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#CFE8EF';
    roundedRect(ctx, cx - cw * 0.28, cy - ch * 0.28, cw * 0.56, ch * 0.56, 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCityBusinessPlot(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    biz: (typeof BUSINESS_CATALOG)[BusinessId],
    ox: number,
    oy: number,
    ts: number,
    t: number
  ) {
    const owned = engine.unlockedBusinesses.includes(biz.id);
    const active = owned && engine.customization.businessId === biz.id;
    const selected = engine.selectedCityPlot === biz.id;
    const canBuy = !owned && engine.level >= biz.unlockLevel && engine.cleanCash >= biz.purchaseCost;
    const x = ox + biz.cityX * ts;
    const y = oy + biz.cityY * ts;
    const w = biz.cityW * ts;
    const h = biz.cityH * ts;
    const stock = engine.propertyStocks[biz.id] || { food: 0, drink: 0 };
    const theme = FRONT_FLOOR_THEMES[biz.floorHint] || FRONT_FLOOR_THEMES.check_cream;

    ctx.save();
    ctx.fillStyle = 'rgba(43, 33, 24, 0.26)';
    roundedRect(ctx, x + 3, y + 5, w, h, 8);
    ctx.fill();

    ctx.fillStyle = owned ? theme.a : '#B8A890';
    ctx.strokeStyle = selected ? '#F5C451' : active ? '#10B981' : canBuy ? '#F59E0B' : INK;
    ctx.lineWidth = selected ? 4 : active ? 3.5 : canBuy ? 3 : 2.2;
    roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    if (owned) {
      const cw = w / 4;
      const ch = h / 3;
      for (let gy = 0; gy < 3; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          ctx.fillStyle = (gx + gy) % 2 === 0 ? theme.a : theme.b;
          ctx.fillRect(x + 2 + gx * cw, y + h * 0.24 + gy * (ch * 0.72), cw - 1, ch * 0.72 - 1);
        }
      }
      ctx.fillStyle = biz.primaryColor;
      ctx.fillRect(x + w * 0.1, y + h * 0.34, w * 0.8, h * 0.16);
      const stripes = 6;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? biz.awningA : biz.awningB;
        ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 0.5, h * 0.22);
      }
      for (let p = 0; p < 3; p++) {
        const px = x + w * (0.24 + p * 0.26) + Math.sin(t * 2 + p * 2.1 + biz.cityX) * ts * 0.25;
        const py = y + h * 0.68 + Math.cos(t * 1.7 + p * 1.5) * ts * 0.18;
        ctx.fillStyle = p === 0 ? biz.secondaryColor : '#FBF2E1';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2, ts * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (ts >= 8.5) {
        const footH = Math.max(ts * 0.78, 8);
        ctx.fillStyle = 'rgba(251, 242, 225, 0.94)';
        roundedRect(ctx, x + w * 0.08, y + h - footH - ts * 0.12, w * 0.84, footH, Math.max(3, ts * 0.18));
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.font = `800 ${Math.max(5.5, ts * 0.36)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `${biz.foodPlural} ${stock.food} · +$${biz.passiveIncomePerMin}/m`,
          x + w / 2,
          y + h - footH * 0.5 - ts * 0.12,
          w * 0.76
        );
      }
      const pipProg = (t * 0.45 + biz.cityX * 0.13) % 1;
      ctx.save();
      ctx.globalAlpha = Math.sin(pipProg * Math.PI) * 0.85;
      ctx.fillStyle = '#10B981';
      ctx.font = `800 ${Math.max(6, ts * 0.44)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('$', x + w * 0.85, y + h * 0.34 - pipProg * ts * 1.15);
      ctx.restore();
      if (biz.id === 'pizza' || biz.id === 'burger' || biz.id === 'noodle' || biz.id === 'taco' || biz.id === 'bakery' || biz.id === 'steakhouse') {
        const sp = (t * 0.55 + biz.cityY * 0.2) % 1;
        ctx.fillStyle = `rgba(255, 250, 240, ${(1 - sp) * 0.55})`;
        ctx.beginPath();
        ctx.arc(x + w * 0.22 + sp * ts * 0.4, y + h * 0.12 - sp * ts * 1.2, ts * (0.2 + sp * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#9C8D78';
      ctx.fillRect(x + 2, y + 2, w - 4, h * 0.24);
      ctx.strokeStyle = 'rgba(43,33,24,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.15, y + h * 0.32);
      ctx.lineTo(x + w * 0.85, y + h * 0.78);
      ctx.moveTo(x + w * 0.85, y + h * 0.32);
      ctx.lineTo(x + w * 0.15, y + h * 0.78);
      ctx.stroke();

      if (canBuy) {
        ctx.strokeStyle = `rgba(245, 196, 81, ${0.45 + Math.sin(t * 5) * 0.45})`;
        ctx.lineWidth = 3.5;
        roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 10);
        ctx.stroke();
      }
      const badgeH = Math.max(ts * 0.98, 9);
      const badgeY = y + h * 0.52;
      ctx.fillStyle = canBuy ? '#F5C451' : '#2B2118';
      roundedRect(ctx, x + w * 0.08, badgeY, w * 0.84, badgeH, Math.max(3, ts * 0.2));
      ctx.fill();
      ctx.fillStyle = canBuy ? '#2B2118' : '#FBF2E1';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        engine.level < biz.unlockLevel ? `LV.${biz.unlockLevel} · $${biz.purchaseCost}` : `BUY $${biz.purchaseCost}`,
        x + w / 2,
        badgeY + badgeH / 2,
        w * 0.76
      );
    }

    const signW = w * 0.96;
    const signH = Math.max(ts * 0.88, 8);
    const sx = x + w / 2 - signW / 2;
    const sy = y - signH * 0.54;
    ctx.fillStyle = owned ? biz.secondaryColor : '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, ts * 0.1);
    roundedRect(ctx, sx, sy, signW, signH, Math.max(3, ts * 0.2));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FBF2E1';
    ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(biz.name.toUpperCase(), x + w / 2, sy + signH / 2 + 0.5, signW - ts * 0.35);
    ctx.restore();
  }

  private drawCityLabPlot(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    lab: (typeof LAB_PROPERTY_CATALOG)[keyof typeof LAB_PROPERTY_CATALOG],
    ox: number,
    oy: number,
    ts: number,
    t: number
  ) {
    const owned = engine.ownedLabs.includes(lab.id);
    const active = owned && engine.activeLabId === lab.id;
    const selected = engine.selectedCityPlot === lab.id;
    const canBuy = !owned && engine.level >= lab.unlockLevel && engine.cleanCash >= lab.purchaseCost;
    const x = ox + lab.cityX * ts;
    const y = oy + lab.cityY * ts;
    const w = lab.cityW * ts;
    const h = lab.cityH * ts;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    roundedRect(ctx, x + 3, y + 5, w, h, 8);
    ctx.fill();

    ctx.fillStyle = owned ? lab.floorColorA : '#334155';
    ctx.strokeStyle = selected ? '#F5C451' : active ? lab.accent : canBuy ? '#F59E0B' : '#0F172A';
    ctx.lineWidth = selected ? 4 : active ? 3.5 : canBuy ? 3 : 2.2;
    roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    if (owned) {
      for (let r = 0; r < 3; r++) {
        ctx.fillStyle = lab.accent;
        roundedRect(ctx, x + w * 0.14, y + h * (0.24 + r * 0.2), w * 0.28, h * 0.12, 3);
        ctx.fill();
      }
      const pulse = 0.8 + Math.sin(t * 4 + lab.cityX) * 0.2;
      ctx.fillStyle = lab.accent;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x + w * 0.72, y + h * 0.48, Math.min(w, h) * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (ts >= 8.5) {
        const footH = Math.max(ts * 0.78, 8);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        roundedRect(ctx, x + w * 0.08, y + h - footH - ts * 0.12, w * 0.84, footH, Math.max(3, ts * 0.18));
        ctx.fill();
        ctx.fillStyle = lab.accent;
        ctx.font = `800 ${Math.max(5.5, ts * 0.35)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          lab.productChain[2].split(' ').slice(0, 2).join(' '),
          x + w / 2,
          y + h - footH * 0.5 - ts * 0.12,
          w * 0.76
        );
      }
      const vp = (t * 0.5 + lab.cityX * 0.17) % 1;
      ctx.fillStyle = lab.accent;
      ctx.globalAlpha = (1 - vp) * 0.4;
      ctx.beginPath();
      ctx.arc(x + w * 0.72, y + h * 0.2 - vp * ts * 1.25, ts * (0.18 + vp * 0.24), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      if (canBuy) {
        ctx.strokeStyle = `rgba(245, 196, 81, ${0.45 + Math.sin(t * 5) * 0.45})`;
        ctx.lineWidth = 3.5;
        roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 10);
        ctx.stroke();
      }
      ctx.fillStyle = '#475569';
      roundedRect(ctx, x + w * 0.12, y + h * 0.22, w * 0.76, h * 0.52, 5);
      ctx.fill();
      const badgeH = Math.max(ts * 0.96, 9);
      const badgeY = y + h * 0.52;
      ctx.fillStyle = canBuy ? '#F5C451' : '#0F172A';
      roundedRect(ctx, x + w * 0.08, badgeY, w * 0.84, badgeH, Math.max(3, ts * 0.2));
      ctx.fill();
      ctx.fillStyle = canBuy ? '#0F172A' : '#E2E8F0';
      ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        engine.level < lab.unlockLevel ? `LV.${lab.unlockLevel}` : `$${lab.purchaseCost}`,
        x + w / 2,
        badgeY + badgeH / 2,
        w * 0.76
      );
    }

    const signW = w * 0.96;
    const signH = Math.max(ts * 0.88, 8);
    ctx.fillStyle = owned ? '#0F172A' : '#1E293B';
    ctx.strokeStyle = owned ? lab.accent : '#64748B';
    ctx.lineWidth = Math.max(1.2, ts * 0.1);
    roundedRect(ctx, x + w / 2 - signW / 2, y - signH * 0.54, signW, signH, Math.max(3, ts * 0.2));
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = owned ? lab.accent : '#CBD5E1';
    ctx.font = `800 ${Math.max(5.5, ts * 0.38)}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lab.name.toUpperCase(), x + w / 2, y - signH * 0.06, signW - ts * 0.35);
    ctx.restore();
  }
}
