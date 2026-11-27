/**
 * The admin's god mode and invisibility put back at once after noclip gives the ped back to the world (landing, a
 * teleport, a stop), so nobody sees the admin for the moment before the 1 s hold. `moderation.ts` sets it; a module of
 * its own so noclip does not import moderation (which imports noclip).
 */
export const holds = { reapply: (): void => undefined };
