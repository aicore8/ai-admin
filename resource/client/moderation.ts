import { cache, every, onServerEvent, onStop } from "@aicore8/lib/client";
import { EVENTS } from "common/admin";

/**
 * God mode and invisibility for the admin, while the server says so (kora_admin relay.lua, GPL-3.0; WHIP
 * tools/player.lua, LGPL-3.0). God mode is held once a second (a respawn makes a new ped); invisible hides the ped from
 * everyone and draws it for the admin at reduced alpha every frame.
 */
let godOn = false;
let hidden = false;
let frame: number | null = null;

function applyGod(on: boolean): void {
  SetEntityInvincible(cache.ped, on);
  SetPlayerInvincible(PlayerId(), on);
}

const godJob = every(1000, () => applyGod(true), {
  active: false,
  name: "admin god mode",
});

function setHidden(on: boolean): void {
  hidden = on;
  const ped = cache.ped;
  SetEntityVisible(ped, !on, false);
  if (on) {
    SetEntityAlpha(ped, 128, false);
    frame ??= setTick(() => SetEntityLocallyVisible(cache.ped));
  } else {
    ResetEntityAlpha(ped);
    if (frame !== null) clearTick(frame);
    frame = null;
  }
}

onServerEvent(EVENTS.god, { args: ([on]) => [on === true] as const }, (on) => {
  godOn = on;
  godJob.set(on);
  applyGod(on);
});

onServerEvent(
  EVENTS.invisible,
  { args: ([on]) => [on === true] as const },
  (on) => setHidden(on),
);

onStop(() => {
  if (godOn) applyGod(false);
  if (hidden) setHidden(false);
});
