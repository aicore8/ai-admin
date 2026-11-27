import { every, isOnline, notify, PlayerMap } from "@aicore8/lib/server";
import { Locale } from "common";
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
const frozen = new PlayerMap<true>({ onDrop: () => hold.set(frozen.size > 0) });
/** A respawn makes a new ped: the freeze is put on it again once a second, only while someone is frozen. */
const hold = every(
  1000,
  () => {
    for (const source of frozen.keys())
      FreezeEntityPosition(GetPlayerPed(String(source)), true);
  },
  { active: false, name: "admin freeze" },
);
const god = new PlayerMap<true>();
const invisible = new PlayerMap<true>();
/** Where each player stood before the last admin teleport that moved them. */
const before = new PlayerMap<TeleportPoint>();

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
    const on = toggle(frozen, target);
    hold.set(frozen.size > 0);
    FreezeEntityPosition(GetPlayerPed(String(target)), on);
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
    emitNet(EVENTS.god, source, on);
    actionLog(on ? "god mode on" : "god mode off", source);
    return null;
  },

  invisible(source: number): Result {
    const on = toggle(invisible, source);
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
