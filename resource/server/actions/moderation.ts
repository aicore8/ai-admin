import {
  every,
  isOnline,
  notify,
  onCharacter,
  PlayerMap,
} from "@aicore8/lib/server";
import { Locale } from "common";
import { ADMIN } from "@aicore8/shared";
import { EVENTS, type TeleportPoint } from "common/admin";
import { actionLog } from "../actionLog";
import { pos } from "./position";
import type { Result } from "./result";

/**
 * Moderation basics (kora_admin moderation.lua / teleport.lua, GPL-3.0; WHIP tools/player.lua, LGPL-3.0): freeze a
 * player in place (server-side, the RPC native), god mode and invisibility for the admin (the admin's client holds
 * them while the server says so), and a way back from the last admin teleport: `tpback` for the admin,
 * `sendback` for a player who was brought.
 */
/** Frozen players with the vehicle frozen with them (0 = none). */
const frozen = new PlayerMap<number>({
  onDrop: (_source, vehicle) => {
    if (vehicle && DoesEntityExist(vehicle))
      FreezeEntityPosition(vehicle, false);
    hold.set(frozen.size > 0);
  },
});

/** Freezes the ped and the vehicle it drives (a ped in a vehicle is attached to it: freezing the ped alone lets it drive on). */
function freeze(source: number): void {
  const ped = GetPlayerPed(String(source));
  if (!ped) return;
  FreezeEntityPosition(ped, true);
  const vehicle = GetVehiclePedIsIn(ped, false);
  if (vehicle && GetPedInVehicleSeat(vehicle, -1) === ped) {
    // Moved into another vehicle as driver: the one before is let go.
    const before = frozen.get(source) ?? 0;
    if (before && before !== vehicle && DoesEntityExist(before))
      FreezeEntityPosition(before, false);
    FreezeEntityPosition(vehicle, true);
    frozen.set(source, vehicle);
  }
}

function unfreeze(source: number): void {
  const vehicle = frozen.get(source) ?? 0;
  frozen.delete(source);
  const ped = GetPlayerPed(String(source));
  if (ped) FreezeEntityPosition(ped, false);
  if (vehicle && DoesEntityExist(vehicle)) FreezeEntityPosition(vehicle, false);
}
/** A respawn makes a new ped: the freeze is put on it again once a second, only while someone is frozen. */
const hold = every(
  1000,
  () => {
    for (const source of frozen.keys()) freeze(source);
  },
  { active: false, name: "admin freeze" },
);
const god = new PlayerMap<true>({ onDrop: () => rankJob.set(holding()) });
const invisible = new PlayerMap<true>({
  onDrop: () => rankJob.set(holding()),
});
const holding = () => god.size + invisible.size > 0;

/** Still allowed: the panel's admin ACE (menu) or the command's own ACE (`/god`, `/invisible`). */
const mayKeep = (source: number, name: "god" | "invisible") =>
  IsPlayerAceAllowed(String(source), ADMIN.ace) ||
  IsPlayerAceAllowed(String(source), `command.${name}`);

/** An admin whose rank was taken away loses god mode and invisibility (checked every 5 s while someone has one). */
const rankJob = every(
  5000,
  () => {
    for (const [map, name] of [
      [god, "god"],
      [invisible, "invisible"],
    ] as const)
      for (const source of map.keys())
        if (!mayKeep(source, name)) {
          map.delete(source);
          emitNet(EVENTS[name], source, false);
          actionLog(`${name} ended: no longer allowed`, source);
        }
    rankJob.set(holding());
  },
  { active: false, name: "admin rank check" },
);
/** Where each player stood before the last admin teleport that moved them. */
const before = new PlayerMap<TeleportPoint>();

// A spot belongs to the character that stood there: a switch forgets it.
onCharacter({ unloaded: (source) => before.delete(source) });

/** Called by every admin teleport just before it moves `who`. */
export function rememberBefore(who: number): void {
  before.set(who, pos(who));
}

function toggle(map: PlayerMap<true>, source: number): boolean {
  const on = !map.has(source);
  if (on) map.set(source, true);
  else map.delete(source);
  return on;
}

export const moderationActions = {
  freezePlayer(source: number, target: number): Result {
    if (target === source || !isOnline(target)) return "ERR_TARGET";
    const on = !frozen.has(target);
    if (on) {
      frozen.set(target, 0);
      freeze(target);
    } else unfreeze(target);
    hold.set(frozen.size > 0);
    notify(target, Locale(on ? "NOTIFY_FROZEN" : "NOTIFY_UNFROZEN"), "info");
    // From the console the command line itself is the answer.
    if (source > 0)
      notify(
        source,
        Locale(on ? "NOTIFY_FROZE" : "NOTIFY_UNFROZE", target),
        "success",
      );
    actionLog(on ? "froze a player" : "unfroze a player", source, target);
    return null;
  },

  god(source: number): Result {
    const on = toggle(god, source);
    rankJob.set(holding());
    emitNet(EVENTS.god, source, on);
    actionLog(on ? "god mode on" : "god mode off", source);
    return null;
  },

  invisible(source: number): Result {
    const on = toggle(invisible, source);
    rankJob.set(holding());
    emitNet(EVENTS.invisible, source, on);
    actionLog(on ? "invisible on" : "invisible off", source);
    return null;
  },

  tpback(source: number): Result {
    const point = before.get(source);
    if (!point) return "ERR_NO_BACK";
    rememberBefore(source);
    emitNet(EVENTS.teleport, source, point);
    actionLog("went back", source, undefined, { ...point });
    return null;
  },

  sendback(source: number, target: number): Result {
    if (target === source || !isOnline(target)) return "ERR_TARGET";
    const point = before.get(target);
    if (!point) return "ERR_NO_BACK";
    before.delete(target);
    emitNet(EVENTS.teleport, target, point);
    actionLog("sent a player back", source, target, { ...point });
    return null;
  },
};
