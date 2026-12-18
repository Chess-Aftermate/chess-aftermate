import { z } from 'zod';

/**
 * The parts of chess.com's responses the extension uses, written from captured responses
 * (docs/SPIKE.md). Unknown fields are dropped, so additions on their side change nothing here.
 */
const player = z.object({ username: z.string(), color: z.enum(['white', 'black']), rating: z.number().optional() });

export const callbackSchema = z.object({
  game: z.object({
    id: z.number(),
    isFinished: z.boolean(),
    isLiveGame: z.boolean(),
    /** `chess` for standard games; variants use other names. */
    type: z.string(),
    /** TCN, the same string as the public API's `tcn`. */
    moveList: z.string(),
    plyCount: z.number(),
    /**
     * Tenths of a second left after each ply, comma-separated. One more value may follow the last ply:
     * the clock of the side to move when the game ended. Use only the first `plyCount`.
     */
    moveTimestamps: z.string().optional(),
    pgnHeaders: z.object({
      Result: z.string(),
      White: z.string(),
      Black: z.string(),
      Date: z.string(),
      WhiteElo: z.number().optional(),
      BlackElo: z.number().optional(),
      TimeControl: z.string().optional(),
      ECO: z.string().optional(),
      FEN: z.string().optional(),
    }),
  }),
  players: z.object({ top: player, bottom: player }),
});

const publicPlayer = z.object({ username: z.string(), rating: z.number(), result: z.string() });

/** Leaves out `accuracies`: the product never uses another site's review output. */
export const publicGameSchema = z.object({
  url: z.string(),
  pgn: z.string(),
  tcn: z.string(),
  time_control: z.string(),
  time_class: z.string(),
  rules: z.string(),
  end_time: z.number(),
  white: publicPlayer,
  black: publicPlayer,
});

export type CallbackResponse = z.infer<typeof callbackSchema>;
export type PublicGame = z.infer<typeof publicGameSchema>;
