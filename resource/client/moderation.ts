import { cache, every, onServerEvent, onStop } from "@aicore8/lib/client";
import { EVENTS } from "common/admin";
import { holds } from "./holds";
import { noclip } from "./noclip/toggle";

/**
 * God mode and invisibility for the admin, while the server says so (kora_admin relay.lua, GPL-3.0; WHIP
 * tools/player.lua, LGPL-3.0). Both are held once a second (a respawn makes a new ped, and leaving noclip makes the ped
 * visible and mortal again); invisible hides the ped from everyone and draws it for the admin at reduced alpha every
 * frame. Noclip keeps its own look while it flies.
 */
let godOn = false;
let hidden = false;

function applyGod(on: boolean): void {
  SetEntityInvincible(cache.ped, on);
  SetPlayerInvincible(PlayerId(), on);
}

const godJob = every(1000, () => applyGod(true), {
  active: false,
  name: "admin god mode",
});

function hide(): void {
  const ped = cache.ped;
  if (noclip.on || (!IsEntityVisible(ped) && GetEntityAlpha(ped) === 128))
    return;
  SetEntityVisible(ped, false, false);
  SetEntityAlpha(ped, 128, false);
}

const hideJob = every(1000, hide, { active: false, name: "admin invisible" });

function setHidden(on: boolean): void {
  hidden = on;
  hideJob.set(on);
  if (on) {
    hide();
  } else {
    SetEntityVisible(cache.ped, true, false);
    ResetEntityAlpha(cache.ped);
  }
  frame.set(on);
}

const frame = every(0, () => SetEntityLocallyVisible(cache.ped), {
  active: false,
  name: "admin invisible draw",
});

holds.reapply = () => {
  if (godOn) applyGod(true);
  if (hidden) hide();
};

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
