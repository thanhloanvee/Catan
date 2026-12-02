// Host-only, lobby-only: change what is played after the room was made (map / expansions, seat
// count, goal, 5-6 player turns). Mirrors the online setup of the home screen. Fewer seats than
// players already seated cannot be picked (the server refuses it too: SEATS_TAKEN); Highlands is
// for 2-4 players, so it is locked while more than 4 sit in the room.
import { useEffect, useState } from 'react';
import { SCENARIOS, SCENARIO_IDS } from '@hexgame/engine';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { asLargeTableMode, type LargeTableMode, type RoomOptions } from '../net/protocol';

export interface RoomSettingsProps {
  playerCount: number;
  options: RoomOptions;
  /** Players already seated (bots too): the smallest seat count allowed. */
  seated: number;
  onSave: (playerCount: number, options: RoomOptions) => void;
  onClose: () => void;
}

type ModeKey = 'base' | 'sh' | 'tl' | 'hl';

export function RoomSettings({ playerCount, options, seated, onSave, onClose }: RoomSettingsProps) {
  const { t } = useI18n();
  const [sh, setSh] = useState(options.expansion === 'strongholds');
  const [tl, setTl] = useState(!!options.tidelands);
  const [hl, setHl] = useState(!!options.highlands);
  const [scenario, setScenario] = useState<string>(options.tidelands ?? SCENARIO_IDS[0]);
  const [hlMap, setHlMap] = useState<'variable' | 'starter'>(options.highlands ?? 'variable');
  const [count, setCount] = useState(playerCount);
  const [vp, setVp] = useState(options.vpToWin ? String(options.vpToWin) : '');
  const [largeMode, setLargeMode] = useState<LargeTableMode>(options.largeTableMode ?? 'normal');

  const minSeats = Math.max(2, seated);
  const hlLocked = minSeats > 4;
  const maxSeats = hl ? 4 : 6;

  useEffect(() => {
    if (count > maxSeats) setCount(maxSeats);
  }, [count, maxSeats]);
  // A scenario that does not combine with Strongholds falls back to the first one that does.
  useEffect(() => {
    if (sh && tl && !SCENARIOS[scenario]?.strongholds) {
      const ok = SCENARIO_IDS.find((id) => SCENARIOS[id].strongholds);
      if (ok) setScenario(ok);
    }
  }, [sh, tl, scenario]);

  const on: Record<ModeKey, boolean> = { base: !sh && !tl && !hl, sh, tl, hl };
  const pick = (k: ModeKey) => {
    if (k === 'base') {
      setSh(false);
      setTl(false);
      setHl(false);
    } else if (k === 'hl') {
      setSh(false);
      setTl(false);
      setHl(true);
    } else {
      setHl(false);
      if (k === 'sh') setSh((v) => !v);
      else setTl((v) => !v);
    }
  };

  const save = () => {
    const next: RoomOptions = {};
    if (hl) next.highlands = hlMap;
    else {
      // The expansions have no extra build phase: they fall back to normal turns.
      if (count >= 5) next.largeTableMode = (sh || tl) && largeMode === 'extraBuild' ? 'normal' : largeMode;
      if (sh) next.expansion = 'strongholds';
      if (tl) next.tidelands = scenario;
    }
    const n = Number.parseInt(vp, 10);
    if (vp.trim() && Number.isInteger(n) && n >= 1 && n <= 100) next.vpToWin = n;
    onSave(count, next);
  };

  const counts = Array.from({ length: maxSeats - 1 }, (_, i) => i + 2);
  return (
    <Dialog title={t('room_settings')} onClose={onClose} className="room-settings">
      <div className="hub-form room-settings-form">
        <div className="hub-row">
          <span className="hub-label">{t('hub_modesTitle')}</span>
          <div className="room-modes" role="group" aria-label={t('hub_modesTitle')}>
            {(['base', 'sh', 'tl', 'hl'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={on[k] ? 'room-mode on' : 'room-mode'}
                aria-pressed={on[k]}
                data-mode={k}
                disabled={k === 'hl' && hlLocked}
                title={k === 'hl' && hlLocked ? t('room_hlLocked') : undefined}
                onClick={() => pick(k)}
              >
                {t(`hub_mode_${k}`)}
              </button>
            ))}
          </div>
        </div>
        {tl && (
          <label className="hub-field">
            <span>{t('tl_scenario')}</span>
            <span className="hub-select">
              <select value={scenario} onChange={(e) => setScenario(e.target.value)} data-testid="room-scenario">
                {SCENARIO_IDS.map((sc) => (
                  <option key={sc} value={sc} disabled={sh && !SCENARIOS[sc].strongholds}>
                    {t(`sc_${sc}`)}
                    {sh && !SCENARIOS[sc].strongholds ? ` — ${t('tl_combineNo')}` : ''}
                  </option>
                ))}
              </select>
            </span>
          </label>
        )}
        {hl && (
          <label className="hub-field">
            <span>{t('hub_hlMap')}</span>
            <span className="hub-select">
              <select value={hlMap} onChange={(e) => setHlMap(e.target.value === 'starter' ? 'starter' : 'variable')}>
                <option value="variable">{t('hl_variable')}</option>
                <option value="starter">{t('hl_starter')}</option>
              </select>
            </span>
          </label>
        )}
        <div className="hub-row">
          <span className="hub-label" id="room-count">
            {t('hub_seats')}
          </span>
          <div className="hub-counts" role="radiogroup" aria-labelledby="room-count">
            {counts.map((n) => {
              const blocked = n < minSeats;
              return (
                <label
                  key={n}
                  className={`hub-count${n === count ? ' on' : ''}${blocked ? ' off' : ''}`}
                  title={blocked ? t('room_seatsTaken', { n: seated }) : undefined}
                >
                  <input type="radio" name="room-count" className="sr-only" checked={n === count} disabled={blocked} onChange={() => setCount(n)} aria-label={String(n)} />
                  <span aria-hidden="true">{n}</span>
                </label>
              );
            })}
          </div>
        </div>
        {minSeats > 2 && <p className="hub-hint room-settings-hint">{t('room_seatsHint', { n: seated })}</p>}
        <div className="hub-adv">
          <label className="hub-field">
            <span>{t('online_vp')}</span>
            <input type="number" min={1} max={100} value={vp} placeholder={t('online_vp_hint')} onChange={(e) => setVp(e.target.value)} />
          </label>
          {count >= 5 && !hl && (
            <label className="hub-field">
              <span>{t('online_mode')}</span>
              <span className="hub-select">
                <select value={(sh || tl) && largeMode === 'extraBuild' ? 'normal' : largeMode} onChange={(e) => setLargeMode(asLargeTableMode(e.target.value))}>
                  <option value="normal">{t('online_mode_normal')}</option>
                  <option value="paired">{t('online_mode_paired')}</option>
                  {!sh && !tl && <option value="extraBuild">{t('online_mode_extraBuild')}</option>}
                </select>
              </span>
            </label>
          )}
        </div>
        <p className="hub-hint room-settings-hint">{t('room_readyAgain')}</p>
        <div className="dialog-actions">
          <Button variant="ghost" onClick={onClose}>
            {t('dlg_cancel')}
          </Button>
          <Button variant="primary" onClick={save}>
            {t('room_save')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
