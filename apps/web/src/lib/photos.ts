/**
 * Photographs used on the site, all from Unsplash under the Unsplash License
 * (free to use; credit given in the site footer). Loaded from Unsplash's own
 * image CDN at the size each screen needs.
 */
export interface SitePhoto {
  /** https://images.unsplash.com/photo-... without query parameters. */
  src: string;
  alt: string;
  /** Photographer's Unsplash username, for the credit line. */
  credit: string;
  /** CSS object-position, to keep faces in frame when cropped. */
  position?: string;
}

const base = "https://images.unsplash.com/";

export const PHOTOS = {
  sofaCall: {
    src: `${base}photo-1714646184429-810b4984bd83`,
    alt: "A smiling man on his sofa, waving on a video call",
    credit: "silverkblack",
    position: "50% 30%",
  },
  phoneWave: {
    src: `${base}photo-1733246548434-2f19d084f34d`,
    alt: "A young man waving at his phone during a video call",
    credit: "seyce",
    position: "50% 25%",
  },
  ankaraPhone: {
    src: `${base}photo-1680879275304-bbe20f7e28fb`,
    alt: "A woman in an ankara dress smiling at her phone",
    credit: "ahmed_nasiru",
    position: "50% 25%",
  },
  readingAtHome: {
    src: `${base}photo-1612477954469-c6a60de89802`,
    alt: "A woman reading her Bible at home",
    credit: "alexandrajf",
    position: "55% 40%",
  },
  coupleLaptop: {
    src: `${base}photo-1739298061679-eaca0f50c554`,
    alt: "A couple on their sofa joining a study on a laptop",
    credit: "ninthgrid_",
    position: "50% 35%",
  },
  praying: {
    src: `${base}photo-1626955863358-d2f9e3f37d33`,
    alt: "A person with head bowed in prayer",
    credit: "gracious_adebayo",
    position: "50% 35%",
  },
  worshipGele: {
    src: `${base}photo-1725245997915-f9ef3912267f`,
    alt: "Women in colourful geles worshipping together",
    credit: "kwemzi",
    position: "50% 30%",
  },
  worshipRedScarf: {
    src: `${base}photo-1725245997924-632b5673e18a`,
    alt: "A woman in a white dress and red head scarf in worship",
    credit: "kwemzi",
    position: "50% 25%",
  },
  motherChild: {
    src: `${base}photo-1605502138149-515918959ca9`,
    alt: "A woman in red reading at home with a child beside her",
    credit: "osarugue",
    position: "50% 35%",
  },
  handsBible: {
    src: `${base}photo-1684748534650-1c8954079b0c`,
    alt: "Hands holding an open Bible",
    credit: "wkumedia",
  },
  benchReading: {
    src: `${base}photo-1528736189815-2cc50c5586f2`,
    alt: "A young man reading his Bible on a bench outdoors",
    credit: "gift_habeshaw",
    position: "50% 40%",
  },
  outdoorReading: {
    src: `${base}photo-1516182823370-7a5fa91445c3`,
    alt: "A young woman reading outdoors under the trees",
    credit: "gift_habeshaw",
    position: "50% 35%",
  },
  youthGroup: {
    src: `${base}photo-1715275955429-5247b340cc0c`,
    alt: "A group of young people in traditional attire sitting together",
    credit: "au_asa",
    position: "50% 50%",
  },
} satisfies Record<string, SitePhoto>;

export type PhotoName = keyof typeof PHOTOS;

/** Every photographer credited on the site, once each. */
export const PHOTO_CREDITS = [...new Set(Object.values(PHOTOS).map((photo) => photo.credit))];
