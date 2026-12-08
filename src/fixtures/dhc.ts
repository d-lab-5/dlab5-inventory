// A profile shaped like DigitalHome.Cloud's: its own host and DHC mark, Maker-5
// as the foreign system, rooms of the twin, its older /id/?t= tags as aliases,
// every article unit by unit, and units taking on the home of their place.
import { configure } from "../profile.js";

export const DHC = configure({
  labelHost: "PORTAL.DIGITALHOME.CLOUD",
  ownUrl: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:digitalhome\.cloud|amplifyapp\.com)\/t\/([0-9a-z]{6})\/?$/i,
  foreign: [{ system: "maker5", url: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:maker5\.cloud|maker-5\.cloud)\/t\/([0-9a-z]{6})\/?$/i, mark: "M5" }],
  families: [{ code: "dhc", mark: "DHC" }],
  categories: [
    { code: "equipment", top: "equipment", label: { en: "Equipment" } },
    { code: "equipment/router", top: "equipment", label: { en: "Router" } },
    { code: "other", top: "other", label: { en: "Other" } },
  ],
  rooms: true,
  tracking: ["serial"],
  spacesFollowPlaces: true,
  alias: (raw) => {
    const m = /^https?:\/\/[^/]+(?:\/[a-z]{2})?\/id\/?\?t=(t-[23456789abcdefghjkmnpqrstuvwxyz]{10})$/i.exec(raw.trim());
    return m ? `tag:${m[1].toLowerCase()}` : null;
  },
});
