// Level slots from the ClashKing Assets catalog, revision 996a639.
// https://github.com/ClashKingInc/ClashKingAssets
type IndexedBuilding = { path: string; levels: readonly number[]; shared?: readonly number[] };

export const indexedBuildings: Readonly<Partial<Record<number, IndexedBuilding>>> = {
  1000000: {
    path: "buildings/home-village/army_camp",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  },
  1000002: {
    path: "buildings/home-village/elixir_collector",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  },
  1000003: {
    path: "buildings/home-village/elixir_storage",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  },
  1000004: {
    path: "buildings/home-village/gold_mine",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  },
  1000005: {
    path: "buildings/home-village/gold_storage",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  },
  1000006: {
    path: "buildings/home-village/barracks",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  },
  1000007: {
    path: "buildings/home-village/laboratory",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  },
  1000008: {
    path: "buildings/home-village/cannon",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
  },
  1000009: {
    path: "buildings/home-village/archer_tower",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
  },
  1000010: {
    path: "buildings/home-village/wall",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  },
  1000011: {
    path: "buildings/home-village/wizard_tower",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  },
  1000012: {
    path: "buildings/home-village/air_defense",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  },
  1000013: {
    path: "buildings/home-village/mortar",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  },
  1000014: {
    path: "buildings/home-village/clan_castle",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  },
  1000015: { path: "buildings/home-village/builder's_hut", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  1000019: {
    path: "buildings/home-village/hidden_tesla",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  },
  1000020: {
    path: "buildings/home-village/spell_factory",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000021: {
    path: "buildings/home-village/x-bow",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  },
  1000023: {
    path: "buildings/home-village/dark_elixir_drill",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  1000024: {
    path: "buildings/home-village/dark_elixir_storage",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  },
  1000026: {
    path: "buildings/home-village/dark_barracks",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  },
  1000027: {
    path: "buildings/home-village/inferno_tower",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  1000028: { path: "buildings/home-village/air_sweeper", levels: [1, 2, 3, 4, 5, 6, 7] },
  1000029: { path: "buildings/home-village/dark_spell_factory", levels: [1, 2, 3, 4, 5, 6, 7, 8] },
  1000031: { path: "buildings/home-village/eagle_artillery", levels: [1, 2, 3, 4, 5, 6, 7] },
  1000032: {
    path: "buildings/home-village/bomb_tower",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  },
  1000033: { path: "buildings/builder-base/wall", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000035: {
    path: "buildings/builder-base/elixir_collector",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000036: {
    path: "buildings/builder-base/elixir_storage",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000037: { path: "buildings/builder-base/gold_mine", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000038: { path: "buildings/builder-base/gold_storage", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000039: { path: "buildings/builder-base/clock_tower", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000040: {
    path: "buildings/builder-base/builder_barracks",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  1000041: {
    path: "buildings/builder-base/double_cannon",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000042: { path: "buildings/builder-base/army_camp", levels: [1] },
  1000043: { path: "buildings/builder-base/hidden_tesla", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000044: { path: "buildings/builder-base/cannon", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000045: { path: "buildings/builder-base/multi_mortar", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000046: {
    path: "buildings/builder-base/star_laboratory",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000047: { path: "buildings/builder-base/botos_shack", levels: [1] },
  1000048: { path: "buildings/builder-base/archer_tower", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000049: { path: "buildings/builder-base/reinforcement_camp", levels: [1] },
  1000050: { path: "buildings/builder-base/firecrackers", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000051: { path: "buildings/builder-base/guard_post", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000052: { path: "buildings/builder-base/mega_tesla", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000053: { path: "buildings/builder-base/battle_machine", levels: [1] },
  1000054: { path: "buildings/builder-base/air_bombs", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000055: { path: "buildings/builder-base/crusher", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000056: { path: "buildings/builder-base/roaster", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000057: { path: "buildings/builder-base/giant_cannon", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000058: { path: "buildings/builder-base/gem_mine", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000059: { path: "buildings/home-village/workshop", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  1000063: {
    path: "buildings/builder-base/lava_launcher",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    shared: [1, 2],
  },
  1000064: { path: "buildings/home-village/bob's_hut", levels: [1] },
  1000065: { path: "buildings/builder-base/bob_control", levels: [1, 2, 3, 4, 5] },
  1000067: { path: "buildings/home-village/scattershot", levels: [1, 2, 3, 4, 5, 6, 7] },
  1000068: {
    path: "buildings/home-village/pet_house",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  1000070: { path: "buildings/home-village/blacksmith", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1000071: {
    path: "buildings/home-village/hero_hall",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  },
  1000072: { path: "buildings/home-village/spell_tower", levels: [1, 2, 3, 4] },
  1000077: { path: "buildings/home-village/monolith", levels: [1, 2, 3, 4, 5] },
  1000078: {
    path: "buildings/builder-base/otto's_outpost",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  1000079: { path: "buildings/home-village/multi-gear_tower", levels: [1, 2, 3, 4] },
  1000080: { path: "buildings/builder-base/battle_copter", levels: [1] },
  1000081: { path: "buildings/builder-base/x-bow", levels: [1, 2, 3, 4, 5] },
  1000082: { path: "buildings/builder-base/healing_hut", levels: [1, 2, 3, 4, 5, 6] },
  1000084: { path: "buildings/home-village/multi-archer_tower", levels: [1, 2, 3, 4, 5] },
  1000085: { path: "buildings/home-village/ricochet_cannon", levels: [1, 2, 3, 4, 5] },
  1000086: { path: "buildings/home-village/revenge_tower", levels: [1, 2] },
  1000089: { path: "buildings/home-village/firespitter", levels: [1, 2, 3] },
  1000093: { path: "buildings/home-village/helper_hut", levels: [1] },
  1000097: { path: "buildings/home-village/crafting_station", levels: [1] },
  1000102: { path: "buildings/home-village/super_wizard_tower", levels: [1, 2] },
  1000105: { path: "buildings/home-village/guardian_shrine", levels: [1] },
  1000106: {
    path: "buildings/home-village/squad_barracks",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  1000107: { path: "buildings/home-village/spiky_tower", levels: [1, 2] },
  1000108: { path: "buildings/home-village/firecracker_tower", levels: [1, 2] },
  12000000: {
    path: "traps/home-village/bomb",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    shared: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  },
  12000001: {
    path: "traps/home-village/spring_trap",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    shared: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  12000002: {
    path: "traps/home-village/giant_bomb",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    shared: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  12000005: {
    path: "traps/home-village/air_bomb",
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    shared: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  12000006: {
    path: "traps/home-village/seeking_air_mine",
    levels: [1, 2, 3, 4, 5, 6, 7, 8],
    shared: [1, 2, 3, 4, 5, 6, 7, 8],
  },
  12000008: {
    path: "traps/home-village/skeleton_trap",
    levels: [1, 2, 3, 4, 5, 6],
    shared: [1, 2, 3, 4],
  },
  12000010: {
    path: "traps/builder-base/spring_trap",
    levels: [1, 2, 3, 4, 5],
    shared: [2, 3, 4, 5],
  },
  12000011: { path: "traps/builder-base/push_trap", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  12000013: { path: "traps/builder-base/mine", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  12000014: { path: "traps/builder-base/mega_mine", levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  12000016: { path: "traps/home-village/tornado_trap", levels: [1, 2, 3], shared: [2, 3] },
  12000020: { path: "traps/home-village/giga_bomb", levels: [1, 2, 3, 4] },
};

// Published Supercell Fan Kit image IDs.
export const fanKitBuildings: Readonly<
  Partial<Record<number, Readonly<Partial<Record<number, string>>>>>
> = {
  1000007: {
    "1": "NU4QCrKcMrEkjUT69DQQ",
    "2": "jdWRkkBZu95t4S5U69dh",
    "3": "4WxVkcmQ7n5WCoTta3of",
    "4": "eQRpqDMbXZUNVMK8y5w7",
    "5": "Hc2VepbAQpoed6N4SUPs",
    "6": "7w5BmTCgQVjgt7x7Kfvn",
    "7": "GZDH6bQXWoHmyqQUKQeD",
    "8": "5MtPxDaRxmREhFRrxGyk",
    "9": "hg8fUAbfoMHpVJEQSFx5",
    "10": "t9EKs1Uu2uEHK2Y5ZZa3",
    "11": "RyobFkPaNjzbQKTr7jmt",
    "12": "zt17eNd8gJjCDDDGy6oq",
    "13": "n47r8mDNpzaddYy6idqH",
    "14": "GMBRMRAzx58A2uCizUAE",
    "15": "Dt5gsMy2yj2GjTfPe5Zp",
    "16": "9EJVdq33AJm79FY7guZC",
  },
  1000012: { "16": "ChJ3kpsyThVH3ZzNP86d", "17": "oJp4KmqrgmXWh2QXW8Xi" },
  1000015: { "8": "pa6nt52EDRz7u4Cw2WSk", "9": "7isdxaTEw9vLtpDc7WHa" },
  1000064: { "1": "Ae9rQNRTuCHtEqNyQyor" },
  1000068: {
    "1": "jkvuAipg9wg2vZzthK4j",
    "2": "Y8vDgX5RQ3XAisuih4pK",
    "3": "uqyFcX2M7ZJyL2K1DLYd",
    "4": "MYbDZ94vAFMsn1Tvi1Gu",
    "5": "UcPTLZYfFLap8EyVVFQJ",
    "6": "e6VP9EG4mK4AqfvAeXa1",
    "7": "CWJZ9rLy9jK4itM6pe4p",
    "8": "wtgbVDPpX5yrmhPSg83D",
    "9": "D1UzPJ68ePEmWEK4joWH",
    "10": "sNuFGRdfpivK651Z6kY1",
    "11": "awtSwbSFUMJaP2yTpDWP",
    "12": "afvUasp6KLfpn2A6QnPU",
  },
  1000070: {
    "1": "nQH4Rxxq633tHr4Nzrr5",
    "2": "nQH4Rxxq633tHr4Nzrr5",
    "3": "iZt5VbPAfGceAZrVkDDN",
    "4": "iZt5VbPAfGceAZrVkDDN",
    "5": "sgnvNB7PvedmZEpBMw2T",
    "6": "sgnvNB7PvedmZEpBMw2T",
    "7": "AEyEyBcbPv7nAZXQ1LYa",
    "8": "AEyEyBcbPv7nAZXQ1LYa",
    "9": "dSepJJSWUwXYXDbDoLqV",
  },
};
