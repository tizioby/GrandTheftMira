// Decorazioni dei negozi prese da Poly Haven (CC0): nome del modello → triangoli massimi nel gioco.
export const DECOR: Record<string, number> = {
  // sedute e tavoli
  BarberShopChair_01: 1800, ArmChair_01: 1200, Ottoman_01: 500, bar_chair_round_01: 900, wooden_stool_01: 450, GreenChair_01: 900,
  round_wooden_table_01: 900, round_wooden_table_02: 700, sofa_02: 900, side_table_tall_01: 450, metal_stool_03: 700, wooden_table_02: 200,
  // mobili
  steel_frame_shelves_01: 1200, wooden_display_shelves_01: 900, wooden_bookshelf_worn: 1200, GothicCabinet_01: 1600, painted_wooden_cabinet_02: 700,
  vintage_grandfather_clock_01: 1200, drawer_cabinet: 1200,
  // luci
  lantern_chandelier_01: 900, modern_ceiling_lamp_01: 600, ceiling_fan: 900, Chandelier_02: 1400,
  // pareti
  dartboard: 350, wall_clock: 300, vintage_telephone_wall_clock: 800, fancy_picture_frame_01: 250,
  ornate_mirror_01: 900, bull_head: 1000, kite_shield: 600, fire_alarm: 200, korean_fire_extinguisher_01: 600,
  // vasi, statue, oggetti
  antique_ceramic_vase_01: 500, ceramic_vase_01: 350, ceramic_vase_03: 350, brass_vase_02: 450, marble_bust_01: 1200, horse_statue_01: 800,
  concrete_cat_statue: 700, standing_chalkboard_01: 700, WetFloorSign_01: 228, potted_plant_04: 1200,
  boombox: 700, Television_01: 500, classic_laptop: 700, vintage_suitcase: 900, rubber_duck_toy: 400, football: 400, Ukulele_01: 600,
  // cibo e cucina
  croissant: 200, carrot_cake: 500, strawberry_chocolate_cake: 600, lemon: 120, yellow_onion: 160, food_pears_asian_01: 400, bananas: 900,
  wine_bottles_01: 1200, wine_barrel_01: 900, CheeseBox_01: 300, tea_set_01: 1400, long_life_food: 500, russian_food_cans_01: 400,
  wooden_crate_01: 500, plastic_crate_02: 500, brass_pot_02: 450,
  // farmacia, armeria, magazzino
  medical_box: 400, all_purpose_cleaner: 350, ammo_box: 400, old_military_crate: 700, wooden_military_crate: 900, binoculars: 1200,
  katana_stand_01: 500, antique_katana_01: 500, metal_toolbox: 600, hand_truck: 800, Barrel_01: 500,
};
/** modelli delle sole stanze grandi (rooms.ts): secondo foglio, decor2, che va sulla scheda grafica solo quando serve */
export const DECOR2: Record<string, number> = {
  // caserma
  metal_office_desk: 700, security_camera_01: 350, binder_notebook: 150, desk_lamp_arm_01: 400, clipboard: 120, worn_metal_rack: 700, metal_trash_can: 400,
  // supermercato e centro commerciale
  cardboard_box_01: 120,
  // capannone
  steel_frame_shelves_03: 900, portable_generator: 900, metal_tool_chest: 700, power_box_01: 350, plastic_jerrycan: 300, cement_bag: 250, old_tyre: 400,
  // villa
  Chandelier_03: 1800, GothicBed_01: 1500, GothicCommode_01: 900, ClassicConsole_01: 700, Sofa_01: 1100, gallinera_table: 600, gallinera_chair: 800, mantel_clock_01: 600, gothic_statue: 1300, brass_candleholders: 500,
};
