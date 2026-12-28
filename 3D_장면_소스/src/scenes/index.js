import { gasrange } from "../range.jsx";
import * as water from "./water.jsx";
import * as wall from "./wall.jsx";
import * as power from "./power.jsx";
import * as door from "./door.jsx";
import * as win from "./window.jsx";

export const SCENES = { gasrange, faucet: water.faucet, "toilet-run": water.toiletRun, "toilet-clog": water.toiletClog, drain: water.drain, shower: water.shower, frozen: water.frozen,
  silicone: wall.silicone, grout: wall.grout, ceiling: wall.ceiling, "wall-hole": wall.wallHole, wallpaper: wall.wallpaper, mold: wall.mold,
  breaker: power.breaker, light: power.light, outlet: power.outlet, aircon: power.aircon, boiler: power.boiler,
  door: door.door, doorswap: door.doorswap, frameswap: door.frameswap, sill: door.sill, knob: door.knob, doorlock: door.doorlock,
  screen: win.screen, draft: win.draft, glass: win.glass, glassdoor: win.glassdoor };
