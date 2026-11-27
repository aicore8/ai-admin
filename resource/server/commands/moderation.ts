import { addCommand } from "@aicore8/lib/server";
import { Locale } from "common";
import { actions } from "../actions";
import { id } from "../commandParams";
import { answer, self } from "../commandReply";

/** Moderation: freeze a player, god mode, invisible, back from the last admin teleport. */
addCommand(
  "freeze",
  { help: Locale("COMMAND_FREEZE"), restricted: true, params: [id] },
  (source, args) => answer(source, actions.freezePlayer(source, args.id)),
);
addCommand("god", { help: Locale("COMMAND_GOD"), restricted: true }, (source) =>
  answer(
    source,
    self(source, () => actions.god(source)),
  ),
);
addCommand(
  "invisible",
  { help: Locale("COMMAND_INVISIBLE"), restricted: true },
  (source) =>
    answer(
      source,
      self(source, () => actions.invisible(source)),
    ),
);
addCommand(
  "tpback",
  { help: Locale("COMMAND_TPBACK"), restricted: true },
  (source) =>
    answer(
      source,
      self(source, () => actions.tpback(source)),
    ),
);
addCommand(
  "sendback",
  { help: Locale("COMMAND_SENDBACK"), restricted: true, params: [id] },
  (source, args) => answer(source, actions.sendback(source, args.id)),
);
