import type { Village } from "@builderqueue/core";

// Published image IDs from the official Supercell Fan Kit's Clash of Clans catalog.
// For halls with weapon or skin variants, use the base design.
const hallImages: Record<Village, Readonly<Partial<Record<number, string>>>> = {
  home: {
    1: "YdaeTe13hddqLfbF1AWa",
    2: "jc1x2Pgqmi17UxKxbAtM",
    3: "hafRdqGsDdTzmSwppBrs",
    4: "cnS9Vf1ie95AvehZCthr",
    5: "agx8WigPyxC3twEF1vSp",
    6: "3N2KrrM4VTTFxEKFsDxb",
    7: "hkqAoNsvFEPx9YmNbFzJ",
    8: "EkiXEgNaJBf65dtRjyxo",
    9: "CRe5ypSFfDZ6eUPMxu7E",
    10: "33QB5s8vS4cJ9pMmJW6w",
    11: "Edcg6B2SmVhYK88jPe1z",
    12: "jDacTa8fr4ZXXKmaA85F",
    13: "jK8EyFyguX5xreGrVWWW",
    14: "3XUhvbLXbWUTRXLwwcS3",
    15: "1Dm7UFiA7AQF4x6aSkZm",
    16: "8g1jsLJBbjbDupP2Zoo3",
    17: "VGc26z7vEZC64RLrskki",
    18: "CivxT6LcvhCE42mfxs53",
    19: "3Jzd2SQGefVM83Jy8SaN", // TH19_Ingame_3Points_001
  },
  builder: {
    1: "dSDKGNgojbDhYSoxEX1M",
    2: "QKKrbKhqv6MYpZ8oUK9H",
    3: "7R8n4NWkeWxpE5rBE5B5",
    4: "EYrq7WXvtFTfs44PVwfz",
    5: "qx8rYjJNAhrJHWGiTRPF",
    6: "rqEhqsLbf51gfpUDWaBE",
    7: "7vVLn37AtFiG5pgPKFPJ",
    8: "YtFPRSaAQ1MA7ene93uW",
    9: "7xYq2iBYhDifp8U6zWBd",
    10: "ubWphgpWBAV1r3oLHut5",
  },
};

export function hallArtwork(village: Village, level: number | null) {
  const image = level === null ? undefined : hallImages[village][level];
  return image ? `https://media.ffycdn.net/eu/supercell/${image}.png?width=480` : null;
}
